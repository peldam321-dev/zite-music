import type { IncomingMessage, ServerResponse } from 'node:http'

type Req = IncomingMessage & { method?: string }
type Res = ServerResponse

type AudiusTrackRaw = {
  id?: string
  title?: string
  genre?: string
  mood?: string
  duration?: number
  play_count?: number
  release_date?: string
  created_at?: string
  is_streamable?: boolean
  artwork?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string }
  user?: { name?: string; location?: string; handle?: string }
}

type ReleaseBucket = 'africa' | 'gospel' | 'global'

export type LiveReleaseItem = {
  id: number
  audiusId: string
  title: string
  artist: string
  album: string
  duration: string
  durationSeconds: number
  cover: string
  audio: string
  genre: string
  mood: string
  category: 'Gospel' | 'Secular'
  bucket: ReleaseBucket
  country: string
  plays: number
  releasedAt: string
}

const AUDIUS_HOSTS = ['https://api.audius.co', 'https://discoveryprovider.audius.co'] as const

function sendJson(res: Res, status: number, payload: Record<string, unknown>, cacheHeader?: string) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (cacheHeader) res.setHeader('Cache-Control', cacheHeader)
  res.end(JSON.stringify(payload))
}

function hashAudiusId(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0
  }
  return 700_000 + (Math.abs(hash) % 140_000)
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`
}

async function fetchAudiusList(path: string): Promise<AudiusTrackRaw[]> {
  for (const host of AUDIUS_HOSTS) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6500)
    try {
      const res = await fetch(`${host}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) continue
      const json = (await res.json()) as { data?: AudiusTrackRaw[] }
      if (Array.isArray(json.data)) return json.data
    } catch {
      // Try next discovery host
    } finally {
      clearTimeout(timer)
    }
  }
  return []
}

function toReleaseItem(raw: AudiusTrackRaw, defaultBucket: ReleaseBucket): LiveReleaseItem | null {
  if (!raw.id || !raw.title || raw.is_streamable === false) return null
  const dur = Number(raw.duration || 0)
  if (!Number.isFinite(dur) || dur < 60 || dur > 900) return null

  const cover = raw.artwork?.['1000x1000'] || raw.artwork?.['480x480']
  if (!cover) return null

  const artist = (raw.user?.name || raw.user?.handle || 'Independent Artist').trim()
  const genre = (raw.genre || 'Music').trim()
  const mood = (raw.mood || genre).trim()
  const location = (raw.user?.location || '').trim()
  const meta = `${raw.title} ${genre} ${mood} ${location} ${artist}`.toLowerCase()

  const isGospel = defaultBucket === 'gospel' || /\b(gospel|worship|praise|jesus|hallelujah|christian|church|devotional)\b/i.test(meta)
  const isAfrica =
    defaultBucket === 'africa' ||
    /\b(nigeria|lagos|abuja|ghana|accra|south africa|kenya|afrobeats|afropop|amapiano|highlife|naija|africa)\b/i.test(meta)

  const bucket: ReleaseBucket = isGospel ? 'gospel' : isAfrica ? 'africa' : 'global'
  const releasedAt = raw.release_date || raw.created_at || new Date().toISOString()

  return {
    id: hashAudiusId(raw.id),
    audiusId: raw.id,
    title: raw.title.trim(),
    artist,
    album: `New Release · ${genre}`,
    duration: formatDuration(dur),
    durationSeconds: Math.round(dur),
    cover,
    audio: `https://api.audius.co/v1/tracks/${encodeURIComponent(raw.id)}/stream?app_name=Zite`,
    genre,
    mood,
    category: isGospel ? 'Gospel' : 'Secular',
    bucket,
    country: isAfrica ? (location || 'Nigeria') : (location || 'Global'),
    plays: Number(raw.play_count || 0),
    releasedAt,
  }
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return sendJson(res, 405, { error: 'Method not allowed' })
  }

  try {
    // Pull live, real-time releases in parallel from Audius across global, underground, African, and gospel streams
    const [weeklyTrending, underground, africaRecent, gospelRecent] = await Promise.all([
      fetchAudiusList('/v1/tracks/trending?time=week&limit=24&app_name=Zite'),
      fetchAudiusList('/v1/tracks/trending/underground?limit=16&app_name=Zite'),
      fetchAudiusList('/v1/tracks/search?query=Afrobeats+Nigeria&sort_method=recent&limit=18&app_name=Zite'),
      fetchAudiusList('/v1/tracks/search?query=Gospel+Worship&sort_method=recent&limit=18&app_name=Zite'),
    ])

    const seen = new Set<string>()
    const items: LiveReleaseItem[] = []

    const ingest = (list: AudiusTrackRaw[], bucket: ReleaseBucket) => {
      for (const raw of list) {
        if (!raw.id || seen.has(raw.id)) continue
        const mapped = toReleaseItem(raw, bucket)
        if (!mapped) continue
        seen.add(raw.id)
        items.push(mapped)
      }
    }

    ingest(africaRecent, 'africa')
    ingest(gospelRecent, 'gospel')
    ingest(weeklyTrending, 'global')
    ingest(underground, 'global')

    // Sort newest first, with a light popularity tie-breaker
    items.sort((a, b) => {
      const timeA = Date.parse(a.releasedAt) || 0
      const timeB = Date.parse(b.releasedAt) || 0
      if (Math.abs(timeB - timeA) > 86_400_000) return timeB - timeA
      return b.plays - a.plays
    })

    return sendJson(
      res,
      200,
      {
        updatedAt: new Date().toISOString(),
        source: 'audius-live',
        count: items.length,
        releases: items.slice(0, 48),
      },
      'public, s-maxage=900, stale-while-revalidate=3600',
    )
  } catch {
    return sendJson(res, 200, {
      updatedAt: new Date().toISOString(),
      source: 'fallback',
      count: 0,
      releases: [],
    })
  }
}
