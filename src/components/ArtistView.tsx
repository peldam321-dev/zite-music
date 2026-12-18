import { useEffect, useMemo, useState, type SyntheticEvent } from 'react'
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CirclePlus,
  Heart,
  Pause,
  Play,
  Shuffle,
} from 'lucide-react'
import { getArtistPhoto } from '../data/artistPhotos'
import { loadLibraryExtras, saveLibraryExtras } from '../data/libraryStore'
import type { Track } from '../data/tracks'

type Props = {
  userId: string
  artistName: string
  allTracks: Track[]
  current: Track | null
  isPlaying: boolean
  liked: number[]
  onBack: () => void
  onPlayTrack: (track: Track) => void
  onPlayCollection: (tracks: Track[]) => void
  onToggleLike: (track: Track) => void
  onAddToQueue: (track: Track) => void
  onOpenArtist: (artistName: string) => void
  onToast: (message: string) => void
  creatorProfile?: { name: string; avatar: string }
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

function fmtDur(sec: number): string {
  const s = Math.max(1, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

function matchesArtist(track: Track, targetNorm: string): boolean {
  const aNorm = normalizeName(track.artist)
  const tNorm = normalizeName(track.title)
  if (!targetNorm) return false
  return (
    aNorm === targetNorm ||
    aNorm.includes(targetNorm) ||
    targetNorm.includes(aNorm) && aNorm.length >= 4 ||
    tNorm.includes(`ft ${targetNorm}`) ||
    tNorm.includes(`feat ${targetNorm}`)
  )
}

function hashId(str: string): number {
  let h = 710000
  for (let i = 0; i < str.length; i += 1) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0
  }
  return 710000 + Math.abs(h % 200000)
}

type AudiusUser = {
  id?: string
  name?: string
  handle?: string
  track_count?: number
  profile_picture?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string }
  cover_photo?: { '640x'?: string; '2000x'?: string }
}

type AudiusTrack = {
  id?: string
  title?: string
  duration?: number
  play_count?: number
  release_date?: string
  is_streamable?: boolean
  genre?: string
  user?: { name?: string; handle?: string }
  artwork?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string }
}

// Audius search results often carry upload-site noise in the title. Strip only that noise.
function cleanTitle(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\((?:TrendyBeatz|CeeNaija|9jaflaver|Naijaloaded)[^)]*\)/gi, ' ')
    .replace(/[-.](?:TrendyBeatz|CeeNaija|9jaflaver|Naijaloaded)[^\s]*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function liveTrackScore(raw: AudiusTrack, targetNorm: string): number {
  const userNorm = normalizeName(String(raw.user?.name || ''))
  const titleNorm = normalizeName(cleanTitle(String(raw.title || '')))
  let score = Number(raw.play_count || 0)
  if (userNorm === targetNorm) score += 1_000_000_000
  if (titleNorm.startsWith(targetNorm)) score += 100_000
  if (/remix|re mix|cover|flip|bootleg|mashup|sped up|slowed|type beat|instrumental/i.test(titleNorm)) score -= 500_000
  return score
}

// Live extra songs are kept per artist for this session so a profile reopens instantly.
const liveExtrasCache = new Map<string, Track[]>()
const artistVisualCache = new Map<string, { image: string; banner: string }>()

export default function ArtistView({
  userId,
  artistName,
  allTracks,
  current,
  isPlaying,
  liked,
  onBack,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onAddToQueue,
  onOpenArtist,
  onToast,
  creatorProfile,
  coverFallback,
}: Props) {
  const [liveTracks, setLiveTracks] = useState<Track[]>([])
  const [loadingLive, setLoadingLive] = useState(false)
  const [artistImage, setArtistImage] = useState('')
  const [artistBanner, setArtistBanner] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [following, setFollowing] = useState<boolean>(() =>
    loadLibraryExtras(userId).followedArtists.includes(artistName),
  )

  useEffect(() => {
    setFollowing(loadLibraryExtras(userId).followedArtists.includes(artistName))
    setShowAll(false)
    setLiveTracks([])
  }, [userId, artistName])

  const targetNorm = useMemo(() => normalizeName(artistName), [artistName])

  // Local catalog tracks for this artist
  const localTracks = useMemo(() => {
    return allTracks
      .filter((t) => t.genre !== 'Podcast' && matchesArtist(t, targetNorm))
      .sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0))
  }, [allTracks, targetNorm])

  // Discover real, full-length songs by this artist on Audius until the profile has a full
  // top-songs set. First search tracks, then fall back to the matching artist account.
  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const seed = localTracks[0]
    if (!artistName.trim()) return
    const creatorMatch = Boolean(creatorProfile?.avatar) && normalizeName(creatorProfile?.name || '') === targetNorm
    const cachedExtras = liveExtrasCache.get(targetNorm)
    const cachedVisual = artistVisualCache.get(targetNorm)
    if (creatorMatch) {
      setArtistImage(creatorProfile?.avatar || '')
      setArtistBanner(creatorProfile?.avatar || '')
    } else if (cachedVisual) {
      setArtistImage(cachedVisual.image)
      setArtistBanner(cachedVisual.banner)
    } else {
      setArtistImage('')
      setArtistBanner('')
    }
    if (cachedExtras) {
      setLiveTracks(cachedExtras)
      if (creatorMatch || cachedVisual) {
        setLoadingLive(false)
        return
      }
    }

    async function getJson<T>(url: string): Promise<T | null> {
      try {
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) return null
        return (await res.json()) as T
      } catch {
        return null
      }
    }

    async function fetchMore() {
      setLoadingLive(true)
      try {
        const extras: Track[] = cachedExtras ? [...cachedExtras] : []
        const seenTitles = new Set(localTracks.map((t) => normalizeName(t.title)))
        const seenIds = new Set(localTracks.map((t) => t.id))
        for (const t of extras) {
          seenTitles.add(normalizeName(t.title))
          seenIds.add(t.id)
        }
        const words = targetNorm.split(' ').filter((w) => w.length > 1)

        const addRaw = (raw: AudiusTrack, requireMatch: boolean) => {
          if (!raw.id || raw.is_streamable === false) return
          const dur = Number(raw.duration || 0)
          if (!Number.isFinite(dur) || dur < 90 || dur > 1800) return
          const cover = raw.artwork?.['1000x1000'] || raw.artwork?.['480x480'] || ''
          if (!cover.startsWith('https://')) return
          const title = cleanTitle(String(raw.title || ''))
          if (!title) return
          if (/\b(type beat|free beat|instrumental beat|freebeat)\b/i.test(title)) return
          const combined = normalizeName(`${raw.title || ''} ${raw.user?.name || ''} ${raw.user?.handle || ''}`)
          const matched = words.length > 0 ? words.every((w) => combined.includes(w)) : combined.includes(targetNorm)
          if (requireMatch && !matched) return
          const titleNorm = normalizeName(title)
          const id = hashId(raw.id)
          if (seenTitles.has(titleNorm) || seenIds.has(id)) return
          seenTitles.add(titleNorm)
          seenIds.add(id)
          const yr = raw.release_date ? Number(String(raw.release_date).slice(0, 4)) : 2024
          extras.push({
            id,
            title,
            artist: artistName,
            album: 'Top Songs',
            duration: fmtDur(dur),
            mood: seed?.mood || raw.genre || 'Afrobeats',
            category: seed?.category || 'Secular',
            genre: seed?.genre || raw.genre || 'Afrobeats',
            subgenre: seed?.subgenre || seed?.mood || 'Afrobeats',
            country: seed?.country || 'Nigeria',
            region: seed?.region || 'nigeria',
            year: Number.isFinite(yr) && yr >= 1995 && yr <= 2026 ? yr : 2024,
            plays: Number(raw.play_count || 1200),
            cover,
            audio: `https://api.audius.co/v1/tracks/${raw.id}/stream?app_name=Zite`,
          })
        }

        if (!cachedExtras) {
          const search = await getJson<{ data?: AudiusTrack[] }>(
            `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(artistName)}&limit=30&app_name=Zite`,
          )
          const rows = Array.isArray(search?.data) ? [...search.data] : []
          rows.sort((a, b) => liveTrackScore(b, targetNorm) - liveTrackScore(a, targetNorm))
          for (const raw of rows) {
            if (extras.length >= 8 || localTracks.length + extras.length >= 10) break
            addRaw(raw, true)
          }
        }

        // Resolve the artist's real profile picture and banner from their Audius account.
        let accounts: AudiusUser[] = []
        if (!creatorMatch) {
          const users = await getJson<{ data?: AudiusUser[] }>(
            `https://api.audius.co/v1/users/search?query=${encodeURIComponent(artistName)}&limit=6&app_name=Zite`,
          )
          accounts = Array.isArray(users?.data) ? users.data : []
          if (!cachedVisual) {
            const best = accounts.find((u) => normalizeName(String(u.name || '')) === targetNorm)
              || accounts.find((u) => {
                const un = normalizeName(String(u.name || ''))
                return un.length >= 3 && (un.includes(targetNorm) || (targetNorm.includes(un) && un.length >= 4))
              })
            const image = best?.profile_picture?.['1000x1000'] || best?.profile_picture?.['480x480'] || ''
            const banner = best?.cover_photo?.['2000x'] || best?.cover_photo?.['640x'] || ''
            if (image || banner) artistVisualCache.set(targetNorm, { image, banner })
            if (!cancelled) {
              setArtistImage(image)
              setArtistBanner(banner)
            }
          }
        }

        // Some artists publish under one account. Top up from that exact account.
        if (!cachedExtras && localTracks.length + extras.length < 6) {
          const matchedAccounts = accounts
            .filter((u) => {
              if (!u.id || (u.track_count ?? 0) <= 0) return false
              const un = normalizeName(String(u.name || ''))
              return un === targetNorm || un.includes(targetNorm) || (targetNorm.includes(un) && un.length >= 4)
            })
            .slice(0, 3)
          for (const account of matchedAccounts) {
            if (!account.id || localTracks.length + extras.length >= 10) break
            const list = await getJson<{ data?: AudiusTrack[] }>(
              `https://api.audius.co/v1/users/${account.id}/tracks?limit=25&app_name=Zite`,
            )
            const accountRows = Array.isArray(list?.data) ? [...list.data] : []
            accountRows.sort((a, b) => liveTrackScore(b, targetNorm) - liveTrackScore(a, targetNorm))
            for (const raw of accountRows) {
              if (localTracks.length + extras.length >= 10) break
              addRaw(raw, false)
            }
          }
        }

        if (!cancelled) {
          if (!cachedExtras) {
            if (extras.length > 0) liveExtrasCache.set(targetNorm, extras)
            setLiveTracks(extras)
          }
        }
      } catch {
        // graceful fallback to local catalog tracks
      } finally {
        if (!cancelled) setLoadingLive(false)
      }
    }

    void fetchMore()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [artistName, targetNorm, localTracks, creatorProfile?.avatar, creatorProfile?.name])

  const artistTracks = useMemo(() => [...localTracks, ...liveTracks], [localTracks, liveTracks])
  const visibleTracks = showAll ? artistTracks : artistTracks.slice(0, 6)
  const leadTrack = artistTracks[0]
  const resolvedPortrait = artistImage || getArtistPhoto(artistName, leadTrack?.cover)
  const resolvedBanner = artistBanner || resolvedPortrait
  const totalStreams = useMemo(() => {
    const sum = artistTracks.reduce((acc, t) => acc + (t.plays ?? 2400), 0)
    return Math.max(sum, artistTracks.length * 14200)
  }, [artistTracks])

  // Related artists ("Fans also like") in the same category/genre/region
  const relatedArtists = useMemo(() => {
    const map = new Map<string, { name: string; cover: string; score: number }>()
    const seedCat = leadTrack?.category
    const seedGenre = (leadTrack?.genre || '').toLowerCase()
    const seedCountry = (leadTrack?.country || '').toLowerCase()

    for (const t of allTracks) {
      if (t.genre === 'Podcast') continue
      const name = t.artist.trim()
      if (!name || normalizeName(name) === targetNorm) continue
      let score = 0
      if (seedCat && t.category === seedCat) score += 40
      if (seedGenre && (t.genre || '').toLowerCase() === seedGenre) score += 25
      if (seedCountry && (t.country || '').toLowerCase() === seedCountry) score += 18
      score += Math.min(10, Math.log10((t.plays ?? 100) + 10) * 2)

      const existing = map.get(name)
      if (!existing || score > existing.score) {
        map.set(name, { name, cover: getArtistPhoto(name, t.cover), score })
      }
    }
    return [...map.values()].sort((a, b) => b.score - a.score).slice(0, 6)
  }, [allTracks, leadTrack, targetNorm])

  const toggleFollow = () => {
    const extras = loadLibraryExtras(userId)
    const exists = extras.followedArtists.includes(artistName)
    const followedArtists = exists
      ? extras.followedArtists.filter((a) => a !== artistName)
      : [artistName, ...extras.followedArtists]
    saveLibraryExtras(userId, { ...extras, followedArtists })
    setFollowing(!exists)
    onToast(exists ? `Unfollowed ${artistName}` : `Following ${artistName}`)
  }

  const handleShuffle = () => {
    if (artistTracks.length === 0) return
    const copy = [...artistTracks]
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    onPlayCollection(copy)
  }

  return (
    <section className="art-page" aria-label={`${artistName} Artist Profile`}>
      <header className="art-hero">
        {resolvedBanner && (
          <img className="art-hero-bg" src={resolvedBanner} onError={coverFallback} alt="" aria-hidden="true" />
        )}
        <div className="art-hero-scrim" aria-hidden="true" />

        <button type="button" className="art-back-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={18} />
        </button>

        <div className="art-hero-body">
          <div className="art-avatar">
            {resolvedPortrait ? (
              <img src={resolvedPortrait} onError={coverFallback} alt={artistName} />
            ) : (
              <span>{artistName.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="art-hero-copy">
            <span className="art-verified">
              <BadgeCheck size={15} /> Verified Artist
            </span>
            <h1>{artistName}</h1>
            <p>
              {totalStreams.toLocaleString()} monthly listeners
              {leadTrack?.country ? ` · ${leadTrack.country}` : ''}
              {leadTrack?.genre ? ` · ${leadTrack.genre}` : ''}
            </p>
            <div className="art-actions">
              <button
                type="button"
                className="zv-play-btn"
                disabled={artistTracks.length === 0}
                onClick={() => onPlayCollection(artistTracks)}
              >
                <Play size={16} fill="currentColor" /> Play
              </button>
              <button
                type="button"
                className="zv-ghost-btn"
                disabled={artistTracks.length === 0}
                onClick={handleShuffle}
              >
                <Shuffle size={14} /> Shuffle
              </button>
              <button
                type="button"
                className={`art-follow-btn ${following ? 'on' : ''}`}
                onClick={toggleFollow}
              >
                {following ? <><Check size={14} /> Following</> : 'Follow'}
              </button>
            </div>
          </div>
        </div>
      </header>

      <section className="art-block">
        <div className="art-block-head">
          <h2>Popular</h2>
          {loadingLive && <small>Loading more…</small>}
        </div>

        {visibleTracks.length > 0 ? (
          <div className="zv-list" role="list">
            {visibleTracks.map((t, idx) => {
              const active = current?.id === t.id && isPlaying
              const isLiked = liked.includes(t.id)
              return (
                <div key={t.id} role="listitem" className={`zv-track ${current?.id === t.id ? 'is-current' : ''}`}>
                  <button type="button" className="zv-track-main" onClick={() => onPlayTrack(t)}>
                    <span className="zv-track-idx">
                      {active ? <Pause size={14} fill="currentColor" /> : idx + 1}
                    </span>
                    <img className="zv-track-cover" src={t.cover} onError={coverFallback} alt="" loading="lazy" />
                    <span className="zv-track-info">
                      <strong>{t.title}</strong>
                      <small>{t.album} · {(t.plays ?? 1200).toLocaleString()} plays</small>
                    </span>
                  </button>
                  <span className="zv-track-dur">{t.duration}</span>
                  <div className="zv-track-actions">
                    <button
                      type="button"
                      className={`zv-icon-btn ${isLiked ? 'liked' : ''}`}
                      onClick={() => onToggleLike(t)}
                      aria-label={isLiked ? `Unlike ${t.title}` : `Like ${t.title}`}
                    >
                      <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="zv-icon-btn"
                      onClick={() => onAddToQueue(t)}
                      aria-label={`Add ${t.title} to queue`}
                    >
                      <CirclePlus size={15} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="art-empty">No playable songs found for {artistName} yet.</p>
        )}

        {artistTracks.length > 6 && (
          <button
            type="button"
            className="art-more-btn"
            onClick={() => setShowAll((open) => !open)}
          >
            {showAll ? 'Show less' : `See more (${artistTracks.length - 6} more)`}
          </button>
        )}
      </section>

      {relatedArtists.length > 0 && (
        <section className="art-block">
          <div className="art-block-head">
            <h2>Fans also like</h2>
          </div>
          <div className="art-related-grid">
            {relatedArtists.map((rel) => (
              <button
                key={rel.name}
                type="button"
                className="art-related-card"
                onClick={() => onOpenArtist(rel.name)}
              >
                <span className="art-related-img">
                  <img src={rel.cover} onError={coverFallback} alt={rel.name} loading="lazy" />
                </span>
                <strong>{rel.name}</strong>
                <small>Artist</small>
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  )
}
