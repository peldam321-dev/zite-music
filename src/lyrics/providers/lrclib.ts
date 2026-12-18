import { buildLyricsPayload } from '../lrcParser'
import { matchTrackMetadata, normalizeTrackIdentity } from '../matcher'
import type { LyricsLookupQuery, LyricsPayload, LyricsProvider, ProviderAttemptResult } from '../types'
import { validateLyricsCompleteness } from '../validator'

type LrcLibItem = {
  trackName?: string | null
  artistName?: string | null
  albumName?: string | null
  duration?: number | null
  syncedLyrics?: string | null
  plainLyrics?: string | null
  instrumental?: boolean
}

const REQUEST_TIMEOUT_MS = 4000

async function fetchJsonWithRetry<T>(
  url: string,
  signal: AbortSignal,
  retries = 1,
): Promise<{ data: T | null; temporaryError?: boolean; status?: number }> {
  let attempt = 0
  while (attempt <= retries) {
    if (signal.aborted) return { data: null }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    const onParentAbort = () => controller.abort()
    signal.addEventListener('abort', onParentAbort, { once: true })

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })

      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries && !signal.aborted) {
          const delay = 350 * Math.pow(2, attempt)
          await new Promise((resolve) => setTimeout(resolve, delay))
          attempt += 1
          continue
        }
        return { data: null, temporaryError: true, status: res.status }
      }

      if (!res.ok) return { data: null, status: res.status }
      const json = (await res.json()) as T
      return { data: json, status: res.status }
    } catch {
      if (signal.aborted) return { data: null }
      if (attempt < retries) {
        attempt += 1
        continue
      }
      return { data: null, temporaryError: true }
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', onParentAbort)
    }
  }
  return { data: null }
}

function evaluateCandidate(
  item: LrcLibItem,
  query: LyricsLookupQuery,
): { payload: LyricsPayload; confidence: number; completenessReason: string; isSyncedComplete: boolean } | null {
  const target = normalizeTrackIdentity(query)
  const match = matchTrackMetadata(target, {
    title: item.trackName,
    artist: item.artistName,
    album: item.albumName,
    durationSeconds: item.duration,
  })

  if (!match.accepted) return null

  if (item.instrumental) {
    return {
      payload: {
        kind: 'instrumental',
        syncedLines: [],
        hasWordSync: false,
        plainLines: [],
        provider: 'lrclib',
        matchConfidence: match.confidence,
        completeness: 'instrumental',
      },
      confidence: match.confidence,
      completenessReason: 'Explicitly marked instrumental',
      isSyncedComplete: true,
    }
  }

  const plainPayload = item.plainLyrics ? buildLyricsPayload(item.plainLyrics, 'lrclib') : null

  if (item.syncedLyrics) {
    const synced = buildLyricsPayload(item.syncedLyrics, 'lrclib')
    if (synced) {
      const check = validateLyricsCompleteness(synced, query.durationSeconds, plainPayload?.plainLines)
      if (check.isComplete) {
        return {
          payload: {
            ...synced,
            matchConfidence: match.confidence,
            completeness: check.status,
          },
          confidence: match.confidence,
          completenessReason: check.reason,
          isSyncedComplete: true,
        }
      }
    }
  }

  // If synced was absent or incomplete, prefer verified complete plain lyrics over broken half-synced lyrics.
  if (plainPayload) {
    const check = validateLyricsCompleteness(plainPayload, query.durationSeconds)
    if (check.isComplete) {
      return {
        payload: {
          ...plainPayload,
          matchConfidence: match.confidence,
          completeness: check.status,
        },
        confidence: match.confidence,
        completenessReason: check.reason,
        isSyncedComplete: false,
      }
    }
  }

  return null
}

/**
 * Upgraded LRCLIB provider:
 * 1. Tries exact `/api/get` lookup with normalized metadata.
 * 2. Falls back to `/api/search` and scores ALL candidates with `matcher.ts` + `validator.ts`,
 *    rejecting conflicting artists/durations and preferring complete synced > complete plain.
 */
export const lrclibProvider: LyricsProvider = {
  id: 'lrclib',

  async fetch(query: LyricsLookupQuery, signal: AbortSignal): Promise<ProviderAttemptResult> {
    const identity = normalizeTrackIdentity(query)
    if (!identity.coreTitle || !identity.primaryArtist) {
      return { payload: null, failureReason: 'Missing title or primary artist' }
    }

    let sawTempError = false

    // 1. Fast exact `/api/get` when duration is known
    if (identity.durationSeconds > 0) {
      const getParams = new URLSearchParams({
        track_name: identity.coreTitle,
        artist_name: identity.primaryArtist,
        duration: String(identity.durationSeconds),
      })
      if (identity.album) getParams.set('album_name', identity.album)

      const exact = await fetchJsonWithRetry<LrcLibItem>(
        `https://lrclib.net/api/get?${getParams.toString()}`,
        signal,
        1,
      )
      if (exact.temporaryError) sawTempError = true
      if (exact.data) {
        const evaluated = evaluateCandidate(exact.data, query)
        if (evaluated && evaluated.isSyncedComplete) {
          return {
            payload: evaluated.payload,
            matchConfidence: evaluated.confidence,
            completenessReason: evaluated.completenessReason,
          }
        }
      }
    }

    if (signal.aborted) return { payload: null, failureReason: 'Aborted' }

    // 2. Multi-candidate `/api/search` to handle featured artists, remasters, and punctuation differences
    const searchParams = new URLSearchParams({
      track_name: identity.coreTitle,
      artist_name: identity.primaryArtist,
    })
    const searchRes = await fetchJsonWithRetry<LrcLibItem[]>(
      `https://lrclib.net/api/search?${searchParams.toString()}`,
      signal,
      1,
    )
    if (searchRes.temporaryError) sawTempError = true

    const candidates = Array.isArray(searchRes.data) ? searchRes.data : []
    const evaluatedList = candidates
      .map((item) => evaluateCandidate(item, query))
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

    if (evaluatedList.length > 0) {
      // Sort: verified synced first, then highest match confidence
      evaluatedList.sort((a, b) => {
        if (a.isSyncedComplete !== b.isSyncedComplete) return a.isSyncedComplete ? -1 : 1
        return b.confidence - a.confidence
      })
      const best = evaluatedList[0]
      return {
        payload: best.payload,
        matchConfidence: best.confidence,
        completenessReason: best.completenessReason,
      }
    }

    return {
      payload: null,
      temporaryError: sawTempError,
      failureReason: sawTempError ? 'LRCLIB temporary error or timeout' : 'No verified matching lyrics on LRCLIB',
    }
  },
}
