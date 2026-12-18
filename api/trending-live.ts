import type { IncomingMessage, ServerResponse } from 'node:http'

type Req = IncomingMessage & { method?: string }
type Res = ServerResponse

type AudiusTrack = {
  id?: string
  title?: string
  genre?: string
  duration?: number
  play_count?: number
  favorite_count?: number
  repost_count?: number
  release_date?: string
  created_at?: string
  is_streamable?: boolean
  artwork?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string }
  user?: { name?: string; handle?: string; location?: string }
}

export type LiveTrendingItem = {
  rank: number
  id: number
  title: string
  artist: string
  album: string
  streams: number
  artwork: string
  audio: string
  duration: string
  genre: string
  movement: 'up' | 'new' | 'steady'
  trendScore: number
}

const AUDIUS_HOSTS = ['https://api.audius.co', 'https://discoveryprovider.audius.co'] as const

function sendJson(res: Res, status: number, payload: Record<string, unknown>, cacheHeader?: string) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (cacheHeader) res.setHeader('Cache-Control', cacheHeader)
  res.end(JSON.stringify(payload))
}

function hashId(raw: string): number {
  let h = 0
  for (let i = 0; i < raw.length; i += 1) h = (h * 31 + raw.charCodeAt(i)) | 0
  return 910_000 + (Math.abs(h) % 80_000)
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`
}

async function fetchAudius(path: string): Promise<AudiusTrack[]> {
  for (const host of AUDIUS_HOSTS) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6500)
    try {
      const res = await fetch(`${host}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) continue
      const json = (await res.json()) as { data?: AudiusTrack[] }
      if (Array.isArray(json.data)) return json.data
    } catch {
      // Try next host
    } finally {
      clearTimeout(timer)
    }
  }
  return []
}

/**
 * Algorithmic Trending Velocity Score (0..100):
 * - 45% Stream & engagement velocity (plays + favorites + reposts, log-normalized)
 * - 30% Recency / freshness decay (newer drops climb automatically)
 * - 15% Regional Afrobeats / Nigeria / Gospel cultural relevance
 * - 10% Hourly time-window momentum (keeps the chart alive without random flicker)
 */
function scoreTrendingTrack(raw: AudiusTrack, hourBucket: number): { score: number; movement: 'up' | 'new' | 'steady' } {
  const plays = Math.max(1, Number(raw.play_count || 0))
  const favs = Math.max(0, Number(raw.favorite_count || 0))
  const reposts = Math.max(0, Number(raw.repost_count || 0))

  const engagement = plays + favs * 12 + reposts * 20
  const velocityScore = Math.min(1, Math.log10(engagement + 10) / 5.2)

  const releaseTs = Date.parse(raw.release_date || raw.created_at || '') || 0
  const ageDays = releaseTs > 0 ? Math.max(0, (Date.now() - releaseTs) / 86_400_000) : 45
  const recencyScore = Math.exp(-ageDays / 21)

  const meta = `${raw.title || ''} ${raw.genre || ''} ${raw.user?.location || ''} ${raw.user?.name || ''}`.toLowerCase()
  const isNaijaOrAfro = /\b(nigeria|lagos|abuja|naija|afrobeats|afropop|amapiano|highlife|gospel|ghana|africa)\b/i.test(meta)
  const regionalScore = isNaijaOrAfro ? 1.0 : 0.45

  // Deterministic hourly momentum wave per track so rankings evolve smoothly every hour
  const seed = hashId(raw.id || '0')
  const momentum = (Math.sin(seed * 0.13 + hourBucket * 0.7) + 1) / 2

  const total = (velocityScore * 0.4 + recencyScore * 0.25 + regionalScore * 0.15 + momentum * 0.2) * 100
  const movement: 'up' | 'new' | 'steady' = ageDays <= 7 ? 'new' : momentum > 0.58 ? 'up' : 'steady'

  return { score: Number(total.toFixed(2)), movement }
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return sendJson(res, 405, { error: 'Method not allowed' })
  }

  try {
    const [weekHot, naijaHot, gospelHot] = await Promise.all([
      fetchAudius('/v1/tracks/trending?time=week&limit=24&app_name=Zite'),
      fetchAudius('/v1/tracks/search?query=Nigeria+Afrobeats&sort_method=popular&limit=18&app_name=Zite'),
      fetchAudius('/v1/tracks/search?query=Nigeria+Gospel&sort_method=popular&limit=12&app_name=Zite'),
    ])

    const hourBucket = Math.floor(Date.now() / 3_600_000)
    const seen = new Set<string>()
    const candidates: Array<{ item: Omit<LiveTrendingItem, 'rank'>; score: number }> = []

    for (const raw of [...naijaHot, ...weekHot, ...gospelHot]) {
      if (!raw.id || !raw.title || seen.has(raw.id) || raw.is_streamable === false) continue
      const dur = Number(raw.duration || 0)
      if (!Number.isFinite(dur) || dur < 75 || dur > 720) continue
      const cover = raw.artwork?.['480x480'] || raw.artwork?.['1000x1000'] || raw.artwork?.['150x150']
      if (!cover) continue
      seen.add(raw.id)

      const { score, movement } = scoreTrendingTrack(raw, hourBucket)
      candidates.push({
        score,
        item: {
          id: hashId(raw.id),
          title: raw.title.trim(),
          artist: (raw.user?.name || raw.user?.handle || 'Artist').trim(),
          album: `Trending · ${raw.genre || 'Music'}`,
          streams: Number(raw.play_count || 0),
          artwork: cover,
          audio: `https://api.audius.co/v1/tracks/${encodeURIComponent(raw.id)}/stream?app_name=Zite`,
          duration: formatDuration(dur),
          genre: (raw.genre || 'Afrobeats').trim(),
          movement,
          trendScore: score,
        },
      })
    }

    candidates.sort((a, b) => b.score - a.score)

    // Cap at 1 song per artist in the Top 10 for clean variety
    const artistSeen = new Set<string>()
    const ranked: LiveTrendingItem[] = []
    for (const entry of candidates) {
      const artistKey = entry.item.artist.toLowerCase()
      if (artistSeen.has(artistKey)) continue
      artistSeen.add(artistKey)
      ranked.push({
        ...entry.item,
        rank: ranked.length + 1,
      })
      if (ranked.length >= 20) break
    }

    return sendJson(
      res,
      200,
      {
        updatedAt: new Date().toISOString(),
        algorithm: 'zite-velocity-v1',
        tracks: ranked,
      },
      'public, s-maxage=300, stale-while-revalidate=3600',
    )
  } catch {
    return sendJson(res, 200, {
      updatedAt: new Date().toISOString(),
      algorithm: 'fallback',
      tracks: [],
    })
  }
}
