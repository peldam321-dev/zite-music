import type { EqPresetId } from './audio/equalizer'

export type AudioQuality = 'low' | 'normal' | 'high' | 'lossless'
export type LyricsSize = 'compact' | 'standard' | 'large'
export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'track-end'

export type UserSettings = {
  // Audio Quality
  streamingQuality: AudioQuality
  dataSaver: boolean

  // Real 10-Band VLC Equalizer + Bass Booster + Live Visualizer
  eqEnabled: boolean
  eqPreset: EqPresetId
  eqPreamp: number
  eqBands: number[]
  bassBoost: number
  visualizerEnabled: boolean

  // Playback
  playbackSpeed: number
  normalizeVolume: boolean
  autoplay: boolean
  crossfadeSeconds: number

  // Lyrics, Notifications & Privacy
  lyricsSize: LyricsSize
  privateSession: boolean
  dailyReminders: boolean
}

export const DEFAULT_SETTINGS: UserSettings = {
  streamingQuality: 'high',
  dataSaver: false,

  eqEnabled: true,
  eqPreset: 'flat',
  eqPreamp: 0,
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bassBoost: 0,
  visualizerEnabled: true,

  playbackSpeed: 1,
  normalizeVolume: true,
  autoplay: true,
  crossfadeSeconds: 0,

  lyricsSize: 'standard',
  privateSession: false,
  dailyReminders: true,
}

export const STREAMING_QUALITIES: { id: AudioQuality; label: string; bitrate: string }[] = [
  { id: 'low', label: 'Low', bitrate: '96 kbps' },
  { id: 'normal', label: 'Normal', bitrate: '160 kbps' },
  { id: 'high', label: 'High', bitrate: '320 kbps' },
  { id: 'lossless', label: 'Lossless', bitrate: 'Hi-Fi' },
]

export function mergeSettings(saved: Partial<UserSettings> | null | undefined): UserSettings {
  const merged = { ...DEFAULT_SETTINGS, ...(saved ?? {}) }
  if (!Array.isArray(merged.eqBands) || merged.eqBands.length !== 10) {
    merged.eqBands = [...DEFAULT_SETTINGS.eqBands]
  }
  return merged
}
