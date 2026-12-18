import type { LyricLine, LyricWord, LyricsPayload, LyricsProviderId } from './types'

const LINE_TS_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g
const WORD_TS_RE = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>/g

function toSeconds(minStr: string, secStr: string, fracStr?: string): number {
  const minutes = Number(minStr)
  const seconds = Number(secStr)
  const fraction = fracStr ? Number(fracStr.padEnd(3, '0')) / 1000 : 0
  return minutes * 60 + seconds + fraction
}

/**
 * Parse Enhanced LRC word-level tokens (`<00:12.30>Hello <00:12.80>world`).
 * Returns undefined when the line has no inline word timestamps.
 */
function parseWordTokens(rawBody: string, lineStart: number): { text: string; words?: LyricWord[] } {
  const matches = [...rawBody.matchAll(WORD_TS_RE)]
  if (matches.length === 0) {
    return { text: rawBody.trim() }
  }

  const words: LyricWord[] = []
  let leading = rawBody.slice(0, matches[0].index ?? 0).trim()
  if (leading) {
    words.push({ time: lineStart, text: leading })
  }

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i]
    const wordStart = toSeconds(match[1], match[2], match[3])
    const startIdx = (match.index ?? 0) + match[0].length
    const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? rawBody.length) : rawBody.length
    const chunk = rawBody.slice(startIdx, endIdx).trim()
    if (chunk && Number.isFinite(wordStart)) {
      words.push({ time: wordStart, text: chunk })
    }
  }

  for (let i = 0; i < words.length - 1; i += 1) {
    words[i].endTime = words[i + 1].time
  }

  leading = words.map((w) => w.text).join(' ').trim()
  return { text: leading, words: words.length > 0 ? words : undefined }
}

/**
 * Parse standard LRC (`[mm:ss.xx] line`), multi-timestamp LRC (`[00:10][01:02] chorus`),
 * and Enhanced LRC with word-level `<mm:ss.xx>` timestamps.
 */
export function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = []

  for (const rawLine of raw.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(LINE_TS_RE)]
    if (matches.length === 0) continue

    const body = rawLine.replace(LINE_TS_RE, '').trim()
    if (!body) continue

    for (const match of matches) {
      const time = toSeconds(match[1], match[2], match[3])
      if (!Number.isFinite(time)) continue
      const { text, words } = parseWordTokens(body, time)
      if (!text) continue
      lines.push(words ? { time, text, words } : { time, text })
    }
  }

  return lines.sort((a, b) => a.time - b.time)
}

export function parsePlainLines(raw: string): string[] {
  return raw
    .replace(LINE_TS_RE, '')
    .replace(WORD_TS_RE, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .reduce<string[]>((acc, line) => {
      if (line === '' && (acc.length === 0 || acc[acc.length - 1] === '')) return acc
      acc.push(line)
      return acc
    }, [])
}

export function buildLyricsPayload(raw: string, provider: LyricsProviderId): LyricsPayload | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const synced = parseLrc(trimmed)
  if (synced.length >= 2) {
    const hasWordSync = synced.some((line) => Boolean(line.words && line.words.length > 0))
    return {
      kind: 'synced',
      syncedLines: synced,
      hasWordSync,
      plainLines: synced.map((line) => line.text),
      provider,
    }
  }

  const plain = parsePlainLines(trimmed)
  if (plain.length > 0) {
    return {
      kind: 'plain',
      syncedLines: [],
      hasWordSync: false,
      plainLines: plain,
      provider,
    }
  }

  return null
}
