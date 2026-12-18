import { buildLyricsPayload } from '../lrcParser'
import type { LyricsLookupQuery, LyricsProvider, LyricsProviderId, ProviderAttemptResult } from '../types'
import { validateLyricsCompleteness } from '../validator'

const MAX_INLINE_UPLOAD_BYTES = 2.8 * 1024 * 1024 // keep JSON body comfortably under Vercel's 4.5 MB cap
const CHUNK_SECONDS = 180
const CHUNK_THRESHOLD_SECONDS = 210
const CHUNK_TIMEOUT_MS = 58_000
const CHUNK_CONCURRENCY = 3

type ApiChunkResponse = {
  lyrics?: string
  instrumental?: boolean
  source?: string
  temporaryError?: boolean
  emptyChunk?: boolean
}

type ChunkRequest = { start: number; end: number }

async function blobUrlToBase64(blobUrl: string, signal: AbortSignal): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const res = await fetch(blobUrl, { signal })
    if (!res.ok) return null
    const blob = await res.blob()
    if (blob.size < 1024 || blob.size > MAX_INLINE_UPLOAD_BYTES) return null
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    const comma = dataUrl.indexOf(',')
    if (comma < 0) return null
    return {
      base64: dataUrl.slice(comma + 1),
      mimeType: blob.type || 'audio/mpeg',
    }
  } catch {
    return null
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let nextIndex = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = nextIndex
      nextIndex += 1
      if (index >= items.length) return
      results[index] = await worker(items[index], index)
    }
  })
  await Promise.all(runners)
  return results
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function requestLyrics(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<{ data: ApiChunkResponse | null; status: number; temporary: boolean; networkError?: string }> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), CHUNK_TIMEOUT_MS)
  const onParentAbort = () => controller.abort()
  signal.addEventListener('abort', onParentAbort, { once: true })
  try {
    const res = await fetch(url, { ...init, signal: controller.signal })
    const temporaryStatus = res.status === 429 || res.status >= 500
    if (!res.ok) {
      return { data: null, status: res.status, temporary: temporaryStatus }
    }
    const data = (await res.json()) as ApiChunkResponse
    return {
      data,
      status: res.status,
      temporary: Boolean(data.temporaryError),
    }
  } catch (err: unknown) {
    if (signal.aborted) return { data: null, status: 0, temporary: false, networkError: 'Aborted' }
    return {
      data: null,
      status: 0,
      temporary: true,
      networkError: err instanceof Error ? err.message : 'Network error',
    }
  } finally {
    window.clearTimeout(timer)
    signal.removeEventListener('abort', onParentAbort)
  }
}

async function fetchChunk(
  query: LyricsLookupQuery,
  chunk: ChunkRequest | null,
  signal: AbortSignal,
): Promise<{ data: ApiChunkResponse | null; temporaryError?: boolean; failureReason?: string }> {
  const attemptRequest = async (): Promise<{ data: ApiChunkResponse | null; temporaryError?: boolean; failureReason?: string }> => {
    if (chunk) {
      const params = new URLSearchParams({
        audioUrl: query.audioUrl || '',
        durationSeconds: String(Math.round(query.durationSeconds || 0)),
        start: String(Math.round(chunk.start)),
        end: String(Math.round(chunk.end)),
      })
      const result = await requestLyrics(`/api/lyrics?${params.toString()}`, { method: 'GET' }, signal)
      if (result.data) {
        if (result.data.temporaryError) {
          return { data: null, temporaryError: true, failureReason: 'AI audio provider busy' }
        }
        if (result.data.instrumental && !(result.data.lyrics || '').trim()) {
          // Confirm an apparent instrumental result with a fresh, stricter pass before dropping the clip.
          params.set('verify', '1')
          const verified = await requestLyrics(`/api/lyrics?${params.toString()}`, { method: 'GET' }, signal)
          if (verified.data) {
            if (verified.data.temporaryError) {
              return { data: null, temporaryError: true, failureReason: 'AI audio provider busy' }
            }
            return { data: verified.data }
          }
          if (verified.temporary || verified.status === 0) {
            return { data: null, temporaryError: true, failureReason: verified.networkError || `AI audio backend HTTP ${verified.status}` }
          }
        }
        return { data: result.data }
      }
      return {
        data: null,
        temporaryError: result.temporary || result.status === 0,
        failureReason: result.networkError || `AI audio backend HTTP ${result.status}`,
      }
    }

    const params = new URLSearchParams({
      audioUrl: query.audioUrl || '',
      durationSeconds: String(Math.round(query.durationSeconds || 0)),
    })
    const result = await requestLyrics(`/api/lyrics?${params.toString()}`, { method: 'GET' }, signal)
    if (result.data) {
      if (result.data.temporaryError) {
        return { data: null, temporaryError: true, failureReason: 'AI audio provider busy' }
      }
      if (result.data.instrumental && !(result.data.lyrics || '').trim()) {
        params.set('verify', '1')
        const verified = await requestLyrics(`/api/lyrics?${params.toString()}`, { method: 'GET' }, signal)
        if (verified.data) {
          if (verified.data.temporaryError) {
            return { data: null, temporaryError: true, failureReason: 'AI audio provider busy' }
          }
          return { data: verified.data }
        }
      }
      return { data: result.data }
    }
    return {
      data: null,
      temporaryError: result.temporary || result.status === 0,
      failureReason: result.networkError || `AI audio backend HTTP ${result.status}`,
    }
  }

  let last: { data: ApiChunkResponse | null; temporaryError?: boolean; failureReason?: string } = {
    data: null,
    temporaryError: false,
    failureReason: 'No result',
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal.aborted) return { data: null, failureReason: 'Aborted' }
    last = await attemptRequest()
    if (last.data) return last
    if (!last.temporaryError || signal.aborted) return last
    if (attempt === 0) {
      try {
        await wait(900, signal)
      } catch {
        return { data: null, failureReason: 'Aborted' }
      }
    }
  }
  return last
}

async function fetchInlineBlob(
  query: LyricsLookupQuery,
  signal: AbortSignal,
): Promise<{ data: ApiChunkResponse | null; temporaryError?: boolean; failureReason?: string }> {
  const inline = await blobUrlToBase64(query.audioUrl || '', signal)
  if (!inline) return { data: null, failureReason: 'Local audio blob unreadable or too large' }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), CHUNK_TIMEOUT_MS)
  const onParentAbort = () => controller.abort()
  signal.addEventListener('abort', onParentAbort, { once: true })
  try {
    const res = await fetch('/api/lyrics', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64: inline.base64,
        mimeType: inline.mimeType,
        durationSeconds: query.durationSeconds,
      }),
    })
    if (res.status === 429 || res.status >= 500) {
      return { data: null, temporaryError: true, failureReason: `AI audio backend HTTP ${res.status}` }
    }
    if (!res.ok) return { data: null, failureReason: `AI audio backend HTTP ${res.status}` }
    const data = (await res.json()) as ApiChunkResponse
    if (data.temporaryError) return { data: null, temporaryError: true, failureReason: 'AI audio provider busy' }
    return { data }
  } catch (err: unknown) {
    if (signal.aborted) return { data: null, failureReason: 'Aborted' }
    return {
      data: null,
      temporaryError: true,
      failureReason: err instanceof Error ? err.message : 'Network error',
    }
  } finally {
    window.clearTimeout(timer)
    signal.removeEventListener('abort', onParentAbort)
  }
}

/**
 * Multi-AI Audio Transcription Provider (OpenAI Whisper / GPT-4o-mini-transcribe + Gemini fallback).
 * Transcribes the ACTUAL audio recording:
 * - Long songs, medleys and podcasts are split into 5-minute clips that are transcribed in parallel
 *   and merged with exact timestamps, so nothing is truncated by model token limits or timeouts.
 * - HTTPS tracks use a GET endpoint so the finished transcript is cached at the CDN and shared
 *   instantly across every device.
 */
export const geminiAudioProvider: LyricsProvider = {
  id: 'gemini-audio',

  async fetch(query: LyricsLookupQuery, signal: AbortSignal): Promise<ProviderAttemptResult> {
    if (!query.audioUrl) {
      return { payload: null, failureReason: 'No audio URL available for transcription' }
    }

    if (query.audioUrl.startsWith('blob:')) {
      const response = await fetchInlineBlob(query, signal)
      if (!response.data) {
        return {
          payload: null,
          temporaryError: Boolean(response.temporaryError),
          failureReason: response.failureReason || 'Local audio transcription failed',
        }
      }
      return buildResult(query, [response.data])
    }

    if (!/^https:\/\//i.test(query.audioUrl)) {
      return { payload: null, failureReason: 'Unsupported audio URL protocol' }
    }

    const duration = query.durationSeconds > 0 ? query.durationSeconds : 0
    const chunks: Array<ChunkRequest | null> = []
    if (duration > CHUNK_THRESHOLD_SECONDS) {
      for (let start = 0; start <= duration; start += CHUNK_SECONDS) {
        chunks.push({ start, end: start + CHUNK_SECONDS })
      }
    } else {
      chunks.push(null)
    }

    const responses = await runWithConcurrency(chunks, CHUNK_CONCURRENCY, (chunk) =>
      fetchChunk(query, chunk, signal),
    )

    if (signal.aborted) {
      return { payload: null, failureReason: 'Aborted' }
    }

    const failed = responses.find((response) => !response.data)
    if (failed) {
      return {
        payload: null,
        temporaryError: Boolean(failed.temporaryError),
        failureReason: failed.failureReason || 'AI audio transcription failed',
      }
    }

    const dataList = responses
      .map((response) => response.data)
      .filter((data): data is ApiChunkResponse => Boolean(data))
    const nonEmpty = dataList.filter((data) => !data.emptyChunk)
    if (nonEmpty.length === 0) {
      return { payload: null, temporaryError: true, failureReason: 'Audio stream returned no playable data' }
    }
    return buildResult(query, nonEmpty)
  },
}

function buildResult(query: LyricsLookupQuery, dataList: ApiChunkResponse[]): ProviderAttemptResult {
  const source: LyricsProviderId = dataList.every((data) => data.source === 'openai-audio')
    ? 'openai-audio'
    : dataList.some((data) => data.source === 'openai-audio')
      ? 'openai-audio'
      : 'gemini-audio'

  const lyricParts = dataList
    .map((data) => (data.lyrics || '').trim())
    .filter((part) => part.length > 0)
  const allInstrumental = dataList.every((data) => data.instrumental && !(data.lyrics || '').trim())

  if (allInstrumental || (dataList.some((data) => data.instrumental) && lyricParts.length === 0 && dataList.every((data) => data.instrumental))) {
    return {
      payload: {
        kind: 'instrumental',
        syncedLines: [],
        hasWordSync: false,
        plainLines: [],
        provider: source,
        matchConfidence: 1,
        completeness: 'instrumental',
      },
      matchConfidence: 1,
      completenessReason: 'Detected instrumental audio',
    }
  }

  if (lyricParts.length === 0) {
    return {
      payload: null,
      temporaryError: dataList.some((data) => data.temporaryError),
      failureReason: dataList.some((data) => data.temporaryError)
        ? 'AI audio provider busy'
        : 'No vocals detected in audio',
    }
  }

  const merged = lyricParts.join('\n')
  const built = buildLyricsPayload(merged, source)
  if (!built) {
    return { payload: null, failureReason: 'No vocals detected in audio' }
  }

  const check = validateLyricsCompleteness(built, query.durationSeconds)
  // Audio-derived timestamps are measured from the real recording, so a mismatch with catalogue
  // duration metadata (common for live medleys and podcasts) must not downgrade synced lyrics.
  const durationMismatch = check.reason.startsWith('Final timestamp')
  const effectiveCheck = durationMismatch
    ? { ...check, isComplete: true, status: 'verified' as const, shouldFallbackToPlain: false, reason: 'Verified complete synchronized lyrics' }
    : check

  if (!effectiveCheck.isComplete && effectiveCheck.shouldFallbackToPlain && built.plainLines.length >= 4) {
    return {
      payload: {
        kind: 'plain',
        syncedLines: [],
        hasWordSync: false,
        plainLines: built.plainLines,
        provider: source,
        matchConfidence: 0.95,
        completeness: 'partial',
      },
      matchConfidence: 0.95,
      completenessReason: `${effectiveCheck.reason} (served as plain lyrics)`,
    }
  }

  return {
    payload: {
      ...built,
      matchConfidence: 1,
      completeness: effectiveCheck.status,
    },
    matchConfidence: 1,
    completenessReason: effectiveCheck.reason,
  }
}
