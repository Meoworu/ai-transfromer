import { t } from 'i18next'
/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { z } from 'zod'

import type { Model, ModelCapabilityConfig, ModelVoiceOption } from '../types'
import { parseModelTags as parseTagsFromUtils } from './model-utils'

export const MODEL_CAPABILITY_KEYS = [
  'textToText',
  'vision',
  'tools',
  'textToImage',
  'imageToImage',
  'imageInpainting',
  'textToVideo',
  'imageToVideo',
  'firstLastFrameToVideo',
  'textToSpeech',
  'textToAudio',
  'speechToText',
] as const

// ============================================================================
// Model Form Schema
// ============================================================================

/**
 * Model form validation schema
 */
export const modelFormSchema = z.object({
  id: z.number().optional(),
  model_name: z.string().min(1, 'Model name is required'),
  description: z.string().default(''),
  icon: z.string().default(''),
  tags: z.array(z.string()).default([]),
  vendor_id: z.number(),
  endpoints: z.string().default(''),
  name_rule: z.number().min(0).max(3).default(0),
  status: z.boolean().default(true),
  sync_official: z.boolean().default(true),
  enable_groups: z.array(z.string()).default([]),
  quota_types: z.array(z.number()).default([]),
  explicit_capabilities: z.boolean().default(false),
  had_explicit_capabilities: z.boolean().default(false),
  capabilities: z.array(z.string()).default([]),
  max_reference_images: z.string().default(''),
  supports_native_mask: z.boolean().default(false),
  image_sizes: z.array(z.string()).default([]),
  image_ratios: z.array(z.string()).default([]),
  video_durations: z.array(z.string()).default([]),
  video_resolutions: z.array(z.string()).default([]),
  original_duration_resolution_map: z
    .array(
      z.object({
        duration: z.array(z.number()),
        resolution: z.array(z.string()),
      })
    )
    .default([]),
  original_video_modes: z.array(z.string()).default([]),
  original_reasoning_levels: z.array(z.string()).default([]),
  video_ratios: z.array(z.string()).default([]),
  video_audio: z.string().default(''),
  voices_text: z.string().default(''),
  audio_formats: z.array(z.string()).default([]),
})

export type ModelFormValues = z.infer<typeof modelFormSchema>

export const MODEL_FORM_DEFAULT_VALUES: ModelFormValues = {
  model_name: '',
  description: '',
  icon: '',
  tags: [],
  vendor_id: 0,
  endpoints: '',
  name_rule: 0,
  status: true,
  sync_official: true,
  enable_groups: [],
  quota_types: [],
  explicit_capabilities: false,
  had_explicit_capabilities: false,
  capabilities: [],
  max_reference_images: '',
  supports_native_mask: false,
  image_sizes: [],
  image_ratios: [],
  video_durations: [],
  video_resolutions: [],
  original_duration_resolution_map: [],
  original_video_modes: [],
  original_reasoning_levels: [],
  video_ratios: [],
  video_audio: '',
  voices_text: '',
  audio_formats: [],
}

// ============================================================================
// Vendor Form Schema
// ============================================================================

/**
 * Vendor form validation schema
 */
export const vendorFormSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(1, 'Vendor name is required'),
  description: z.string().default(''),
  icon: z.string().default(''),
  status: z.number().default(1),
})

export type VendorFormValues = z.infer<typeof vendorFormSchema>

// ============================================================================
// Form Data Transformation
// ============================================================================

function formatVoicesToText(voices?: ModelVoiceOption[]): string {
  if (!voices?.length) return ''
  return voices
    .map((item) =>
      item.title && item.title !== item.voice
        ? `${item.title}:${item.voice}`
        : item.voice
    )
    .join('\n')
}

function parseVoicesFromText(text: string): ModelVoiceOption[] | undefined {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (!lines.length) return undefined
  return lines.map((line) => {
    const colonIndex = line.indexOf(':')
    if (colonIndex <= 0) {
      return { title: line, voice: line }
    }
    const title = line.slice(0, colonIndex).trim()
    const voice = line.slice(colonIndex + 1).trim()
    return { title: title || voice, voice: voice || title }
  })
}

/**
 * Transform model to form default values
 */
export function transformModelToFormDefaults(model: Model): ModelFormValues {
  const caps = model.capabilities
  const durations = [
    ...new Set(
      (caps?.duration_resolution_map ?? []).flatMap((item) => item.duration)
    ),
  ].map(String)
  const resolutions = [
    ...new Set(
      (caps?.duration_resolution_map ?? []).flatMap((item) => item.resolution)
    ),
  ]
  return {
    id: model.id,
    model_name: model.model_name,
    description: model.description || '',
    icon: model.icon || '',
    tags: parseTagsFromUtils(model.tags),
    vendor_id: model.vendor_id ?? 0,
    endpoints: model.endpoints || '',
    name_rule: model.name_rule || 0,
    status: model.status === 1,
    sync_official: model.sync_official === 1,
    enable_groups: model.enable_groups || [],
    quota_types: model.quota_types || [],
    explicit_capabilities: Boolean(caps?.explicit),
    had_explicit_capabilities: Boolean(caps?.explicit),
    capabilities: caps?.capabilities || [],
    max_reference_images:
      caps?.max_reference_images !== undefined
        ? String(caps.max_reference_images)
        : '',
    supports_native_mask: Boolean(caps?.supports_native_mask),
    image_sizes: caps?.image_sizes || [],
    image_ratios: caps?.image_ratios || [],
    video_durations: durations,
    video_resolutions: resolutions,
    original_duration_resolution_map: caps?.duration_resolution_map || [],
    original_video_modes: caps?.video_modes || [],
    original_reasoning_levels: caps?.reasoning_levels || [],
    video_ratios: caps?.video_ratios || [],
    video_audio: caps?.video_audio || '',
    voices_text: formatVoicesToText(caps?.voices),
    audio_formats: caps?.audio_formats || [],
  }
}

/**
 * Transform form data to model create/update payload
 */
export function transformFormDataToModelPayload(
  formData: ModelFormValues
): Partial<Model> {
  const payload: Partial<Model> = {
    id: formData.id,
    model_name: formData.model_name,
    description: formData.description || '',
    icon: formData.icon || '',
    tags: formatTagsArray(formData.tags),
    vendor_id: formData.vendor_id,
    endpoints: formData.endpoints || '',
    name_rule: formData.name_rule,
    status: formData.status ? 1 : 0,
    sync_official: formData.sync_official ? 1 : 0,
    enable_groups: formData.enable_groups,
    quota_types: formData.quota_types,
  }

  if (formData.explicit_capabilities) {
    const capabilityConfig: ModelCapabilityConfig = {
      explicit: true,
      capabilities: formData.capabilities,
    }
    if (formData.original_video_modes.length > 0) {
      capabilityConfig.video_modes = formData.original_video_modes
    }
    if (formData.original_reasoning_levels.length > 0) {
      capabilityConfig.reasoning_levels = formData.original_reasoning_levels
    }
    const maxRefText = formData.max_reference_images.trim()
    if (maxRefText !== '') {
      const parsedMax = Number.parseInt(maxRefText, 10)
      if (!Number.isNaN(parsedMax)) {
        capabilityConfig.max_reference_images = parsedMax
      }
    }
    if (formData.supports_native_mask) {
      capabilityConfig.supports_native_mask = true
    }
    if (formData.image_sizes.length > 0) {
      capabilityConfig.image_sizes = formData.image_sizes
    }
    if (formData.image_ratios.length > 0) {
      capabilityConfig.image_ratios = formData.image_ratios
    }
    const durationTexts = formData.video_durations.map((item) => item.trim())
    const parsedDurations = durationTexts.map(Number)
    const cleanedResolutions = formData.video_resolutions
      .map((item) => item.trim())
      .filter(Boolean)
    const videoGenerationEnabled = formData.capabilities.some((capability) =>
      ['textToVideo', 'imageToVideo', 'firstLastFrameToVideo'].includes(
        capability
      )
    )
    if (videoGenerationEnabled) {
      if (
        durationTexts.some(
          (text, index) =>
            !/^\d+$/.test(text) ||
            !Number.isInteger(parsedDurations[index]) ||
            parsedDurations[index] < 1 ||
            parsedDurations[index] > 600
        )
      ) {
        throw new Error(
          t('Video durations must be whole seconds from 1 to 600.')
        )
      }
      if (parsedDurations.length === 0 || cleanedResolutions.length === 0) {
        if (
          formData.original_duration_resolution_map.length > 0 ||
          parsedDurations.length !== cleanedResolutions.length
        ) {
          throw new Error(
            t(
              'Video durations and resolutions are required when video generation is enabled.'
            )
          )
        }
      } else if (formData.original_duration_resolution_map.length > 0) {
        const originalDurations = new Set(
          formData.original_duration_resolution_map.flatMap(
            (item) => item.duration
          )
        )
        const originalResolutions = new Set(
          formData.original_duration_resolution_map.flatMap(
            (item) => item.resolution
          )
        )
        if (
          parsedDurations.some(
            (duration) => !originalDurations.has(duration)
          ) ||
          cleanedResolutions.some(
            (resolution) => !originalResolutions.has(resolution)
          )
        ) {
          throw new Error(
            t(
              'Adding video durations or resolutions requires configuring their supported combinations.'
            )
          )
        }
        const allowedDurations = new Set(parsedDurations)
        const allowedResolutions = new Set(cleanedResolutions)
        const durationResolutionMap = formData.original_duration_resolution_map
          .map((item) => ({
            duration: item.duration.filter((duration) =>
              allowedDurations.has(duration)
            ),
            resolution: item.resolution.filter((resolution) =>
              allowedResolutions.has(resolution)
            ),
          }))
          .filter(
            (item) => item.duration.length > 0 && item.resolution.length > 0
          )
        const matchedDurations = new Set(
          durationResolutionMap.flatMap((item) => item.duration)
        )
        const matchedResolutions = new Set(
          durationResolutionMap.flatMap((item) => item.resolution)
        )
        if (
          parsedDurations.some((duration) => !matchedDurations.has(duration)) ||
          cleanedResolutions.some(
            (resolution) => !matchedResolutions.has(resolution)
          )
        ) {
          throw new Error(
            t(
              'Every selected video duration and resolution must have a supported combination.'
            )
          )
        }
        capabilityConfig.duration_resolution_map = durationResolutionMap
      } else if (parsedDurations.length > 0 && cleanedResolutions.length > 0) {
        const allowedDurations = new Set(parsedDurations)
        const allowedResolutions = new Set(cleanedResolutions)
        capabilityConfig.duration_resolution_map = [
          {
            duration: [...allowedDurations].sort((a, b) => a - b),
            resolution: [...allowedResolutions],
          },
        ]
      }
    }
    if (formData.video_ratios.length > 0) {
      capabilityConfig.video_ratios = formData.video_ratios
    }
    if (formData.video_audio) {
      capabilityConfig.video_audio = formData.video_audio
    }
    const voices = parseVoicesFromText(formData.voices_text)
    if (voices?.length) {
      capabilityConfig.voices = voices
    }
    if (formData.audio_formats.length > 0) {
      capabilityConfig.audio_formats = formData.audio_formats
    }
    payload.capabilities = capabilityConfig
  } else if (formData.had_explicit_capabilities) {
    payload.capabilities = null
  }

  return payload
}

// ============================================================================
// Parsing and Formatting Helpers
// ============================================================================

/**
 * Format tags array to string
 */
export function formatTagsArray(tags: string[]): string {
  return tags.filter(Boolean).join(',')
}

/**
 * Validate JSON string
 */
export function validateJSON(value: string): boolean {
  if (!value || value.trim() === '') return true

  try {
    JSON.parse(value)
    return true
  } catch {
    return false
  }
}

/**
 * Validate endpoints JSON
 */
export function validateEndpoints(endpoints: string): boolean {
  return validateJSON(endpoints)
}
