package middleware

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const maxAuthRateLimitBodyBytes = 1 << 20

// AuthIdentityRateLimit applies the configured critical limit to an account
// identity instead of the caller IP. This is important for server-side
// clients where many end users share one upstream IP.
func AuthIdentityRateLimit(mark string) gin.HandlerFunc {
	return func(c *gin.Context) {
		body, err := io.ReadAll(io.LimitReader(c.Request.Body, maxAuthRateLimitBodyBytes+1))
		if err != nil {
			c.AbortWithStatus(http.StatusBadRequest)
			return
		}
		if len(body) > maxAuthRateLimitBodyBytes {
			c.AbortWithStatus(http.StatusRequestEntityTooLarge)
			return
		}
		c.Request.Body = io.NopCloser(bytes.NewReader(body))

		identity := ""
		switch mark {
		case "login":
			identity = "ip:" + c.ClientIP()
		case "register":
			var request struct {
				Username string `json:"username"`
				Email    string `json:"email"`
			}
			if common.DecodeJson(bytes.NewReader(body), &request) == nil {
				identity = strings.ToLower(strings.TrimSpace(request.Email))
				if identity == "" {
					identity = strings.ToLower(strings.TrimSpace(request.Username))
				}
			}
		case "login-verify":
			var request struct {
				FlowToken string `json:"flow_token"`
			}
			if common.DecodeJson(bytes.NewReader(body), &request) == nil {
				identity = strings.TrimSpace(request.FlowToken)
			}
		}
		limitMark := mark
		if mark == "login" {
			limitMark = "login-ip"
		}
		if takeAuthIdentityRateLimit(c, limitMark, identity) {
			c.Next()
		}
	}
}

// AuthUserRateLimit applies the same account budget regardless of whether the
// caller supplied the account username, verified email, or login email.
func AuthUserRateLimit(c *gin.Context, mark string, userID int) bool {
	if userID <= 0 {
		return false
	}
	return takeAuthIdentityRateLimitWithResponse(c, mark+"-account", "user:"+strconv.Itoa(userID), false)
}

// AuthUnknownLoginRateLimit applies a source-IP budget to login identities
// that do not match an account.
func AuthUnknownLoginRateLimit(c *gin.Context) bool {
	return takeAuthIdentityRateLimitWithResponse(c, "login-unknown-ip", "ip:"+c.ClientIP(), false)
}

// RefreshSessionRateLimit keys cookie-authenticated session operations by the
// refresh token digest, avoiding raw credential storage in rate-limit keys.
func RefreshSessionRateLimit() gin.HandlerFunc {
	return func(c *gin.Context) {
		token, _ := c.Cookie(service.RefreshCookieName)
		if takeAuthIdentityRateLimit(c, "refresh-session", token) {
			c.Next()
		}
	}
}

func takeAuthIdentityRateLimit(c *gin.Context, mark, identity string) bool {
	return takeAuthIdentityRateLimitWithResponse(c, mark, identity, true)
}

func takeAuthIdentityRateLimitWithResponse(c *gin.Context, mark, identity string, respond bool) bool {
	if !common.CriticalRateLimitEnable {
		return true
	}
	if identity == "" {
		identity = "ip:" + c.ClientIP()
	}
	digest := sha256.Sum256([]byte(identity))
	key := redisRateLimitNamespace + ":auth:" + mark + ":" + hex.EncodeToString(digest[:])
	if common.RedisEnabled {
		allowed, _, ttl, err := redisFixedWindowTake(c.Request.Context(), key, common.CriticalRateLimitNum, common.CriticalRateLimitDuration)
		if err != nil {
			logger.LogError(c.Request.Context(), common.LogText("auth rate limit check failed (mark=%s): %v", mark, err))
			c.AbortWithStatus(500)
			return false
		}
		if !allowed {
			if respond {
				writeRateLimited(c, ttl)
			}
			return false
		}
	} else {
		inMemoryRateLimiter.Init(common.RateLimitKeyExpirationDuration)
		if !inMemoryRateLimiter.Request(key, common.CriticalRateLimitNum, common.CriticalRateLimitDuration) {
			if respond {
				writeRateLimited(c, common.CriticalRateLimitDuration)
			}
			return false
		}
	}
	return true
}
