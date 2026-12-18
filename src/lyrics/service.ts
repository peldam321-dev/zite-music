import type { Track } from '../data/tracks'
import { cacheKeyFor, clearLyricsCacheStore, readLyricsCache, writeLyricsCache } from './cache'
import { recordLyricsDiagnostic } from './diagnostics'
import { buildLyricsPayload } from './lrcParser'
import { geminiAudioProvider } from './providers/geminiAudio'
import { licensedLyricsProvider } from './providers/licensed'
import { lrclibProvider } from './providers/lrclib'
import type { LyricsLookupQuery, LyricsPayload, LyricsProvider, LyricsProviderId } from './types'
import { validateLyricsCompleteness } from './validator'

const inFlight = new Map<string, Promise<LyricsPayload>>()

/**
 * Ordered multi-provider chain:
 * 1. Primary commercial licensed provider (when configured)
 * 2. LRCLIB (metadata-matched + completeness-validated)
 * 3. Multi-AI Audio Transcription (OpenAI Whisper + Gemini audio fallback on `/api/lyrics`)
 */
const PROVIDERS: readonly LyricsProvider[] = [licensedLyricsProvider, lrclibProvider, geminiAudioProvider]

export function parseDurationToSeconds(duration?: string): number {
  if (!duration) return 0
  const parts = duration.split(':').map((part) => Number(part.trim()))
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return parts[0] * 60 + parts[1]
  }
  return 0
}

export function clearLyricsCache(): void {
  clearLyricsCacheStore()
}

export function buildLookupQuery(track: Track, savedCustomLyrics?: string, actualDuration?: number): LyricsLookupQuery {
  const durationSeconds =
    actualDuration && Number.isFinite(actualDuration) && actualDuration > 0
      ? actualDuration
      : parseDurationToSeconds(track.duration)
  return {
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    durationSeconds,
    audioUrl: track.audio,
    savedCustomLyrics: savedCustomLyrics ?? track.lyrics,
  }
}

async function runProviderChain(query: LyricsLookupQuery, signal: AbortSignal): Promise<LyricsPayload> {
  let bestFallbackPlain: LyricsPayload | null = null
  let sawTemporaryError = false
  let lastFailureReason: string | null = null
  let firstProviderTried: LyricsProviderId | null = null

  for (const provider of PROVIDERS) {
    if (signal.aborted) break
    if (!firstProviderTried) firstProviderTried = provider.id

    const startedAt = Date.now()
    const attempt = await provider.fetch(query, signal)
    const elapsed = Date.now() - startedAt

    if (signal.aborted) break

    if (attempt.temporaryError) {
      sawTemporaryError = true
    }

    if (attempt.payload) {
      const check = validateLyricsCompleteness(attempt.payload, query.durationSeconds)
      const isPreferred =
        (attempt.payload.kind === 'synced' && check.isComplete) ||
        attempt.payload.kind === 'instrumental'

      recordLyricsDiagnostic({
        trackId: query.trackId,
        title: query.title,
        artist: query.artist,
        providerQueried: provider.id,
        responseTimeMs: elapsed,
        matchConfidence: attempt.matchConfidence ?? attempt.payload.matchConfidence ?? null,
        format: attempt.payload.kind,
        completeness: check.isComplete ? check.status : 'rejected',
        fallbackProviderUsed: firstProviderTried && firstProviderTried !== attempt.payload.provider ? attempt.payload.provider : null,
        failureReason: check.isComplete ? null : check.reason,
        cacheHit: false,
      })

      if (isPreferred) {
        return { ...attempt.payload, completeness: check.status }
      }

      // Keep verified plain lyrics as a strong candidate while still checking if a subsequent provider has complete synced lyrics.
      if (attempt.payload.kind === 'plain' && check.isComplete && !bestFallbackPlain) {
        bestFallbackPlain = { ...attempt.payload, completeness: check.status }
      }
    } else {
      lastFailureReason = attempt.failureReason ?? 'No match'
      recordLyricsDiagnostic({
        trackId: query.trackId,
        title: query.title,
        artist: query.artist,
        providerQueried: provider.id,
        responseTimeMs: elapsed,
        matchConfidence: attempt.matchConfidence ?? null,
        format: attempt.temporaryError ? 'temporary-error' : 'unavailable',
        completeness: 'rejected',
        fallbackProviderUsed: null,
        failureReason: lastFailureReason,
        cacheHit: false,
      })
    }
  }

  if (bestFallbackPlain) {
    return bestFallbackPlain
  }

  if (sawTemporaryError) {
    return {
      kind: 'temporary-error',
      syncedLines: [],
      hasWordSync: false,
      plainLines: [],
      provider: 'none',
      completeness: 'unverified',
      errorReason: lastFailureReason || 'Lyrics service temporarily busy. Tap Retry in a moment.',
    }
  }

  return {
    kind: 'unavailable',
    syncedLines: [],
    hasWordSync: false,
    plainLines: [],
    provider: 'none',
    completeness: 'unverified',
  }
}

/**
 * Multi-provider lyrics resolver with:
 * - Immediate creator/custom lyrics check
 * - Instant verified cache hit + background stale refresh
 * - Simultaneous request deduplication & AbortSignal cancellation
 * - Multi-provider completeness validation & fallback
 */
export async function resolveLyrics(query: LyricsLookupQuery, signal: AbortSignal): Promise<LyricsPayload> {
  // 1. Creator / user-provided lyrics always take priority
  if (query.savedCustomLyrics && query.savedCustomLyrics.trim().length > 0) {
    const custom = buildLyricsPayload(query.savedCustomLyrics, 'creator')
    if (custom) {
      return { ...custom, matchConfidence: 1, completeness: 'verified' }
    }
  }

  // 2. Immediate local cache hit (with background refresh when stale)
  const cached = readLyricsCache(query)
  if (cached) {
    recordLyricsDiagnostic({
      trackId: query.trackId,
      title: query.title,
      artist: query.artist,
      providerQueried: cached.record.provider,
      responseTimeMs: 0,
      matchConfidence: cached.record.payload.matchConfidence ?? null,
      format: cached.record.payload.kind,
      completeness: cached.record.payload.completeness ?? 'verified',
      fallbackProviderUsed: null,
      failureReason: null,
      cacheHit: true,
    })

    if (cached.isStale) {
      const bgController = new AbortController()
      void runProviderChain(query, bgController.signal).then((fresh) => {
        if (fresh.kind === 'synced' || fresh.kind === 'plain' || fresh.kind === 'instrumental') {
          writeLyricsCache(query, fresh)
        }
      })
    }

    return cached.record.payload
  }

  // 3. Deduplicate concurrent requests for the same track
  const key = cacheKeyFor(query)
  const existing = inFlight.get(key)
  if (existing) {
    return existing
  }

  const job = runProviderChain(query, signal)
    .then((result) => {
      if (!signal.aborted) {
        writeLyricsCache(query, result)
      }
      return result
    })
    .finally(() => {
      inFlight.delete(key)
    })

  inFlight.set(key, job)
  return job
}

/**
 * Convenience wrapper used by React hooks.
 */
export async function getLyricsForTrack(
  track: Track,
  options?: { savedCustomLyrics?: string; actualDuration?: number; signal?: AbortSignal },
): Promise<LyricsPayload> {
  const controller = new AbortController()
  const signal = options?.signal ?? controller.signal
  const query = buildLookupQuery(track, options?.savedCustomLyrics, options?.actualDuration)
  return resolveLyrics(query, signal)
}

/**
 * Silently prefetch lyrics for the next queued track in the background so switching tracks is instant.
 */
export function prefetchLyrics(track: Track | null | undefined, savedCustomLyrics?: string): void {
  if (!track) return
  const query = buildLookupQuery(track, savedCustomLyrics)
  if (query.savedCustomLyrics?.trim()) return
  if (readLyricsCache(query)) return
  const key = cacheKeyFor(query)
  if (inFlight.has(key)) return

  const controller = new AbortController()
  void resolveLyrics(query, controller.signal).catch(() => {
    // Silent background prefetch
  })
}
