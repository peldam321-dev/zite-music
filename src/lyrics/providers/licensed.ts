import { buildLyricsPayload } from '../lrcParser'
import { matchTrackMetadata, normalizeTrackIdentity } from '../matcher'
import type { LyricsLookupQuery, LyricsProvider, ProviderAttemptResult } from '../types'
import { validateLyricsCompleteness } from '../validator'

type LicensedApiResponse = {
  configured?: boolean
  title?: string
  artist?: string
  album?: string
  duration?: number
  isrc?: string
  instrumental?: boolean
  syncedLyrics?: string
  plainLyrics?: string
}

// Once a commercial lyrics provider (e.g. Musixmatch / LyricFind) is connected to `/api/lyrics-licensed`,
// flip VITE_LICENSED_LYRICS_ENABLED=true and this adapter automatically becomes Priority #1.
const LICENSED_ENABLED =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.env !== 'undefined' &&
  import.meta.env.VITE_LICENSED_LYRICS_ENABLED === 'true'

/**
 * Primary Commercial Licensed Lyrics Provider Slot.
 * Stays dormant (0 network overhead) until `VITE_LICENSED_LYRICS_ENABLED=true` is configured.
 */
export const licensedLyricsProvider: LyricsProvider = {
  id: 'licensed',

  async fetch(query: LyricsLookupQuery, signal: AbortSignal): Promise<ProviderAttemptResult> {
    if (!LICENSED_ENABLED) {
      return { payload: null, failureReason: 'Licensed provider not configured' }
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    const onAbort = () => controller.abort()
    signal.addEventListener('abort', onAbort, { once: true })

    try {
      const res = await fetch('/api/lyrics-licensed', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: query.title,
          artist: query.artist,
          album: query.album,
          durationSeconds: query.durationSeconds,
          isrc: query.isrc,
        }),
      })

      if (res.status === 429 || res.status >= 500) {
        return { payload: null, temporaryError: true, failureReason: `HTTP ${res.status}` }
      }
      if (!res.ok) {
        return { payload: null, failureReason: `HTTP ${res.status}` }
      }

      const data = (await res.json()) as LicensedApiResponse
      if (data.configured === false) {
        return { payload: null, failureReason: 'Licensed backend not configured' }
      }

      const target = normalizeTrackIdentity(query)
      const match = matchTrackMetadata(target, {
        title: data.title ?? query.title,
        artist: data.artist ?? query.artist,
        album: data.album,
        durationSeconds: data.duration ?? query.durationSeconds,
        isrc: data.isrc,
      })

      if (!match.accepted) {
        return { payload: null, matchConfidence: match.confidence, failureReason: match.reason }
      }

      if (data.instrumental) {
        return {
          payload: {
            kind: 'instrumental',
            syncedLines: [],
            hasWordSync: false,
            plainLines: [],
            provider: 'licensed',
            matchConfidence: match.confidence,
            completeness: 'instrumental',
          },
          matchConfidence: match.confidence,
        }
      }

      const plainPayload = data.plainLyrics ? buildLyricsPayload(data.plainLyrics, 'licensed') : null
      if (data.syncedLyrics) {
        const synced = buildLyricsPayload(data.syncedLyrics, 'licensed')
        if (synced) {
          const check = validateLyricsCompleteness(synced, query.durationSeconds, plainPayload?.plainLines)
          if (check.isComplete) {
            return {
              payload: { ...synced, matchConfidence: match.confidence, completeness: check.status },
              matchConfidence: match.confidence,
              completenessReason: check.reason,
            }
          }
        }
      }

      if (plainPayload) {
        const check = validateLyricsCompleteness(plainPayload, query.durationSeconds)
        if (check.isComplete) {
          return {
            payload: { ...plainPayload, matchConfidence: match.confidence, completeness: check.status },
            matchConfidence: match.confidence,
            completenessReason: check.reason,
          }
        }
      }

      return { payload: null, matchConfidence: match.confidence, failureReason: 'Incomplete lyrics from licensed provider' }
    } catch (err: unknown) {
      if (signal.aborted) return { payload: null, failureReason: 'Aborted' }
      return {
        payload: null,
        temporaryError: true,
        failureReason: err instanceof Error ? err.message : 'Network error',
      }
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
    }
  },
}
