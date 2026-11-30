package model

import (
	"errors"
	"fmt"
	"slices"
	"sort"
	"strings"
	"sync"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/setting/config"
	"github.com/QuantumNous/new-api/setting/model_setting"
)

const (
	ToonflowCapTextToText            = "textToText"
	ToonflowCapVision                = "vision"
	ToonflowCapTools                 = "tools"
	ToonflowCapTextToImage           = "textToImage"
	ToonflowCapImageToImage          = "imageToImage"
	ToonflowCapImageInpainting       = "imageInpainting"
	ToonflowCapTextToVideo           = "textToVideo"
	ToonflowCapImageToVideo          = "imageToVideo"
	ToonflowCapFirstLastFrameToVideo = "firstLastFrameToVideo"
	ToonflowCapTextToSpeech          = "textToSpeech"
	ToonflowCapTextToAudio           = "textToAudio"
	ToonflowCapSpeechToText          = "speechToText"
)

var AllToonflowCapabilities = []string{
	ToonflowCapTextToText,
	ToonflowCapVision,
	ToonflowCapTools,
	ToonflowCapTextToImage,
	ToonflowCapImageToImage,
	ToonflowCapImageInpainting,
	ToonflowCapTextToVideo,
	ToonflowCapImageToVideo,
	ToonflowCapFirstLastFrameToVideo,
	ToonflowCapTextToSpeech,
	ToonflowCapTextToAudio,
	ToonflowCapSpeechToText,
}

var validToonflowVideoModes = []string{
	"text",
	"singleImage",
	"startEndRequired",
	"endFrameOptional",
	"startFrameOptional",
}

var validToonflowReasoningLevels = []string{
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max",
}

type ToonflowDurationResolution struct {
	Duration   []int    `json:"duration"`
	Resolution []string `json:"resolution"`
}

type ToonflowVoiceOption struct {
	Title string `json:"title"`
	Voice string `json:"voice"`
}

type ToonflowCapabilityConfig struct {
	Explicit              bool                         `json:"explicit"`
	Capabilities          []string                     `json:"capabilities"`
	MaxReferenceImages    *int                         `json:"max_reference_images,omitempty"`
	SupportsNativeMask    bool                         `json:"supports_native_mask,omitempty"`
	ImageSizes            []string                     `json:"image_sizes,omitempty"`
	ImageRatios           []string                     `json:"image_ratios,omitempty"`
	VideoModes            []string                     `json:"video_modes,omitempty"`
	VideoRatios           []string                     `json:"video_ratios,omitempty"`
	DurationResolutionMap []ToonflowDurationResolution `json:"duration_resolution_map,omitempty"`
	VideoAudio            string                       `json:"video_audio,omitempty"`
	Voices                []ToonflowVoiceOption        `json:"voices,omitempty"`
	AudioFormats          []string                     `json:"audio_formats,omitempty"`
	ReasoningLevels       []string                     `json:"reasoning_levels,omitempty"`
}

type ToonflowCatalogItem struct {
	ModelID               string                       `json:"model_id"`
	DisplayName           string                       `json:"display_name"`
	Provider              string                       `json:"provider"`
	Protocol              string                       `json:"protocol"`
	ImageProtocol         string                       `json:"image_protocol,omitempty"`
	VideoProtocol         string                       `json:"video_protocol,omitempty"`
	AudioProtocol         string                       `json:"audio_protocol,omitempty"`
	Capabilities          []string                     `json:"capabilities"`
	MaxReferenceImages    *int                         `json:"max_reference_images,omitempty"`
	SupportsNativeMask    bool                         `json:"supports_native_mask,omitempty"`
	ImageSizes            []string                     `json:"image_sizes,omitempty"`
	ImageRatios           []string                     `json:"image_ratios,omitempty"`
	VideoModes            []string                     `json:"video_modes,omitempty"`
	VideoRatios           []string                     `json:"video_ratios,omitempty"`
	DurationResolutionMap []ToonflowDurationResolution `json:"duration_resolution_map,omitempty"`
	VideoAudio            string                       `json:"video_audio,omitempty"`
	Voices                []ToonflowVoiceOption        `json:"voices,omitempty"`
	AudioFormats          []string                     `json:"audio_formats,omitempty"`
	ReasoningLevels       []string                     `json:"reasoning_levels,omitempty"`
}

type ToonflowModelResolveInput struct {
	ModelName          string
	Owner              string
	Metadata           *Model
	ChannelTypes       []int
	SupportedEndpoints []constant.EndpointType
	PluginProtocols    []string
}

type toonflowRegisteredSettings struct {
	ModelCapabilities map[string]ToonflowCapabilityConfig `json:"model_capabilities"`
}

var (
	toonflowCapabilityWriteMu sync.Mutex
	toonflowSettings          = toonflowRegisteredSettings{
		ModelCapabilities: map[string]ToonflowCapabilityConfig{},
	}
)

func init() {
	config.GlobalConfig.Register("toonflow", &toonflowSettings)
}

func normalizeStringList(items []string) []string {
	if len(items) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(items))
	out := make([]string, 0, len(items))
	for _, item := range items {
		trimmed := strings.TrimSpace(item)
		if trimmed == "" {
			continue
		}
		if _, exists := seen[trimmed]; exists {
			continue
		}
		seen[trimmed] = struct{}{}
		out = append(out, trimmed)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func isEmptyToonflowCapabilityConfig(cfg *ToonflowCapabilityConfig) bool {
	return cfg == nil || (!cfg.Explicit &&
		len(cfg.Capabilities) == 0 &&
		cfg.MaxReferenceImages == nil &&
		!cfg.SupportsNativeMask &&
		len(cfg.ImageSizes) == 0 &&
		len(cfg.ImageRatios) == 0 &&
		len(cfg.VideoModes) == 0 &&
		len(cfg.VideoRatios) == 0 &&
		len(cfg.DurationResolutionMap) == 0 &&
		strings.TrimSpace(cfg.VideoAudio) == "" &&
		len(cfg.Voices) == 0 &&
		len(cfg.AudioFormats) == 0 &&
		len(cfg.ReasoningLevels) == 0)
}

func ValidateAndNormalizeToonflowCapabilities(cfg *ToonflowCapabilityConfig) (*ToonflowCapabilityConfig, error) {
	if cfg == nil {
		return nil, nil
	}
	normalized := &ToonflowCapabilityConfig{
		Explicit:           cfg.Explicit,
		SupportsNativeMask: cfg.SupportsNativeMask,
	}

	seenCaps := make(map[string]struct{}, len(cfg.Capabilities))
	caps := make([]string, 0, len(cfg.Capabilities))
	for _, rawCap := range cfg.Capabilities {
		capName := strings.TrimSpace(rawCap)
		if capName == "" {
			continue
		}
		if !slices.Contains(AllToonflowCapabilities, capName) {
			return nil, fmt.Errorf("unsupported model capability: %s", capName)
		}
		if _, exists := seenCaps[capName]; !exists {
			seenCaps[capName] = struct{}{}
			caps = append(caps, capName)
		}
	}
	if (slices.Contains(caps, ToonflowCapVision) || slices.Contains(caps, ToonflowCapTools)) && !slices.Contains(caps, ToonflowCapTextToText) {
		caps = append([]string{ToonflowCapTextToText}, caps...)
	}
	normalized.Capabilities = caps

	if cfg.MaxReferenceImages != nil {
		if *cfg.MaxReferenceImages < 0 || *cfg.MaxReferenceImages > 32 {
			return nil, errors.New("max_reference_images must be between 0 and 32")
		}
		val := *cfg.MaxReferenceImages
		normalized.MaxReferenceImages = &val
	}

	normalized.ImageSizes = normalizeStringList(cfg.ImageSizes)
	normalized.ImageRatios = normalizeStringList(cfg.ImageRatios)
	normalized.VideoRatios = normalizeStringList(cfg.VideoRatios)
	normalized.AudioFormats = normalizeStringList(cfg.AudioFormats)

	if len(cfg.VideoModes) > 0 {
		modes := normalizeStringList(cfg.VideoModes)
		for _, mode := range modes {
			if !slices.Contains(validToonflowVideoModes, mode) {
				return nil, fmt.Errorf("unsupported video mode: %s", mode)
			}
		}
		normalized.VideoModes = modes
	}

	if audio := strings.TrimSpace(cfg.VideoAudio); audio != "" {
		switch audio {
		case "none", "always", "optional":
			normalized.VideoAudio = audio
		default:
			return nil, fmt.Errorf("unsupported video_audio value: %s", audio)
		}
	}

	if len(cfg.DurationResolutionMap) > 0 {
		items := make([]ToonflowDurationResolution, 0, len(cfg.DurationResolutionMap))
		for _, entry := range cfg.DurationResolutionMap {
			seenDur := make(map[int]struct{}, len(entry.Duration))
			durations := make([]int, 0, len(entry.Duration))
			for _, d := range entry.Duration {
				if d <= 0 || d > 600 {
					return nil, errors.New("video duration must be between 1 and 600 seconds")
				}
				if _, ok := seenDur[d]; !ok {
					seenDur[d] = struct{}{}
					durations = append(durations, d)
				}
			}
			sort.Ints(durations)
			resolutions := normalizeStringList(entry.Resolution)
			if len(durations) == 0 || len(resolutions) == 0 {
				return nil, errors.New("each duration_resolution_map entry requires non-empty duration and resolution")
			}
			items = append(items, ToonflowDurationResolution{
				Duration:   durations,
				Resolution: resolutions,
			})
		}
		normalized.DurationResolutionMap = items
	}

	if len(cfg.Voices) > 0 {
		voices := make([]ToonflowVoiceOption, 0, len(cfg.Voices))
		seenVoice := make(map[string]struct{}, len(cfg.Voices))
		for _, v := range cfg.Voices {
			voiceID := strings.TrimSpace(v.Voice)
			title := strings.TrimSpace(v.Title)
			if voiceID == "" {
				return nil, errors.New("voice identifier cannot be empty")
			}
			if title == "" {
				title = voiceID
			}
			if _, exists := seenVoice[voiceID]; exists {
				continue
			}
			seenVoice[voiceID] = struct{}{}
			voices = append(voices, ToonflowVoiceOption{Title: title, Voice: voiceID})
		}
		normalized.Voices = voices
	}

	if len(cfg.ReasoningLevels) > 0 {
		levels := normalizeStringList(cfg.ReasoningLevels)
		for _, level := range levels {
			if !slices.Contains(validToonflowReasoningLevels, level) {
				return nil, fmt.Errorf("unsupported reasoning level: %s", level)
			}
		}
		normalized.ReasoningLevels = levels
	}

	if isEmptyToonflowCapabilityConfig(normalized) {
		return nil, nil
	}
	return normalized, nil
}

func cloneToonflowCapabilityConfig(cfg ToonflowCapabilityConfig) *ToonflowCapabilityConfig {
	encoded, err := common.Marshal(cfg)
	if err != nil {
		return nil
	}
	var cloned ToonflowCapabilityConfig
	if err := common.Unmarshal(encoded, &cloned); err != nil {
		return nil
	}
	return &cloned
}

func GetModelToonflowCapabilities(modelName string) *ToonflowCapabilityConfig {
	name := strings.TrimSpace(modelName)
	if name == "" {
		return nil
	}
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	if toonflowSettings.ModelCapabilities == nil {
		return nil
	}
	cfg, ok := toonflowSettings.ModelCapabilities[name]
	if !ok {
		return nil
	}
	return cloneToonflowCapabilityConfig(cfg)
}

func SaveModelToonflowCapabilities(previousModelName string, modelName string, cfg *ToonflowCapabilityConfig) error {
	normalized, err := ValidateAndNormalizeToonflowCapabilities(cfg)
	if err != nil {
		return err
	}
	target := strings.TrimSpace(modelName)
	prev := strings.TrimSpace(previousModelName)

	toonflowCapabilityWriteMu.Lock()
	defer toonflowCapabilityWriteMu.Unlock()

	common.OptionMapRWMutex.RLock()
	nextMap := make(map[string]ToonflowCapabilityConfig, len(toonflowSettings.ModelCapabilities)+1)
	for k, v := range toonflowSettings.ModelCapabilities {
		nextMap[k] = v
	}
	common.OptionMapRWMutex.RUnlock()

	if prev != "" && prev != target {
		delete(nextMap, prev)
	}
	if target != "" {
		if normalized == nil {
			delete(nextMap, target)
		} else {
			nextMap[target] = *normalized
		}
	}
	encoded, err := common.Marshal(nextMap)
	if err != nil {
		return err
	}
	if DB == nil {
		common.OptionMapRWMutex.Lock()
		toonflowSettings.ModelCapabilities = nextMap
		common.OptionMapRWMutex.Unlock()
		return nil
	}
	return UpdateOption("toonflow.model_capabilities", string(encoded))
}

func DeleteModelToonflowCapabilities(names []string) error {
	if len(names) == 0 {
		return nil
	}
	toonflowCapabilityWriteMu.Lock()
	defer toonflowCapabilityWriteMu.Unlock()

	common.OptionMapRWMutex.RLock()
	if len(toonflowSettings.ModelCapabilities) == 0 {
		common.OptionMapRWMutex.RUnlock()
		return nil
	}
	changed := false
	nextMap := make(map[string]ToonflowCapabilityConfig, len(toonflowSettings.ModelCapabilities))
	for k, v := range toonflowSettings.ModelCapabilities {
		nextMap[k] = v
	}
	common.OptionMapRWMutex.RUnlock()

	for _, raw := range names {
		name := strings.TrimSpace(raw)
		if _, exists := nextMap[name]; exists {
			delete(nextMap, name)
			changed = true
		}
	}
	if !changed {
		return nil
	}
	encoded, err := common.Marshal(nextMap)
	if err != nil {
		return err
	}
	if DB == nil {
		common.OptionMapRWMutex.Lock()
		toonflowSettings.ModelCapabilities = nextMap
		common.OptionMapRWMutex.Unlock()
		return nil
	}
	return UpdateOption("toonflow.model_capabilities", string(encoded))
}

func metadataAllowsChatCompletions(meta *Model) bool {
	if meta == nil {
		return true
	}
	if meta.Status != 1 {
		return false
	}
	if strings.TrimSpace(meta.Endpoints) == "" {
		return true
	}
	var raw map[string]any
	if err := common.Unmarshal([]byte(meta.Endpoints), &raw); err != nil {
		return false
	}
	rawOpenAI, hasOpenAI := raw[string(constant.EndpointTypeOpenAI)]
	if !hasOpenAI {
		return false
	}
	path, method := "", "POST"
	switch value := rawOpenAI.(type) {
	case string:
		path = value
	case map[string]any:
		path, _ = value["path"].(string)
		if m, ok := value["method"].(string); ok {
			method = strings.ToUpper(strings.TrimSpace(m))
		}
	}
	return method == "POST" && strings.TrimSpace(path) == "/v1/chat/completions"
}

func parseNormalizedTags(tags string) []string {
	if strings.TrimSpace(tags) == "" {
		return nil
	}
	replacer := strings.NewReplacer("，", ",", "、", ",", ";", ",", "；", ",")
	parts := strings.Split(replacer.Replace(tags), ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.ToLower(strings.TrimSpace(part))
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func hasAnyTag(tags []string, candidates ...string) bool {
	for _, tag := range tags {
		for _, candidate := range candidates {
			if tag == candidate || strings.Contains(tag, candidate) {
				return true
			}
		}
	}
	return false
}

func channelSupportsOpenAIAudio(channelType int) bool {
	switch channelType {
	case constant.ChannelTypeOpenAI,
		constant.ChannelTypeAzure,
		constant.ChannelTypeCustom,
		constant.ChannelTypeSiliconFlow,
		constant.ChannelTypeDeepSeek,
		constant.ChannelTypeVolcEngine,
		constant.ChannelTypeAli,
		constant.ChannelTypeXinference:
		return true
	default:
		return false
	}
}

func isDedicatedImageModelName(lowerName string) bool {
	for _, marker := range []string{
		"dall-e", "gpt-image", "imagen", "banana", "seedream", "qwen-image", "flux", "ideogram", "recraft", "kolors",
	} {
		if strings.Contains(lowerName, marker) {
			return true
		}
	}
	return strings.HasPrefix(lowerName, "gemini-") && strings.Contains(lowerName, "-image")
}

func supportsReferenceImageEditingByName(lowerName string, imageProtocol string) bool {
	if imageProtocol == "gemini-native" {
		return true
	}
	for _, marker := range []string{
		"gpt-image", "banana", "qwen-image-edit", "kontext", "seededit", "jimeng",
	} {
		if strings.Contains(lowerName, marker) {
			return true
		}
	}
	return strings.HasPrefix(lowerName, "gemini-") && strings.Contains(lowerName, "-image")
}

func isDedicatedVideoModelName(lowerName string) bool {
	for _, marker := range []string{
		"veo", "sora", "kling", "vidu", "hailuo", "seedance", "wan2", "wan-", "gemini-omni", "luma", "runway", "cogvideo", "minimax-video",
	} {
		if strings.Contains(lowerName, marker) {
			return true
		}
	}
	return false
}

func isLikelyVisionLanguageModel(lowerName string, tags []string) bool {
	if hasAnyTag(tags, "多模态", "视觉", "图像理解", "识图", "vision", "multimodal") {
		return true
	}
	for _, marker := range []string{
		"gpt-4o", "gpt-4.1", "gpt-4.5", "gpt-5", "chatgpt-4o",
		"o1", "o3", "o4-mini",
		"claude-3", "claude-sonnet-4", "claude-opus-4", "claude-haiku-4",
		"gemini-1.5", "gemini-2.", "gemini-2-", "gemini-3", "gemini-4-neon", "gemini-4-argon", "gemini-4-carbon", "gemini-4-hydrogen", "gemini-flash", "gemini-pro",
		"qwen-vl", "qwen2-vl", "qwen2.5-vl", "qwen3-vl", "qvq",
		"glm-4v", "glm-4.5v", "yi-vision", "yi-vl", "pixtral", "grok-2-vision", "grok-vision", "grok-4", "kimi-latest", "kimi-k2.5",
	} {
		if strings.Contains(lowerName, marker) {
			return true
		}
	}
	return false
}

func isToolUnsupportedChatModel(lowerName string) bool {
	for _, marker := range []string{"o1-mini", "o1-preview", "deep-research", "-online", "sonar-"} {
		if strings.Contains(lowerName, marker) {
			return true
		}
	}
	return false
}

func intRange(minVal, maxVal int) []int {
	out := make([]int, 0, maxVal-minVal+1)
	for v := minVal; v <= maxVal; v++ {
		out = append(out, v)
	}
	return out
}

func applyDefaultMediaConstraints(item *ToonflowCatalogItem, lowerName string, cfg *ToonflowCapabilityConfig) {
	hasImageCap := slices.Contains(item.Capabilities, ToonflowCapTextToImage) ||
		slices.Contains(item.Capabilities, ToonflowCapImageToImage) ||
		slices.Contains(item.Capabilities, ToonflowCapImageInpainting)
	if hasImageCap {
		if len(item.ImageRatios) == 0 {
			if item.ImageProtocol == "gemini-native" || strings.HasPrefix(lowerName, "imagen") {
				item.ImageRatios = []string{"1:1", "16:9", "9:16", "4:3", "3:4"}
			} else {
				item.ImageRatios = []string{"1:1", "16:9", "9:16"}
			}
		}
		if len(item.ImageSizes) == 0 {
			if item.ImageProtocol == "gemini-native" {
				item.ImageSizes = []string{"1K", "2K", "4K"}
			} else if strings.HasPrefix(lowerName, "imagen") {
				item.ImageSizes = []string{"1K", "2K"}
			}
		}
		if item.MaxReferenceImages == nil {
			if item.ImageProtocol == "gemini-native" {
				maxRefs := 14
				item.MaxReferenceImages = &maxRefs
			} else if slices.Contains(item.Capabilities, ToonflowCapImageInpainting) || slices.Contains(item.Capabilities, ToonflowCapImageToImage) {
				maxRefs := 4
				item.MaxReferenceImages = &maxRefs
			} else {
				maxRefs := 0
				item.MaxReferenceImages = &maxRefs
			}
		}
	}

	hasVideoCap := slices.Contains(item.Capabilities, ToonflowCapTextToVideo) ||
		slices.Contains(item.Capabilities, ToonflowCapImageToVideo) ||
		slices.Contains(item.Capabilities, ToonflowCapFirstLastFrameToVideo)
	if hasVideoCap {
		if len(item.VideoModes) == 0 {
			var modes []string
			if slices.Contains(item.Capabilities, ToonflowCapTextToVideo) {
				modes = append(modes, "text")
			}
			hasSingle := slices.Contains(item.Capabilities, ToonflowCapImageToVideo)
			hasStartEnd := slices.Contains(item.Capabilities, ToonflowCapFirstLastFrameToVideo)
			if hasSingle && hasStartEnd {
				modes = append(modes, "singleImage", "startEndRequired", "endFrameOptional")
			} else if hasSingle {
				modes = append(modes, "singleImage")
			} else if hasStartEnd {
				modes = append(modes, "startEndRequired")
			}
			item.VideoModes = modes
		}
		if len(item.VideoRatios) == 0 {
			item.VideoRatios = []string{"16:9", "9:16"}
		}
		if len(item.DurationResolutionMap) == 0 {
			switch {
			case strings.HasPrefix(lowerName, "gemini-omni-1.2"):
				item.DurationResolutionMap = []ToonflowDurationResolution{
					{Duration: intRange(3, 15), Resolution: []string{"360p", "720p", "1080p", "4k"}},
				}
				if item.VideoAudio == "" {
					item.VideoAudio = "always"
				}
			case strings.HasPrefix(lowerName, "gemini-omni-"):
				item.DurationResolutionMap = []ToonflowDurationResolution{
					{Duration: intRange(3, 10), Resolution: []string{"360p", "720p", "1080p", "4k"}},
				}
				if item.VideoAudio == "" {
					item.VideoAudio = "always"
				}
			case strings.HasPrefix(lowerName, "veo-3"):
				item.DurationResolutionMap = []ToonflowDurationResolution{
					{Duration: []int{4, 6, 8}, Resolution: []string{"720p", "1080p"}},
				}
				if item.VideoAudio == "" {
					item.VideoAudio = "optional"
				}
			default:
				item.DurationResolutionMap = []ToonflowDurationResolution{
					{Duration: []int{5, 10}, Resolution: []string{"720p", "1080p"}},
				}
				if item.VideoAudio == "" {
					item.VideoAudio = "none"
				}
			}
		} else if item.VideoAudio == "" && (cfg == nil || cfg.VideoAudio == "") {
			item.VideoAudio = "none"
		}
	}

	if slices.Contains(item.Capabilities, ToonflowCapTextToSpeech) {
		if len(item.Voices) == 0 {
			item.Voices = []ToonflowVoiceOption{
				{Title: "Alloy", Voice: "alloy"},
				{Title: "Echo", Voice: "echo"},
				{Title: "Fable", Voice: "fable"},
				{Title: "Onyx", Voice: "onyx"},
				{Title: "Nova", Voice: "nova"},
				{Title: "Shimmer", Voice: "shimmer"},
			}
		}
		if len(item.AudioFormats) == 0 {
			item.AudioFormats = []string{"mp3", "wav", "opus", "aac", "flac", "pcm"}
		}
	}
}

func ResolveToonflowCatalogItem(input ToonflowModelResolveInput) (*ToonflowCatalogItem, bool) {
	name := strings.TrimSpace(input.ModelName)
	if name == "" {
		return nil, false
	}
	if input.Metadata != nil && input.Metadata.Status != 1 {
		return nil, false
	}

	lowerName := strings.ToLower(name)
	var tags []string
	var cfg *ToonflowCapabilityConfig
	if input.Metadata != nil {
		tags = parseNormalizedTags(input.Metadata.Tags)
		cfg = input.Metadata.Capabilities
	}
	if cfg == nil {
		cfg = GetModelToonflowCapabilities(name)
	}

	hasGeminiOrVertex := slices.Contains(input.ChannelTypes, constant.ChannelTypeGemini) ||
		slices.Contains(input.ChannelTypes, constant.ChannelTypeVertexAi)
	hasNonGoogleChannel := false
	hasOpenAIAudioChannel := false
	for _, ct := range input.ChannelTypes {
		if ct != constant.ChannelTypeGemini && ct != constant.ChannelTypeVertexAi {
			hasNonGoogleChannel = true
		}
		if channelSupportsOpenAIAudio(ct) {
			hasOpenAIAudioChannel = true
		}
	}

	canChat := slices.Contains(input.SupportedEndpoints, constant.EndpointTypeOpenAI) &&
		!slices.Contains(input.SupportedEndpoints, constant.EndpointTypeEmbeddings) &&
		!slices.Contains(input.SupportedEndpoints, constant.EndpointTypeJinaRerank) &&
		metadataAllowsChatCompletions(input.Metadata)

	imageProtocol := ""
	switch {
	case slices.Contains(input.PluginProtocols, "openai_image"):
		imageProtocol = "openai-images"
	case slices.Contains(input.SupportedEndpoints, constant.EndpointTypeImageGeneration):
		if strings.HasPrefix(lowerName, "imagen") || hasNonGoogleChannel {
			imageProtocol = "openai-images"
		} else if hasGeminiOrVertex {
			imageProtocol = "gemini-native"
		}
	case hasGeminiOrVertex && canChat && (model_setting.IsGeminiModelSupportImagine(name) ||
		hasAnyTag(tags, "图片", "图像", "生图", "绘图", "image") ||
		(cfg != nil && (slices.Contains(cfg.Capabilities, ToonflowCapTextToImage) ||
			slices.Contains(cfg.Capabilities, ToonflowCapImageToImage) ||
			slices.Contains(cfg.Capabilities, ToonflowCapImageInpainting)))):
		imageProtocol = "gemini-native"
	}

	videoProtocol := ""
	if slices.Contains(input.PluginProtocols, "openai_video") ||
		slices.Contains(input.SupportedEndpoints, constant.EndpointTypeOpenAIVideo) {
		videoProtocol = "openai-video"
	}

	audioProtocol := ""
	if hasOpenAIAudioChannel {
		audioProtocol = "openai-audio"
	} else if canChat {
		audioProtocol = "chat-multimodal-stt"
	}

	var resolvedCaps []string
	addCap := func(capName string) {
		if !slices.Contains(resolvedCaps, capName) {
			resolvedCaps = append(resolvedCaps, capName)
		}
	}

	if cfg != nil && cfg.Explicit {
		for _, capName := range cfg.Capabilities {
			switch capName {
			case ToonflowCapTextToText, ToonflowCapVision, ToonflowCapTools:
				if canChat {
					addCap(capName)
				}
			case ToonflowCapTextToImage:
				if imageProtocol != "" {
					addCap(capName)
				}
			case ToonflowCapImageToImage, ToonflowCapImageInpainting:
				if imageProtocol != "" && (cfg.MaxReferenceImages == nil || *cfg.MaxReferenceImages >= 1) {
					if capName == ToonflowCapImageInpainting && !cfg.SupportsNativeMask && cfg.MaxReferenceImages != nil && *cfg.MaxReferenceImages < 2 {
						continue
					}
					addCap(capName)
				}
			case ToonflowCapTextToVideo, ToonflowCapImageToVideo, ToonflowCapFirstLastFrameToVideo:
				if videoProtocol != "" {
					addCap(capName)
				}
			case ToonflowCapTextToSpeech, ToonflowCapTextToAudio:
				if audioProtocol == "openai-audio" {
					addCap(capName)
				}
			case ToonflowCapSpeechToText:
				if audioProtocol != "" {
					addCap(capName)
				}
			}
		}
	} else {
		hasTextTag := hasAnyTag(tags, "文本", "对话", "语言", "推理", "text", "chat", "llm")
		hasImageTag := hasAnyTag(tags, "图片", "图像", "生图", "绘图", "image")
		hasVideoTag := hasAnyTag(tags, "视频", "video")
		hasTTSTag := hasAnyTag(tags, "tts", "语音合成", "朗读", "配音")
		hasASRTag := hasAnyTag(tags, "asr", "stt", "语音识别", "转录")

		isVideoModel := videoProtocol != "" && (slices.Contains(input.PluginProtocols, "openai_video") || isDedicatedVideoModelName(lowerName) || hasVideoTag)
		isImageModel := imageProtocol != "" && (isDedicatedImageModelName(lowerName) || (hasImageTag && !hasTextTag))
		isTTSModel := audioProtocol == "openai-audio" && (strings.Contains(lowerName, "tts") || hasTTSTag)
		isASRModel := (audioProtocol == "openai-audio" && (strings.Contains(lowerName, "whisper") || strings.Contains(lowerName, "transcrib") || strings.Contains(lowerName, "asr") || hasASRTag)) ||
			(audioProtocol == "chat-multimodal-stt" && hasASRTag && !hasTextTag)

		if isVideoModel {
			addCap(ToonflowCapTextToVideo)
			addCap(ToonflowCapImageToVideo)
			if strings.HasPrefix(lowerName, "gemini-omni") || strings.HasPrefix(lowerName, "veo") ||
				strings.Contains(lowerName, "kling") || strings.Contains(lowerName, "vidu") ||
				strings.Contains(lowerName, "seedance") || strings.Contains(lowerName, "wan") ||
				hasAnyTag(tags, "首尾帧", "编辑视频") {
				addCap(ToonflowCapFirstLastFrameToVideo)
			}
		}

		if isImageModel {
			addCap(ToonflowCapTextToImage)
			if supportsReferenceImageEditingByName(lowerName, imageProtocol) {
				addCap(ToonflowCapImageToImage)
				addCap(ToonflowCapImageInpainting)
			}
		}

		if isTTSModel {
			addCap(ToonflowCapTextToSpeech)
		}
		if isASRModel {
			addCap(ToonflowCapSpeechToText)
		}

		pureNonTextByTag := !hasTextTag && (hasImageTag || hasVideoTag || hasTTSTag || hasASRTag)
		pureNonTextByName := false
		for _, marker := range []string{
			"embedding", "rerank", "whisper", "transcrib", "tts", "audio", "realtime", "moderation",
			"dall-e", "gpt-image", "sora", "imagen", "veo", "banana", "gemini-omni",
		} {
			if strings.Contains(lowerName, marker) {
				pureNonTextByName = true
				break
			}
		}
		if strings.Contains(lowerName, "-image") && !hasTextTag {
			pureNonTextByName = true
		}

		if canChat && !pureNonTextByTag && !pureNonTextByName && !isVideoModel && !isTTSModel && !isASRModel {
			addCap(ToonflowCapTextToText)
			if isLikelyVisionLanguageModel(lowerName, tags) {
				addCap(ToonflowCapVision)
			}
			if !isToolUnsupportedChatModel(lowerName) {
				addCap(ToonflowCapTools)
			}
		}
	}

	if len(resolvedCaps) == 0 {
		return nil, false
	}

	item := &ToonflowCatalogItem{
		ModelID:       name,
		DisplayName:   name,
		Provider:      input.Owner,
		Protocol:      "openai-completions",
		ImageProtocol: imageProtocol,
		VideoProtocol: videoProtocol,
		AudioProtocol: audioProtocol,
		Capabilities:  resolvedCaps,
	}

	if cfg != nil {
		item.MaxReferenceImages = cfg.MaxReferenceImages
		item.SupportsNativeMask = cfg.SupportsNativeMask
		item.ImageSizes = cfg.ImageSizes
		item.ImageRatios = cfg.ImageRatios
		item.VideoModes = cfg.VideoModes
		item.VideoRatios = cfg.VideoRatios
		item.DurationResolutionMap = cfg.DurationResolutionMap
		item.VideoAudio = cfg.VideoAudio
		item.Voices = cfg.Voices
		item.AudioFormats = cfg.AudioFormats
		item.ReasoningLevels = cfg.ReasoningLevels
	}
	applyDefaultMediaConstraints(item, lowerName, cfg)

	return item, true
}
