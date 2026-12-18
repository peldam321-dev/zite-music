import type { IncomingMessage, ServerResponse } from 'node:http'

const MAX_SINGLE_AUDIO_BYTES = 13.5 * 1024 * 1024 // keep inline Gemini request under its 20 MB body limit
const MAX_DOWNLOAD_BYTES = 64 * 1024 * 1024 // long podcasts can be 20-40 MB
const MAX_INLINE_BODY_BYTES = 4.2 * 1024 * 1024 // Vercel 4.5 MB request body limit
const CHUNK_SECONDS = 180 // client requests 3-minute chunks for long audio
const AUDIO_FETCH_TIMEOUT_MS = 15_000
const OPENAI_TIMEOUT_MS = 28_000
const GEMINI_TIMEOUT_MS = 38_000
const MEMORY_CACHE_MAX = 80

const CACHE_OK = 'public, s-maxage=86400, stale-while-revalidate=604800'
const CACHE_INSTRUMENTAL = 'public, s-maxage=86400'
const CACHE_NONE = 'no-store'

function formatLrcTimestamp(seconds: number): string {
  const totalCentis = Math.max(0, Math.round(seconds * 100))
  const mins = Math.floor(totalCentis / 6000)
  const secs = (totalCentis % 6000) / 100
  return `[${String(mins).padStart(2, '0')}:${secs.toFixed(2).padStart(5, '0')}]`
}

function extensionForMime(mime: string): string {
  if (mime.includes('wav')) return 'wav'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'm4a'
  if (mime.includes('webm')) return 'webm'
  return 'mp3'
}

const LINE_TS_GLOBAL = /\[(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?\]/g

function shiftLrc(lrc: string, offsetSeconds: number): string {
  if (!lrc || offsetSeconds === 0) return lrc
  return lrc
    .split(/\r?\n/)
    .map((line) => {
      const shifted = line.replace(LINE_TS_GLOBAL, (whole, mins: string, secs: string, frac?: string) => {
        const time = Number(mins) * 60 + Number(secs) + (frac ? Number(frac.padEnd(3, '0')) / 1000 : 0)
        return formatLrcTimestamp(time + offsetSeconds)
      })
      return shifted
    })
    .join('\n')
}

type WhisperSegment = { start?: number; end?: number; text?: string; no_speech_prob?: number }

/**
 * Primary AI Audio Transcriber via OpenAI Whisper (`whisper-1`, `verbose_json` with segment timestamps).
 * Fast (~3-7s) and converts exact audio segment timings directly into standard `[mm:ss.xx]` LRC lines.
 */
async function callOpenAIWhisper(
  apiKey: string,
  audioBuffer: Buffer,
  mimeType: string,
): Promise<{ lrc: string; instrumental: boolean } | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS)
  try {
    const ext = extensionForMime(mimeType)
    const form = new FormData()
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType })
    form.append('file', blob, `track.${ext}`)
    form.append('model', (process.env.OPENAI_LYRICS_MODEL || 'whisper-1').trim())
    form.append('response_format', 'verbose_json')
    form.append('timestamp_granularities[]', 'segment')

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    })

    if (!res.ok) return null
    const data = (await res.json()) as { text?: string; segments?: WhisperSegment[] }
    const segments = Array.isArray(data.segments) ? data.segments : []

    if (segments.length === 0) {
      const plain = (data.text || '').trim()
      if (!plain) return { lrc: '', instrumental: true }
      return { lrc: plain, instrumental: false }
    }

    const lines: string[] = []
    let speechSegments = 0
    for (const seg of segments) {
      const text = (seg.text || '').trim()
      if (!text) continue
      if (typeof seg.no_speech_prob === 'number' && seg.no_speech_prob > 0.85) continue
      speechSegments += 1
      const ts = formatLrcTimestamp(typeof seg.start === 'number' ? seg.start : 0)
      lines.push(`${ts} ${text}`)
    }

    if (speechSegments === 0 || lines.length === 0) {
      return { lrc: '', instrumental: true }
    }

    return { lrc: lines.join('\n'), instrumental: false }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const BLOCKED_HOSTS = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[::1\]|172\.(1[6-9]|2\d|3[01])\.)/i

type Req = IncomingMessage & { body?: unknown; method?: string }
type Res = ServerResponse & {
  status?: (code: number) => Res
  json?: (data: unknown) => void
}

function sendJson(res: Res, status: number, payload: Record<string, unknown>, cacheHeader = CACHE_NONE) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (cacheHeader === CACHE_NONE) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('CDN-Cache-Control', 'no-store')
    res.setHeader('Vercel-CDN-Cache-Control', 'no-store')
  } else {
    // Targeted headers keep the transcript in the Vercel CDN across devices and deployments.
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
    res.setHeader('CDN-Cache-Control', cacheHeader)
    res.setHeader('Vercel-CDN-Cache-Control', cacheHeader)
  }
  res.end(JSON.stringify(payload))
}

type CachedApiResponse = { payload: Record<string, unknown>; cacheHeader: string }
const responseCache = new Map<string, CachedApiResponse>()

function cacheKeyForRequest(req: Req): string {
  return (req.url || '').split('#')[0]
}

function cacheGet(key: string): CachedApiResponse | null {
  const hit = responseCache.get(key)
  if (!hit) return null
  // Refresh LRU order
  responseCache.delete(key)
  responseCache.set(key, hit)
  return hit
}

function cacheSet(key: string, entry: CachedApiResponse): void {
  if (responseCache.has(key)) responseCache.delete(key)
  responseCache.set(key, entry)
  while (responseCache.size > MEMORY_CACHE_MAX) {
    const oldest = responseCache.keys().next().value
    if (oldest === undefined) break
    responseCache.delete(oldest)
  }
}

async function readJsonBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>
  }
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > MAX_INLINE_BODY_BYTES) throw new Error('Payload too large')
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
}

function isSafeAudioUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:') return null
    if (BLOCKED_HOSTS.test(parsed.hostname)) return null
    return parsed
  } catch {
    return null
  }
}

async function callGemini(
  apiKey: string,
  candidateModels: string[],
  parts: Array<Record<string, unknown>>,
  signal: AbortSignal,
): Promise<string | null> {
  const thinkingVariants: Array<Record<string, unknown> | undefined> = [
    { thinkingBudget: 0 },
    { thinkingLevel: 'low' },
    undefined,
  ]
  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    for (const thinkingConfig of thinkingVariants) {
      if (signal.aborted) return null
      const generationConfig: Record<string, unknown> = {
        temperature: 0,
        maxOutputTokens: 8192,
      }
      if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig
      const payload = JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig,
      })
      const attempt = await fetch(endpoint, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      })
      if (attempt.ok) {
        const data = (await attempt.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
        }
        const text = (data.candidates?.[0]?.content?.parts || [])
          .map((part) => part.text || '')
          .join('\n')
          .trim()
        return text
      }
      if (attempt.status === 400 || attempt.status === 422) {
        // Model rejected this thinking configuration — try the next variant for the same model.
        continue
      }
      // 404 / 429 / 503 / other statuses: move on to the next candidate model.
      break
    }
  }
  return null
}

type Mp3Frame = { start: number; end: number; time: number; duration: number }

/**
 * Minimal MPEG Layer III frame indexer. Gives exact frame boundaries and timestamps so a
 * long MP3 (song medley, podcast episode) can be split cleanly into short transcription clips
 * without an external audio transcoder.
 */
function parseMp3Frames(buf: Buffer): Mp3Frame[] | null {
  let pos = 0
  if (buf.length > 10 && buf.toString('ascii', 0, 3) === 'ID3') {
    const size =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f)
    pos = 10 + size
    if ((buf[5] & 0x10) !== 0) pos += 10
  }
  let end = buf.length
  if (end - 128 > pos && buf.toString('ascii', end - 128, end - 125) === 'TAG') end -= 128

  const v1Bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
  const v2Bitrates = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
  const sampleRates: Record<number, number[]> = {
    3: [44100, 48000, 32000],
    2: [22050, 24000, 16000],
    0: [11025, 12000, 8000],
  }

  const frames: Mp3Frame[] = []
  let time = 0
  let guard = 0
  while (pos + 4 <= end && guard < 500000) {
    guard += 1
    if (buf[pos] !== 0xff || (buf[pos + 1] & 0xe0) !== 0xe0) {
      pos += 1
      continue
    }
    const b1 = buf[pos + 1]
    const b2 = buf[pos + 2]
    const versionBits = (b1 >> 3) & 3 // 3=MPEG1, 2=MPEG2, 0=MPEG2.5
    const layerBits = (b1 >> 1) & 3 // 1=Layer III
    if (versionBits === 1 || layerBits !== 1) {
      pos += 1
      continue
    }
    const bitrateIndex = (b2 >> 4) & 15
    const sampleIndex = (b2 >> 2) & 3
    if (bitrateIndex === 0 || bitrateIndex === 15 || sampleIndex === 3) {
      pos += 1
      continue
    }
    const bitrate = (versionBits === 3 ? v1Bitrates : v2Bitrates)[bitrateIndex] * 1000
    const sampleRate = sampleRates[versionBits]?.[sampleIndex]
    if (!bitrate || !sampleRate) {
      pos += 1
      continue
    }
    const padding = (b2 >> 1) & 1
    const samplesPerFrame = versionBits === 3 ? 1152 : 576
    const frameLen = Math.floor(((versionBits === 3 ? 144 : 72) * bitrate) / sampleRate) + padding
    if (frameLen < 24 || pos + frameLen > end) {
      pos += 1
      continue
    }
    if (pos + frameLen + 4 <= end) {
      const next = pos + frameLen
      const nextOk = buf[next] === 0xff && (buf[next + 1] & 0xe0) === 0xe0
      if (!nextOk) {
        pos += 1
        continue
      }
    }
    const duration = samplesPerFrame / sampleRate
    frames.push({ start: pos, end: pos + frameLen, time, duration })
    time += duration
    pos += frameLen
  }

  if (frames.length < 12) return null
  const covered = frames.reduce((sum, frame) => sum + (frame.end - frame.start), 0)
  if (covered < buf.length * 0.4) return null
  return frames
}

function sliceMp3ByTime(
  buf: Buffer,
  frames: Mp3Frame[],
  startSec: number,
  endSec: number,
): { buffer: Buffer; offset: number; duration: number } | null {
  const firstIdx = frames.findIndex((frame) => frame.time + frame.duration > startSec + 0.001)
  if (firstIdx < 0) return null
  let lastIdx = firstIdx - 1
  for (let i = firstIdx; i < frames.length; i += 1) {
    if (frames[i].time >= endSec) break
    lastIdx = i
  }
  if (lastIdx < firstIdx) return null
  const startFrame = frames[firstIdx]
  const endFrame = frames[lastIdx]
  return {
    buffer: buf.subarray(startFrame.start, endFrame.end),
    offset: startFrame.time,
    duration: endFrame.time + endFrame.duration - startFrame.time,
  }
}

function normalizeGeminiTranscript(raw: string, offsetSec: number, clipDurationSec: number): string {
  let text = raw.trim()
  if (!text) return ''
  text = text.replace(/^```[a-zA-Z]*\s*\n?/, '').replace(/\n?```\s*$/, '').trim()
  const textLines = text.split(/\r?\n/)
  const timestamped: Array<{ time: number; body: string }> = []
  const untimed: string[] = []
  const tsRe = /^\s*(?:[-*•]\s*)?\[?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?\]?\s*(?:[-–—:]\s*)?(.*)$/

  for (const rawLine of textLines) {
    const line = rawLine.replace(/\*\*/g, '').replace(/^#+\s*/, '').trim()
    if (!line) continue
    const match = line.match(tsRe)
    if (match) {
      const seconds =
        Number(match[1]) * 60 + Number(match[2]) + (match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0)
      const body = match[4].trim()
      if (!body) continue
      timestamped.push({ time: seconds, body })
    } else {
      if (timestamped.length === 0 && /^(here is|transcription|lyrics|sure|certainly)\b/i.test(line)) continue
      if (timestamped.length > 0) {
        timestamped[timestamped.length - 1].body += ` ${line}`
      } else {
        untimed.push(line)
      }
    }
  }

  if (timestamped.length >= 2) {
    return timestamped
      .sort((a, b) => a.time - b.time)
      .map((entry) => `${formatLrcTimestamp(entry.time + offsetSec)} ${entry.body.trim()}`)
      .join('\n')
  }

  const plainPieces: string[] = []
  const seedText = timestamped.length > 0 ? timestamped.map((entry) => entry.body.trim()).join('\n') : untimed.join('\n')
  for (const line of seedText.split(/\r?\n/)) {
    const sentenceParts = line.split(/(?<=[.!?])\s+/)
    for (const part of sentenceParts) {
      const clean = part.trim()
      if (!clean) continue
      if (timestamped.length === 0 && plainPieces.length === 0 && /^(here is|transcription|lyrics|sure|certainly)\b/i.test(clean)) {
        continue
      }
      plainPieces.push(clean)
    }
  }
  if (plainPieces.length === 0) return ''
  const span = clipDurationSec > 0 ? clipDurationSec : Math.max(4, plainPieces.length * 4)
  const step = span / Math.max(1, plainPieces.length)
  return plainPieces
    .map((piece, index) => `${formatLrcTimestamp(offsetSec + index * step)} ${piece}`)
    .join('\n')
}

async function downloadAudioStream(url: URL): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), AUDIO_FETCH_TIMEOUT_MS)
  try {
    const audioRes = await fetch(url.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        Accept: 'audio/*,*/*;q=0.8',
        'User-Agent': 'ZiteLyrics/1.0 (https://zite-music.vercel.app)',
      },
    })
    if (!audioRes.ok) return null
    const contentType = (audioRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    const mimeType = contentType.startsWith('audio/') ? contentType : 'audio/mpeg'

    const contentLength = Number(audioRes.headers.get('content-length') || '0')
    if (contentLength > MAX_DOWNLOAD_BYTES) return null

    const reader = audioRes.body?.getReader()
    if (!reader) return null
    const parts: Uint8Array[] = []
    let received = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      received += value.byteLength
      if (received > MAX_DOWNLOAD_BYTES) {
        await reader.cancel()
        return null
      }
      parts.push(value)
    }
    const buffer = Buffer.concat(parts)
    if (buffer.byteLength < 1024) return null
    return { buffer, mimeType }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

type TranscribeResult = {
  lyrics: string
  instrumental: boolean
  source: 'openai-audio' | 'gemini-audio' | 'none'
  temporaryError?: boolean
}

async function transcribeClip(
  keys: { openAiKey: string; geminiKey: string },
  audioBuffer: Buffer,
  mimeType: string,
  offsetSec: number,
  clipDurationSec: number,
  verifyInstrumental = false,
): Promise<TranscribeResult> {
  if (audioBuffer.byteLength > MAX_SINGLE_AUDIO_BYTES) {
    return { lyrics: '', instrumental: false, source: 'none', temporaryError: true }
  }

  // Stage A: OpenAI Whisper (fast segment-timestamped transcription) when OPENAI_API_KEY is configured
  if (keys.openAiKey) {
    const whisperResult = await callOpenAIWhisper(keys.openAiKey, audioBuffer, mimeType)
    if (whisperResult) {
      if (whisperResult.instrumental) {
        return { lyrics: '', instrumental: true, source: 'openai-audio' }
      }
      if (whisperResult.lrc.length > 0) {
        return {
          lyrics: shiftLrc(whisperResult.lrc, offsetSec),
          instrumental: false,
          source: 'openai-audio',
        }
      }
    }
  }

  if (!keys.geminiKey) {
    return { lyrics: '', instrumental: false, source: 'none', temporaryError: true }
  }

  const envModel = (process.env.GEMINI_LYRICS_MODEL || '').trim()
  const candidateModels = envModel
    ? [envModel, 'gemini-flash-latest', 'gemini-flash-lite-latest']
    : ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3-flash-preview']

  const audioBase64 = audioBuffer.toString('base64')
  const geminiController = new AbortController()
  const geminiTimer = setTimeout(() => geminiController.abort(), GEMINI_TIMEOUT_MS)

  try {
    // Listen strictly to the ACTUAL audio recording — never pass title/artist so the model cannot
    // substitute lyrics from a different artist or version with the same title.
    const audioPrompt = [
      'You are a precise audio transcription engine. Listen ONLY to the actual voice and singing in THIS audio clip.',
      'Transcribe every spoken or sung phrase from the first word to the very last word, in the original language and script.',
      'Strict rules:',
      '- NEVER guess, summarise, translate, or substitute words from memory or from another recording.',
      '- Transcribe from the very start of the clip, including any intro, greeting, sponsor read, advertisement, or music; never skip ahead.',
      '- Prefix every line with the exact timestamp when that phrase begins, relative to the start of THIS clip, in [mm:ss] format (example: [00:18] First words heard).',
      '- Keep each line to one short natural caption (about 3-12 words) so it highlights cleanly in real time.',
      '- For songs, put one sung phrase per line. For podcasts/speech, put one natural sentence or clause per line.',
      '- Do not skip any part of the clip. Continue timestamps accurately until the end of the clip.',
      '- Output ONLY the [mm:ss] text lines — no commentary, no headings, no markdown, no code fences.',
      verifyInstrumental
        ? '- IMPORTANT: This clip may contain quiet, distant, or heavily processed singing or speech. Listen closely before deciding it is instrumental. Reply [INSTRUMENTAL] only when there is truly no human voice anywhere in the clip.'
        : '- If this entire clip is purely instrumental with no speech or singing at all, reply with exactly: [INSTRUMENTAL]',
    ].join('\n')

    const parts = [
      { inlineData: { mimeType, data: audioBase64 } },
      { text: audioPrompt },
    ]
    let audioText = await callGemini(keys.geminiKey, candidateModels, parts, geminiController.signal)

    // A single model can mistake a vocal section for instrumental. Confirm with another model
    // before dropping a clip; if the check cannot run, ask the client to retry instead.
    if (audioText !== null && audioText.toUpperCase().includes('[INSTRUMENTAL]')) {
      const verifyModels = [...candidateModels.slice(1), candidateModels[0]]
      const verified = await callGemini(keys.geminiKey, verifyModels, parts, geminiController.signal)
      if (verified === null) {
        return { lyrics: '', instrumental: false, source: 'none', temporaryError: true }
      }
      if (!verified.toUpperCase().includes('[INSTRUMENTAL]')) {
        audioText = verified
      }
    }

    if (audioText !== null) {
      if (audioText.toUpperCase().includes('[INSTRUMENTAL]')) {
        return { lyrics: '', instrumental: true, source: 'gemini-audio' }
      }
      const normalized = normalizeGeminiTranscript(audioText, offsetSec, clipDurationSec)
      if (normalized.length > 0) {
        return { lyrics: normalized, instrumental: false, source: 'gemini-audio' }
      }
      return { lyrics: '', instrumental: false, source: 'none', temporaryError: true }
    }

    return { lyrics: '', instrumental: false, source: 'none', temporaryError: true }
  } catch {
    return { lyrics: '', instrumental: false, source: 'none', temporaryError: true }
  } finally {
    clearTimeout(geminiTimer)
  }
}

export default async function handler(req: Req, res: Res) {
  const method = req.method || 'GET'
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return sendJson(res, 405, { error: 'Method not allowed' })
  }

  const openAiKey = (process.env.OPENAI_API_KEY || '').trim()
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!openAiKey && !geminiKey) {
    return sendJson(res, 503, { error: 'AI_LYRICS_NOT_CONFIGURED', temporaryError: true })
  }

  const requestCacheKey = cacheKeyForRequest(req)
  if (method === 'GET') {
    const hit = cacheGet(requestCacheKey)
    if (hit) return sendJson(res, 200, hit.payload, hit.cacheHeader)
  }

  const respond = (status: number, payload: Record<string, unknown>, cacheHeader = CACHE_NONE) => {
    if (method === 'GET' && status === 200 && cacheHeader !== CACHE_NONE && payload.temporaryError !== true) {
      cacheSet(requestCacheKey, { payload, cacheHeader })
    }
    return sendJson(res, status, payload, cacheHeader)
  }

  let audioUrlRaw = ''
  let audioBase64Raw = ''
  let mimeType = 'audio/mpeg'
  let requestedDuration = 0
  let hasChunkRange = false
  let verifyInstrumental = false
  let startSec = 0
  let endSec = CHUNK_SECONDS

  if (method === 'GET') {
    try {
      const query = new URL(req.url || '/', 'http://localhost').searchParams
      audioUrlRaw = (query.get('audioUrl') || '').trim()
      requestedDuration = Number(query.get('durationSeconds') || '0') || 0
      verifyInstrumental = query.get('verify') === '1'
      const startParam = query.get('start')
      const endParam = query.get('end')
      hasChunkRange = startParam !== null || endParam !== null
      startSec = Math.max(0, Number(startParam || '0') || 0)
      const endParsed = Number(endParam || '0') || 0
      endSec = endParsed > startSec ? endParsed : startSec + CHUNK_SECONDS
    } catch {
      return sendJson(res, 400, { error: 'Invalid query' })
    }
  } else {
    let body: Record<string, unknown>
    try {
      body = await readJsonBody(req)
    } catch {
      return sendJson(res, 400, { error: 'Invalid or oversized JSON body' })
    }
    audioUrlRaw = typeof body.audioUrl === 'string' ? body.audioUrl.trim() : ''
    audioBase64Raw = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : ''
    const inlineMimeRaw = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/mpeg'
    mimeType = inlineMimeRaw.startsWith('audio/') ? inlineMimeRaw : 'audio/mpeg'
    requestedDuration = typeof body.durationSeconds === 'number' ? body.durationSeconds : 0
    verifyInstrumental = body.verify === true
    if (typeof body.start === 'number' || typeof body.end === 'number') {
      hasChunkRange = true
      startSec = Math.max(0, Number(body.start) || 0)
      const endParsed = Number(body.end) || 0
      endSec = endParsed > startSec ? endParsed : startSec + CHUNK_SECONDS
    }
  }

  let audioBuffer: Buffer | null = null
  let downloadedMime = mimeType
  let fetchedOk = false

  if (audioBase64Raw.length > 1000) {
    audioBuffer = Buffer.from(audioBase64Raw, 'base64')
    downloadedMime = mimeType
    fetchedOk = true
  } else if (audioUrlRaw) {
    const safeUrl = isSafeAudioUrl(audioUrlRaw)
    if (safeUrl) {
      const downloaded = await downloadAudioStream(safeUrl)
      if (downloaded) {
        audioBuffer = downloaded.buffer
        downloadedMime = downloaded.mimeType
        fetchedOk = true
      }
    }
  }

  if (!audioBuffer || audioBuffer.byteLength < 1024) {
    return respond(200, {
      lyrics: '',
      instrumental: false,
      source: 'none',
      temporaryError: fetchedOk ? false : true,
      error: fetchedOk ? undefined : 'AUDIO_FETCH_FAILED',
    })
  }

  let selectedBuffer = audioBuffer
  let selectedMime = downloadedMime
  let offsetSec = 0
  let clipDurationSec = requestedDuration > 0 ? requestedDuration : 180

  if (hasChunkRange) {
    const frames = parseMp3Frames(audioBuffer)
    if (frames && frames.length > 0) {
      const totalDuration = frames[frames.length - 1].time + frames[frames.length - 1].duration
      const slice = sliceMp3ByTime(audioBuffer, frames, startSec, endSec)
      if (!slice) {
        // Requested range is past the end of the actual recording — this chunk simply has no audio.
        return respond(200, {
          lyrics: '',
          instrumental: false,
          source: 'none',
          emptyChunk: true,
          totalDuration,
        })
      }
      selectedBuffer = slice.buffer
      offsetSec = slice.offset
      clipDurationSec = slice.duration
    } else {
      // Non-MP3 fallback: slice proportionally by duration if a chunk range was requested.
      const totalGuess = requestedDuration > 0 ? requestedDuration : 300
      if (startSec <= 0 && endSec >= totalGuess) {
        // Send the file whole when the request covers the full duration.
      } else {
        const ratioStart = Math.max(0, Math.min(1, startSec / totalGuess))
        const ratioEnd = Math.max(ratioStart, Math.min(1, endSec / totalGuess))
        const byteStart = Math.floor(audioBuffer.byteLength * ratioStart)
        const byteEnd = Math.max(byteStart + 1024, Math.floor(audioBuffer.byteLength * ratioEnd))
        selectedBuffer = audioBuffer.subarray(byteStart, Math.min(audioBuffer.byteLength, byteEnd))
        offsetSec = startSec
        clipDurationSec = Math.max(1, Math.min(endSec, totalGuess) - startSec)
      }
    }
  }

  const result = await transcribeClip(
    { openAiKey, geminiKey },
    selectedBuffer,
    selectedMime,
    offsetSec,
    clipDurationSec,
    verifyInstrumental,
  )

  if (result.temporaryError) {
    return respond(result.source === 'none' ? 504 : 200, {
      error: 'AI transcription temporarily unavailable',
      temporaryError: true,
      source: result.source,
    })
  }

  if (result.instrumental && result.lyrics.length === 0) {
    return respond(
      200,
      { lyrics: '', instrumental: true, source: result.source },
      CACHE_INSTRUMENTAL,
    )
  }

  if (result.lyrics.length > 0) {
    return respond(
      200,
      { lyrics: result.lyrics, instrumental: false, source: result.source },
      CACHE_OK,
    )
  }

  return respond(200, { lyrics: '', instrumental: false, source: 'none' }, CACHE_NONE)
}
