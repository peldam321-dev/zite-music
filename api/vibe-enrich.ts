import type { IncomingMessage, ServerResponse } from 'node:http'

type Req = IncomingMessage & { body?: unknown; method?: string }
type Res = ServerResponse

const MB_USER_AGENT = 'ZiteMusic/1.0 (https://zite-music.vercel.app)'
let lastMbRequestAt = 0

function sendJson(res: Res, status: number, payload: Record<string, unknown>, cacheHeader?: string) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (cacheHeader) res.setHeader('Cache-Control', cacheHeader)
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > 64 * 1024) throw new Error('Body too large')
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
}

type MbRecording = {
  id?: string
  title?: string
  length?: number
  isrcs?: string[]
  'artist-credit'?: Array<{ name?: string; artist?: { country?: string } }>
}

async function queryMusicBrainz(title: string, artist: string) {
  // Enforce MusicBrainz 1 request / second policy
  const wait = Math.max(0, 1050 - (Date.now() - lastMbRequestAt))
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastMbRequestAt = Date.now()

  const q = `recording:"${title.replace(/"/g, '')}" AND artist:"${artist.replace(/"/g, '')}"`
  const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(q)}&fmt=json&limit=3`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': MB_USER_AGENT,
        Accept: 'application/json',
      },
    })
    if (!res.ok) return null
    const data = (await res.json()) as { recordings?: MbRecording[] }
    const best = data.recordings?.[0]
    if (!best?.id) return null

    return {
      musicbrainzId: best.id,
      isrc: best.isrcs?.[0] || 'unknown',
      country: best['artist-credit']?.[0]?.artist?.country || 'unknown',
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const THEME_PATTERNS: Array<{ theme: string; re: RegExp }> = [
  { theme: 'worship', re: /\b(hallelujah|jesus|lord|almighty|yahweh|holy|praise|worship|grace|mercy|omemma|ebenezer)\b/i },
  { theme: 'gratitude', re: /\b(thank|grateful|blessed|blessing|appreciate|goodness|faithful)\b/i },
  { theme: 'love', re: /\b(love|baby|heart|darling|kiss|forever|romance|hold me|mine)\b/i },
  { theme: 'heartbreak', re: /\b(broken|tears|goodbye|left me|pain|cry|lonely|heartbreak|miss you)\b/i },
  { theme: 'motivation', re: /\b(rise|win|hustle|grind|strong|never give up|focus|dream|greatness|champion)\b/i },
  { theme: 'hope', re: /\b(hope|tomorrow|light|shine|better day|believe|overcome|faith)\b/i },
  { theme: 'celebration', re: /\b(dance|party|celebrate|joy|tonight|hands up|victory|toast|turn up)\b/i },
  { theme: 'reflection', re: /\b(remember|yesterday|quiet|alone|mind|time|journey|life|truth)\b/i },
]

/**
 * Classifies high-level themes from permitted lyrics text without storing raw lyrics.
 */
function classifyPermittedLyricsThemes(lyricsText: string): string[] {
  if (!lyricsText.trim()) return []
  return THEME_PATTERNS.filter((entry) => entry.re.test(lyricsText))
    .map((entry) => entry.theme)
    .slice(0, 3)
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, { error: 'Method not allowed' })
  }

  let body: Record<string, unknown>
  try {
    body = await readJsonBody(req)
  } catch {
    return sendJson(res, 400, { error: 'Invalid JSON body' })
  }

  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const artist = typeof body.artist === 'string' ? body.artist.trim() : ''
  const permittedLyrics = typeof body.permittedLyrics === 'string' ? body.permittedLyrics.slice(0, 4000) : ''

  if (!title || !artist) {
    return sendJson(res, 400, { error: 'title and artist are required' })
  }

  const mb = await queryMusicBrainz(title, artist)
  const lyricThemes = permittedLyrics ? classifyPermittedLyricsThemes(permittedLyrics) : []

  return sendJson(
    res,
    200,
    {
      musicbrainzId: mb?.musicbrainzId ?? 'unknown',
      isrc: mb?.isrc ?? 'unknown',
      country: mb?.country ?? 'unknown',
      lyricThemes: lyricThemes.length > 0 ? lyricThemes : 'unknown',
    },
    'public, s-maxage=86400, stale-while-revalidate=604800',
  )
}
