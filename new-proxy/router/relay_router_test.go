package router

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/plugins"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestListModelsSupportsOpenAIAndGeminiAuthentication(t *testing.T) {
	setupRelayRouterTestDB(t)

	user := model.User{
		Username: "models-user",
		Status:   common.UserStatusEnabled,
		Group:    "default",
		Quota:    100,
	}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{
		UserId:         user.Id,
		Key:            "modelstestkey",
		Status:         common.TokenStatusEnabled,
		ExpiredTime:    -1,
		UnlimitedQuota: true,
	}).Error)

	engine := gin.New()
	SetRelayRouter(engine)

	tests := []struct {
		name           string
		path           string
		headerName     string
		expectedObject string
		expectedField  string
	}{
		{
			name:           "OpenAI bearer token",
			path:           "/v1/models",
			headerName:     "Authorization",
			expectedObject: "list",
			expectedField:  "data",
		},
		{
			name:          "Gemini API key header",
			path:          "/v1/models",
			headerName:    "x-goog-api-key",
			expectedField: "models",
		},
		{
			name:          "Gemini API key query",
			path:          "/v1/models?key=modelstestkey",
			expectedField: "models",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, test.path, nil)
			if test.headerName != "" {
				value := "modelstestkey"
				if test.headerName == "Authorization" {
					value = "Bearer " + value
				}
				request.Header.Set(test.headerName, value)
			}

			engine.ServeHTTP(recorder, request)

			require.Equal(t, http.StatusOK, recorder.Code)
			var payload map[string]any
			require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &payload))
			assert.Contains(t, payload, test.expectedField)
			assert.NotContains(t, payload, "error")
			if test.expectedObject != "" {
				assert.Equal(t, test.expectedObject, payload["object"])
			}
		})
	}
}

func TestGeminiRelayHandsLongRunningPredictionToPluginRoute(t *testing.T) {
	setupRelayRouterTestDB(t)
	require.NoError(t, i18n.Init())
	user := model.User{Username: "veo-user", Status: common.UserStatusEnabled, Group: "default", Quota: 100}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{UserId: user.Id, Key: "veotestkey", Status: common.TokenStatusEnabled, ExpiredTime: -1, UnlimitedQuota: true}).Error)

	engine := gin.New()
	SetRelayRouter(engine)
	source, err := plugins.Source("google")
	require.NoError(t, err)
	registry := jsplugin.NewRegistry()
	_, err = registry.RegisterFactory(source, jsplugin.Options{Key: "google"})
	require.NoError(t, err)
	// The plugin route authenticates as in production, then names itself.
	handlers := func(generation *jsplugin.RoutingGeneration, group jsplugin.RouteGroup) []gin.HandlerFunc {
		production := productionPluginRouteHandlers(generation, group)
		return []gin.HandlerFunc{production[0], production[1], production[2], func(c *gin.Context) {
			c.String(http.StatusOK, "plugin %s for user %d", group.Bindings[0].Plugin.Meta.Key, c.GetInt("id"))
		}}
	}
	require.NoError(t, registry.SetGenerationPreparer(newPluginGenerationBuilder(engine.Routes(), nil, handlers).prepare))
	require.Empty(t, registry.RoutingErrors())
	previousRegistry := defaultPluginDispatcher.registry
	defaultPluginDispatcher.registry = registry
	t.Cleanup(func() { defaultPluginDispatcher.registry = previousRegistry })
	engine.NoRoute(defaultPluginDispatcher.dispatch)

	for _, testCase := range []struct {
		method   string
		path     string
		toPlugin bool
	}{
		{method: http.MethodPost, path: "/v1beta/models/veo-3.1-generate-preview:predictLongRunning", toPlugin: true},
		{method: http.MethodGet, path: "/v1beta/models/veo-3.1-generate-preview/operations/task_sample", toPlugin: true},
		{method: http.MethodPost, path: "/v1beta/models/gemini-2.5-flash:generateContent"},
	} {
		t.Run(testCase.path, func(t *testing.T) {
			request := httptest.NewRequest(testCase.method, testCase.path, strings.NewReader(`{}`))
			request.Header.Set("x-goog-api-key", "veotestkey")
			recorder := httptest.NewRecorder()
			engine.ServeHTTP(recorder, request)

			if testCase.toPlugin {
				assert.Equal(t, fmt.Sprintf("plugin google for user %d", user.Id), recorder.Body.String())
				return
			}
			// The relay looks for a Gemini channel serving the model; there is none.
			assert.Equal(t, http.StatusServiceUnavailable, recorder.Code)
			assert.Contains(t, recorder.Body.String(), `"code":"model_not_found"`)
		})
	}
}

func TestToonflowManagedModelsAndChatCompletions(t *testing.T) {
	setupRelayRouterTestDB(t)
	require.NoError(t, i18n.Init())
	ratio_setting.InitRatioSettings()
	require.NoError(t, model.DB.AutoMigrate(
		&model.UserSession{},
		&model.UserAccessToken{},
		&model.AuditLog{},
		&model.Option{},
		&model.IntegrationTokenBinding{},
		&model.UserSubscription{},
		&model.SubscriptionPreConsumeRecord{},
		&model.QuotaData{},
		&model.Channel{},
		&model.Log{},
		&model.Model{},
	))
	previousSecret := common.SessionSecret
	previousMemory, previousLog, previousBatch, previousTimeout := common.MemoryCacheEnabled, common.LogConsumeEnabled, common.BatchUpdateEnabled, constant.StreamingTimeout
	common.SessionSecret = "toonflow-managed-relay-test-secret"
	common.MemoryCacheEnabled, common.LogConsumeEnabled, common.BatchUpdateEnabled, constant.StreamingTimeout = true, true, false, 30
	t.Cleanup(func() {
		common.SessionSecret = previousSecret
		common.MemoryCacheEnabled, common.LogConsumeEnabled, common.BatchUpdateEnabled, constant.StreamingTimeout = previousMemory, previousLog, previousBatch, previousTimeout
		model.InvalidatePricingCache()
	})
	service.InitHttpClient()

	var upstreamPath, upstreamAuth string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upstreamPath = r.URL.Path
		upstreamAuth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = fmt.Fprint(w, "data: {\"id\":\"chatcmpl-tf\",\"object\":\"chat.completion.chunk\",\"choices\":[{\"index\":0,\"delta\":{\"role\":\"assistant\",\"content\":\"hello\"}}]}\n\n")
		_, _ = fmt.Fprint(w, "data: {\"id\":\"chatcmpl-tf\",\"object\":\"chat.completion.chunk\",\"choices\":[{\"index\":0,\"delta\":{},\"finish_reason\":\"stop\"}],\"usage\":{\"prompt_tokens\":5,\"completion_tokens\":2,\"total_tokens\":7}}\n\n")
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	t.Cleanup(upstream.Close)

	baseURL := upstream.URL
	channel := model.Channel{
		Type:    constant.ChannelTypeOpenAI,
		Name:    "toonflow-test-openai",
		Key:     "sk-upstream-channel-secret",
		Status:  common.ChannelStatusEnabled,
		BaseURL: &baseURL,
		Models:  "gpt-4o-mini,gpt-4.1,text-embedding-3-small,voice-alias",
		Group:   "default",
	}
	require.NoError(t, model.DB.Create(&channel).Error)
	require.NoError(t, channel.AddAbilities(model.DB))
	model.InitChannelCache()
	model.InvalidatePricingCache()

	patSecret := "toonflow-legacy-pat"
	require.NoError(t, model.EnsureLegacyAccessTokenRetireAt(1))
	user := model.User{
		Username:    "toonflow-user",
		Password:    "placeholder",
		Role:        common.RoleCommonUser,
		Status:      common.UserStatusEnabled,
		Group:       "default",
		Quota:       500000,
		AuthVersion: 1,
		AccessToken: &patSecret,
		AffCode:     "tf-user",
	}
	require.NoError(t, model.DB.Create(&user).Error)
	bundle, err := service.CreateLoginSession(user.Id, "password", "127.0.0.1", "toonflow-test")
	require.NoError(t, err)
	suffix, err := common.GenerateRandomCharsKey(43)
	require.NoError(t, err)
	rawPAT := model.AccessTokenPrefix + suffix
	patRecord := model.UserAccessToken{Name: "tf-pat", TokenHash: model.AccessTokenFingerprint(rawPAT), TokenHint: model.AccessTokenHint(rawPAT)}
	require.NoError(t, patRecord.SetScopes([]string{"profile:read"}))
	require.NoError(t, model.CreateUserAccessToken(user.Id, &patRecord, service.AccessTokenMaxPerUser))

	engine := gin.New()
	SetApiRouter(engine)
	SetRelayRouter(engine)

	// Without integration key binding, both catalog and chat completions reject with 403.
	modelsReq := httptest.NewRequest(http.MethodGet, "/api/user/self/integrations/toonflow/models", nil)
	modelsReq.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	modelsRec := httptest.NewRecorder()
	engine.ServeHTTP(modelsRec, modelsReq)
	assert.Equal(t, http.StatusForbidden, modelsRec.Code)

	chatBody := `{"model":"gpt-4o-mini","stream":true,"messages":[{"role":"user","content":"hi"}]}`
	chatReq := httptest.NewRequest(http.MethodPost, "/api/user/self/integrations/toonflow/chat/completions", strings.NewReader(chatBody))
	chatReq.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	chatReq.Header.Set("Content-Type", "application/json")
	chatRec := httptest.NewRecorder()
	engine.ServeHTTP(chatRec, chatReq)
	assert.Equal(t, http.StatusForbidden, chatRec.Code)

	// Scoped PAT cannot access session-only Toonflow integration endpoints.
	patReq := httptest.NewRequest(http.MethodPost, "/api/user/self/integrations/toonflow/chat/completions", strings.NewReader(chatBody))
	patReq.Header.Set("Authorization", "Bearer "+rawPAT)
	patReq.Header.Set("Content-Type", "application/json")
	patRec := httptest.NewRecorder()
	engine.ServeHTTP(patRec, patReq)
	assert.Equal(t, http.StatusForbidden, patRec.Code)
	assert.Contains(t, patRec.Body.String(), "AUTH_SESSION_REQUIRED")

	// Provision Toonflow integration token and restrict its model whitelist to gpt-4o-mini.
	boundToken, err := model.EnsureUserIntegrationToken(user.Id, model.ToonflowIntegrationID, "Toonflow", "default")
	require.NoError(t, err)
	require.NoError(t, model.DB.Model(boundToken).Updates(map[string]any{
		"model_limits_enabled": true,
		"model_limits":         "gpt-4o-mini,text-embedding-3-small,voice-alias",
	}).Error)
	// Only an explicitly declared chat completions endpoint makes a model selectable;
	// the aliased voice model inherits the channel's default OpenAI endpoint but has no declaration.
	require.NoError(t, model.DB.Create(&model.Model{
		ModelName: "gpt-4o-mini", Status: 1, NameRule: model.NameRuleExact,
		Endpoints: `{"openai":{"path":"/v1/chat/completions","method":"POST"}}`,
	}).Error)
	// A custom openai endpoint that points elsewhere cannot serve Toonflow generation.
	require.NoError(t, model.DB.Create(&model.Model{
		ModelName: "voice-alias", Status: 1, NameRule: model.NameRuleExact,
		Endpoints: `{"openai":{"path":"/v1/audio/speech","method":"POST"}}`,
	}).Error)
	model.InvalidatePricingCache()

	// Catalog lists only text models allowed by the bound key and ignores alternate key headers.
	modelsReq = httptest.NewRequest(http.MethodGet, "/api/user/self/integrations/toonflow/models?key=forged", nil)
	modelsReq.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	modelsReq.Header.Set("x-api-key", "sk-forged")
	modelsRec = httptest.NewRecorder()
	engine.ServeHTTP(modelsRec, modelsReq)
	require.Equal(t, http.StatusOK, modelsRec.Code, modelsRec.Body.String())
	var catalogResp struct {
		Success bool `json:"success"`
		Data    []struct {
			ModelID      string   `json:"model_id"`
			Protocol     string   `json:"protocol"`
			Capabilities []string `json:"capabilities"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(modelsRec.Body.Bytes(), &catalogResp))
	require.True(t, catalogResp.Success)
	require.Len(t, catalogResp.Data, 1)
	assert.Equal(t, "gpt-4o-mini", catalogResp.Data[0].ModelID)
	assert.Equal(t, "openai-completions", catalogResp.Data[0].Protocol)
	assert.Equal(t, []string{"textToText", "vision", "tools"}, catalogResp.Data[0].Capabilities)

	// Disallowed model is rejected by Distribute using the bound token's model whitelist.
	forbiddenReq := httptest.NewRequest(http.MethodPost, "/api/user/self/integrations/toonflow/chat/completions", strings.NewReader(`{"model":"gpt-4.1","messages":[{"role":"user","content":"hi"}]}`))
	forbiddenReq.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	forbiddenReq.Header.Set("Content-Type", "application/json")
	forbiddenRec := httptest.NewRecorder()
	engine.ServeHTTP(forbiddenRec, forbiddenReq)
	assert.Equal(t, http.StatusForbidden, forbiddenRec.Code)

	// Permitted model streams SSE via /v1/chat/completions upstream using the channel key.
	chatReq = httptest.NewRequest(http.MethodPost, "/api/user/self/integrations/toonflow/chat/completions?key=forged", strings.NewReader(chatBody))
	chatReq.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	chatReq.Header.Set("x-api-key", "sk-forged")
	chatReq.Header.Set("Accept-Encoding", "gzip")
	chatReq.Header.Set("Content-Type", "application/json")
	chatRec = httptest.NewRecorder()
	engine.ServeHTTP(chatRec, chatReq)
	require.Equal(t, http.StatusOK, chatRec.Code, chatRec.Body.String())
	assert.Equal(t, "/v1/chat/completions", upstreamPath)
	assert.Equal(t, "Bearer sk-upstream-channel-secret", upstreamAuth)
	assert.Empty(t, chatRec.Header().Get("Content-Encoding"))
	assert.Contains(t, chatRec.Body.String(), `"content":"hello"`)
	assert.NotContains(t, chatRec.Body.String(), boundToken.Key)

	var consumeLog model.Log
	require.NoError(t, model.LOG_DB.Where("user_id = ? AND token_id = ?", user.Id, boundToken.Id).First(&consumeLog).Error)
	assert.Equal(t, "gpt-4o-mini", consumeLog.ModelName)
	assert.Positive(t, consumeLog.Quota)

	// Status endpoint exposes both bound key group and current user group so clients sync only on mismatch.
	require.NoError(t, model.DB.Model(&user).Update("group", "vip").Error)
	statusReq := httptest.NewRequest(http.MethodGet, "/api/user/self/integrations/toonflow/token", nil)
	statusReq.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	statusRec := httptest.NewRecorder()
	engine.ServeHTTP(statusRec, statusReq)
	require.Equal(t, http.StatusOK, statusRec.Code, statusRec.Body.String())
	var statusResp struct {
		Success bool `json:"success"`
		Data    struct {
			Status    string `json:"status"`
			Group     string `json:"group"`
			UserGroup string `json:"user_group"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(statusRec.Body.Bytes(), &statusResp))
	assert.Equal(t, "active", statusResp.Data.Status)
	assert.Equal(t, "default", statusResp.Data.Group)
	assert.Equal(t, "vip", statusResp.Data.UserGroup)

	syncReq := httptest.NewRequest(http.MethodPost, "/api/user/self/integrations/toonflow/token", strings.NewReader("{}"))
	syncReq.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	syncReq.Header.Set("Content-Type", "application/json")
	syncRec := httptest.NewRecorder()
	engine.ServeHTTP(syncRec, syncReq)
	require.Equal(t, http.StatusOK, syncRec.Code, syncRec.Body.String())
	reloadedToken, err := model.GetUserIntegrationToken(user.Id, model.ToonflowIntegrationID)
	require.NoError(t, err)
	assert.Equal(t, "vip", reloadedToken.Group)
}

func setupRelayRouterTestDB(t *testing.T) {
	t.Helper()

	gin.SetMode(gin.TestMode)
	originalIsMasterNode := common.IsMasterNode
	originalRedisEnabled := common.RedisEnabled
	originalSQLitePath := common.SQLitePath
	originalMainDatabaseType := common.MainDatabaseType()
	originalLogDatabaseType := common.LogDatabaseType()
	originalSQLDSN, hadSQLDSN := os.LookupEnv("SQL_DSN")

	common.IsMasterNode = false
	common.RedisEnabled = false
	common.SQLitePath = fmt.Sprintf("file:%s?mode=memory&cache=shared", strings.ReplaceAll(t.Name(), "/", "_"))
	common.SetDatabaseTypes(common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	require.NoError(t, os.Setenv("SQL_DSN", "local"))
	require.NoError(t, model.InitDB())
	model.LOG_DB = model.DB
	require.NoError(t, model.DB.AutoMigrate(&model.User{}, &model.Token{}, &model.Ability{}))

	t.Cleanup(func() {
		if sqlDB, err := model.DB.DB(); err == nil {
			_ = sqlDB.Close()
		}
		common.IsMasterNode = originalIsMasterNode
		common.RedisEnabled = originalRedisEnabled
		common.SQLitePath = originalSQLitePath
		common.SetDatabaseTypes(originalMainDatabaseType, originalLogDatabaseType)
		if hadSQLDSN {
			require.NoError(t, os.Setenv("SQL_DSN", originalSQLDSN))
		} else {
			require.NoError(t, os.Unsetenv("SQL_DSN"))
		}
	})
}
