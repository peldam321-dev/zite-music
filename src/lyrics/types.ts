export type LyricWord = {
  /** Start time in seconds. */
  time: number
  /** End time in seconds (optional; derived from next word or line end). */
  endTime?: number
  text: string
}

export type LyricLine = {
  /** Line start time in seconds. */
  time: number
  /** Full plain text of the line. */
  text: string
  /** Optional word-level timestamps (Enhanced LRC `<mm:ss.xx>word`). */
  words?: LyricWord[]
}

export type LyricsKind = 'synced' | 'plain' | 'instrumental' | 'unavailable' | 'temporary-error'

export type LyricsProviderId =
  | 'creator'
  | 'licensed'
  | 'lrclib'
  | 'openai-audio'
  | 'gemini-audio'
  | 'none'

export type CompletenessStatus = 'verified' | 'partial' | 'instrumental' | 'unverified'

export type LyricsPayload = {
  kind: LyricsKind
  /** Populated when kind === 'synced'. Sorted ascending by `time`. */
  syncedLines: LyricLine[]
  /** True when at least one line carries word-level timestamps. */
  hasWordSync: boolean
  /** Populated when kind === 'plain' (or derived from syncedLines). */
  plainLines: string[]
  provider: LyricsProviderId
  /** Confidence score (0..1) from metadata matcher when applicable. */
  matchConfidence?: number
  /** Result of completeness validation. */
  completeness?: CompletenessStatus
  /** Epoch ms when fetched (used for cache TTL & background refresh). */
  retrievedAt?: number
  /** Optional non-sensitive error hint when kind === 'temporary-error'. */
  errorReason?: string
}

export type LyricsLookupQuery = {
  trackId: number
  title: string
  artist: string
  album?: string
  isrc?: string
  /** Track duration in seconds (parsed from metadata or `<audio>.duration`). */
  durationSeconds: number
  audioUrl?: string
  savedCustomLyrics?: string
}

export type ProviderAttemptResult = {
  payload: LyricsPayload | null
  temporaryError?: boolean
  failureReason?: string
  matchConfidence?: number
  completenessReason?: string
}

/**
 * Commercial-ready provider contract.
 * Swap or add a licensed provider (e.g. Musixmatch, LyricFind) by implementing this interface.
 */
export interface LyricsProvider {
  readonly id: LyricsProviderId
  fetch(query: LyricsLookupQuery, signal: AbortSignal): Promise<ProviderAttemptResult>
}

export type LyricsDiagnosticEntry = {
  timestamp: string
  trackId: number
  title: string
  artist: string
  providerQueried: LyricsProviderId
  responseTimeMs: number
  matchConfidence: number | null
  format: LyricsKind
  completeness: CompletenessStatus | 'rejected'
  fallbackProviderUsed: LyricsProviderId | null
  failureReason: string | null
  cacheHit: boolean
}
