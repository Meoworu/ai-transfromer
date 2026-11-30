package model

import (
	"testing"

	"github.com/QuantumNous/new-api/constant"
	"github.com/stretchr/testify/require"
)

func TestResolveToonflowCatalogItemVertexModels(t *testing.T) {
	vertexEndpoints := []constant.EndpointType{constant.EndpointTypeGemini, constant.EndpointTypeOpenAI}
	vertexChannels := []int{constant.ChannelTypeVertexAi}

	textItem, ok := ResolveToonflowCatalogItem(ToonflowModelResolveInput{
		ModelName:          "gemini-3.1-flash-lite",
		Owner:              "vertex-ai",
		Metadata:           &Model{ModelName: "gemini-3.1-flash-lite", Status: 1, Tags: "文本,多模态"},
		ChannelTypes:       vertexChannels,
		SupportedEndpoints: vertexEndpoints,
	})
	require.True(t, ok)
	require.Equal(t, []string{ToonflowCapTextToText, ToonflowCapVision, ToonflowCapTools}, textItem.Capabilities)

	gemini4Item, ok := ResolveToonflowCatalogItem(ToonflowModelResolveInput{
		ModelName:          "gemini-4-neon",
		Owner:              "vertex-ai",
		Metadata:           &Model{ModelName: "gemini-4-neon", Status: 1, Tags: "文本"},
		ChannelTypes:       vertexChannels,
		SupportedEndpoints: vertexEndpoints,
	})
	require.True(t, ok)
	require.Contains(t, gemini4Item.Capabilities, ToonflowCapVision)

	imageItem, ok := ResolveToonflowCatalogItem(ToonflowModelResolveInput{
		ModelName:          "gemini-nano-banana-2.1",
		Owner:              "vertex-ai",
		Metadata:           &Model{ModelName: "gemini-nano-banana-2.1", Status: 1, Tags: "图片"},
		ChannelTypes:       vertexChannels,
		SupportedEndpoints: vertexEndpoints,
	})
	require.True(t, ok)
	require.Equal(t, "gemini-native", imageItem.ImageProtocol)
	require.Equal(t, []string{ToonflowCapTextToImage, ToonflowCapImageToImage, ToonflowCapImageInpainting}, imageItem.Capabilities)
	require.NotContains(t, imageItem.Capabilities, ToonflowCapTextToText)
	require.Equal(t, []string{"1K", "2K", "4K"}, imageItem.ImageSizes)

	video11, ok := ResolveToonflowCatalogItem(ToonflowModelResolveInput{
		ModelName:          "gemini-omni-1.1-flash-preview",
		Owner:              "vertex-ai",
		Metadata:           &Model{ModelName: "gemini-omni-1.1-flash-preview", Status: 1, Tags: "视频"},
		ChannelTypes:       vertexChannels,
		SupportedEndpoints: vertexEndpoints,
		PluginProtocols:    []string{"openai_responses", "openai_video"},
	})
	require.True(t, ok)
	require.Equal(t, "openai-video", video11.VideoProtocol)
	require.Equal(t, []string{ToonflowCapTextToVideo, ToonflowCapImageToVideo, ToonflowCapFirstLastFrameToVideo}, video11.Capabilities)
	require.NotContains(t, video11.Capabilities, ToonflowCapTextToText)
	require.Len(t, video11.DurationResolutionMap, 1)
	require.Equal(t, 10, video11.DurationResolutionMap[0].Duration[len(video11.DurationResolutionMap[0].Duration)-1])

	video12, ok := ResolveToonflowCatalogItem(ToonflowModelResolveInput{
		ModelName:          "gemini-omni-1.2-flash",
		Owner:              "vertex-ai",
		Metadata:           &Model{ModelName: "gemini-omni-1.2-flash", Status: 1, Tags: "视频,编辑视频"},
		ChannelTypes:       vertexChannels,
		SupportedEndpoints: vertexEndpoints,
		PluginProtocols:    []string{"openai_responses", "openai_video"},
	})
	require.True(t, ok)
	require.Equal(t, 15, video12.DurationResolutionMap[0].Duration[len(video12.DurationResolutionMap[0].Duration)-1])
}

func TestResolveToonflowCatalogItemExplicitAndValidation(t *testing.T) {
	_, err := ValidateAndNormalizeToonflowCapabilities(&ToonflowCapabilityConfig{
		Explicit:     true,
		Capabilities: []string{"unknownCap"},
	})
	require.Error(t, err)

	badMax := -1
	_, err = ValidateAndNormalizeToonflowCapabilities(&ToonflowCapabilityConfig{
		Explicit:           true,
		Capabilities:       []string{ToonflowCapImageToImage},
		MaxReferenceImages: &badMax,
	})
	require.Error(t, err)

	// Explicit config cannot enable video on a text-only OpenAI channel without video protocol.
	_, ok := ResolveToonflowCatalogItem(ToonflowModelResolveInput{
		ModelName: "gpt-4o-mini",
		Owner:     "openai",
		Metadata: &Model{
			ModelName: "gpt-4o-mini",
			Status:    1,
			Capabilities: &ToonflowCapabilityConfig{
				Explicit:     true,
				Capabilities: []string{ToonflowCapTextToVideo},
			},
		},
		ChannelTypes:       []int{constant.ChannelTypeOpenAI},
		SupportedEndpoints: []constant.EndpointType{constant.EndpointTypeOpenAI},
	})
	require.False(t, ok)

	// Custom endpoint pointing away from POST /v1/chat/completions blocks textToText.
	_, ok = ResolveToonflowCatalogItem(ToonflowModelResolveInput{
		ModelName: "custom-model",
		Owner:     "openai",
		Metadata: &Model{
			ModelName: "custom-model",
			Status:    1,
			Endpoints: `{"openai":{"path":"/v1/responses","method":"POST"}}`,
		},
		ChannelTypes:       []int{constant.ChannelTypeOpenAI},
		SupportedEndpoints: []constant.EndpointType{constant.EndpointTypeOpenAI},
	})
	require.False(t, ok)
}
