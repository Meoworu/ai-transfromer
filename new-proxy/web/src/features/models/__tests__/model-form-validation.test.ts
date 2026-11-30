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
import { describe, expect, it } from 'vitest'

import {
  MODEL_FORM_DEFAULT_VALUES,
  transformFormDataToModelPayload,
  transformModelToFormDefaults,
} from '../lib/model-form'
import type { Model } from '../types'

const model: Model = {
  id: 1,
  model_name: 'video-model',
  description: '',
  icon: '',
  tags: '',
  vendor_id: 1,
  endpoints: '',
  name_rule: 0,
  status: 1,
  sync_official: 1,
  created_time: 0,
  updated_time: 0,
  enable_groups: [],
  quota_types: [],
  capabilities: {
    explicit: true,
    capabilities: ['textToVideo'],
    duration_resolution_map: [{ duration: [8], resolution: ['720p'] }],
  },
}

describe('model video capability form validation', () => {
  it('rejects clearing durations or resolutions while video generation remains enabled', () => {
    const defaults = transformModelToFormDefaults(model)

    expect(() =>
      transformFormDataToModelPayload({
        ...defaults,
        video_durations: [],
      })
    ).toThrow(
      'Video durations and resolutions are required when video generation is enabled.'
    )
    expect(() =>
      transformFormDataToModelPayload({
        ...defaults,
        video_resolutions: [],
      })
    ).toThrow(
      'Video durations and resolutions are required when video generation is enabled.'
    )
  })

  it('rejects added options that have no known duration and resolution mapping', () => {
    const defaults = transformModelToFormDefaults(model)

    expect(() =>
      transformFormDataToModelPayload({
        ...defaults,
        video_durations: [...defaults.video_durations, '6'],
      })
    ).toThrow(
      'Adding video durations or resolutions requires configuring their supported combinations.'
    )
  })

  it('allows removing a complete existing combination', () => {
    const defaults = transformModelToFormDefaults({
      ...model,
      capabilities: {
        explicit: true,
        capabilities: ['textToVideo'],
        duration_resolution_map: [
          { duration: [4], resolution: ['1080p'] },
          { duration: [8], resolution: ['720p'] },
        ],
      },
    })
    const payload = transformFormDataToModelPayload({
      ...defaults,
      video_durations: ['8'],
      video_resolutions: ['720p'],
    })

    expect(payload.capabilities).toMatchObject({
      duration_resolution_map: [{ duration: [8], resolution: ['720p'] }],
    })
  })

  it.each([
    { video_durations: ['4', '8'], video_resolutions: ['720p'] },
    { video_durations: ['4'], video_resolutions: ['720p', '1080p'] },
    { video_durations: ['4'], video_resolutions: ['1080p'] },
  ])('rejects selections with unmatched options: %j', (selection) => {
    const defaults = transformModelToFormDefaults({
      ...model,
      capabilities: {
        explicit: true,
        capabilities: ['textToVideo'],
        duration_resolution_map: [
          { duration: [4], resolution: ['720p'] },
          { duration: [8], resolution: ['1080p'] },
        ],
      },
    })

    expect(() =>
      transformFormDataToModelPayload({ ...defaults, ...selection })
    ).toThrow(
      'Every selected video duration and resolution must have a supported combination.'
    )
  })

  it.each(['4.5', '8oops', '0', '-1', '601', '', '1e2'])(
    'rejects the invalid duration %j even alongside valid options',
    (duration) => {
      expect(() =>
        transformFormDataToModelPayload({
          ...MODEL_FORM_DEFAULT_VALUES,
          explicit_capabilities: true,
          capabilities: ['textToVideo'],
          video_durations: ['8', duration],
          video_resolutions: ['720p'],
        })
      ).toThrow('Video durations must be whole seconds from 1 to 600.')
    }
  )

  it('saves valid duration boundaries without truncation', () => {
    const payload = transformFormDataToModelPayload({
      ...MODEL_FORM_DEFAULT_VALUES,
      explicit_capabilities: true,
      capabilities: ['textToVideo'],
      video_durations: [' 1 ', '600'],
      video_resolutions: ['720p'],
    })

    expect(payload.capabilities).toMatchObject({
      duration_resolution_map: [{ duration: [1, 600], resolution: ['720p'] }],
    })
  })

  it('allows removing video capability without requiring its options', () => {
    const payload = transformFormDataToModelPayload({
      ...transformModelToFormDefaults(model),
      capabilities: [],
      video_durations: [],
      video_resolutions: [],
    })

    expect(payload.capabilities).toMatchObject({ capabilities: [] })
    expect(payload.capabilities).not.toHaveProperty('duration_resolution_map')
  })

  it('keeps defaults valid for a new model with no video capability', () => {
    expect(() =>
      transformFormDataToModelPayload(MODEL_FORM_DEFAULT_VALUES)
    ).not.toThrow()
  })
})
