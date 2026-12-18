import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react'
import { Heart, ListPlus, Pause, Play, RefreshCw } from 'lucide-react'
import type { Track } from '../data/tracks'

type ReleaseBucket = 'all' | 'africa' | 'gospel' | 'global'

type LiveRelease = {
  id: number
  title: string
  artist: string
  album: string
  duration: string
  cover: string
  audio: string
  genre: string
  mood: string
  category: 'Gospel' | 'Secular'
  bucket: 'africa' | 'gospel' | 'global'
  country: string
  plays: number
  releasedAt: string
}

type Props = {
  current: Track | null
  isPlaying: boolean
  liked: number[]
  customTracks: Track[]
  fallbackTracks: Track[]
  onPlayTrack: (track: Track) => void
  onPlayCollection: (tracks: Track[]) => void
  onToggleLike: (track: Track) => void
  onAddToQueue: (track: Track) => void
  onOpenArtist?: (artistName: string) => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

function formatReleaseAge(isoDate: string): string {
  const ts = Date.parse(isoDate)
  if (!Number.isFinite(ts)) return 'New'
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000)
  if (diffDays <= 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function toTrack(item: LiveRelease): Track {
  return {
    id: item.id,
    title: item.title,
    artist: item.artist,
    album: item.album,
    duration: item.duration,
    cover: item.cover,
    audio: item.audio,
    mood: item.mood,
    category: item.category,
    genre: item.genre,
    country: item.country,
    region: item.bucket === 'africa' ? 'africa' : 'global',
    plays: item.plays,
    year: new Date(item.releasedAt).getFullYear() || new Date().getFullYear(),
  }
}

export default function NewReleasesView({
  current,
  isPlaying,
  liked,
  customTracks,
  fallbackTracks,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onAddToQueue,
  onOpenArtist,
  coverFallback,
}: Props) {
  const [bucket, setBucket] = useState<ReleaseBucket>('all')
  const [liveItems, setLiveItems] = useState<LiveRelease[]>([])
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<string>('')
  const [refreshing, setRefreshing] = useState(false)

  const fetchReleases = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/new-releases', { signal })
      if (!res.ok) return
      const data = (await res.json()) as { releases?: LiveRelease[]; updatedAt?: string }
      if (signal?.aborted) return
      if (Array.isArray(data.releases) && data.releases.length > 0) {
        setLiveItems(data.releases)
        setUpdatedAt(data.updatedAt || new Date().toISOString())
      }
    } catch {
      // Falls back cleanly to newest catalog tracks
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void fetchReleases(controller.signal)
    return () => controller.abort()
  }, [fetchReleases])

  const handleManualRefresh = () => {
    setRefreshing(true)
    void fetchReleases()
  }

  // Combine user-created releases + live Audius drops + newest catalog fallback
  const mergedReleases = useMemo<LiveRelease[]>(() => {
    const fromCustom: LiveRelease[] = customTracks.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      duration: t.duration,
      cover: t.cover,
      audio: t.audio,
      genre: t.genre || 'New Release',
      mood: t.mood,
      category: t.category,
      bucket: t.category === 'Gospel' ? 'gospel' : t.region === 'africa' ? 'africa' : 'global',
      country: t.country || 'Nigeria',
      plays: t.plays ?? 1,
      releasedAt: new Date().toISOString(),
    }))

    if (liveItems.length > 0) {
      return [...fromCustom, ...liveItems]
    }

    const fromFallback: LiveRelease[] = fallbackTracks.slice(0, 24).map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album,
      duration: t.duration,
      cover: t.cover,
      audio: t.audio,
      genre: t.genre || 'Music',
      mood: t.mood,
      category: t.category,
      bucket: t.category === 'Gospel' ? 'gospel' : t.region === 'africa' ? 'africa' : 'global',
      country: t.country || 'Global',
      plays: t.plays ?? 0,
      releasedAt: new Date().toISOString(),
    }))
    return [...fromCustom, ...fromFallback]
  }, [customTracks, fallbackTracks, liveItems])

  const filtered = useMemo(
    () => (bucket === 'all' ? mergedReleases : mergedReleases.filter((item) => item.bucket === bucket)),
    [bucket, mergedReleases],
  )

  const lead = filtered[0] ?? mergedReleases[0] ?? null
  const gridDrops = filtered.slice(1, 9)
  const listDrops = filtered.slice(0, 20)

  return (
    <section className="nr-page" aria-label="New Releases">
      {/* Live Spotlight Hero */}
      {lead && (
        <header className="nr-hero">
          <img className="nr-hero-bg" src={lead.cover} onError={coverFallback} alt="" aria-hidden="true" />
          <div className="nr-hero-scrim" aria-hidden="true" />
          <div className="nr-hero-content">
            <img className="nr-hero-cover" src={lead.cover} onError={coverFallback} alt={lead.title} />
            <div className="nr-hero-copy">
              <span className="nr-eyebrow">
                <span className="live-dot" /> LIVE NEW RELEASES · {formatReleaseAge(lead.releasedAt).toUpperCase()}
              </span>
              <h1>{lead.title}</h1>
              <p>{onOpenArtist ? <button type="button" className="artist-link" onClick={() => onOpenArtist(lead.artist)}>{lead.artist}</button> : lead.artist} · {lead.genre} · {lead.duration}</p>
              <div className="nr-hero-actions">
                <button
                  type="button"
                  className="zv-play-btn"
                  onClick={() => onPlayTrack(toTrack(lead))}
                >
                  {current?.id === lead.id && isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  {current?.id === lead.id && isPlaying ? 'Pause' : 'Play Drop'}
                </button>
                <button
                  type="button"
                  className="zv-ghost-btn"
                  onClick={() => onPlayCollection(filtered.slice(0, 15).map(toTrack))}
                >
                  Play All New Drops
                </button>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Filter Bar + Live Sync Indicator */}
      <div className="nr-toolbar">
        <div className="nr-tabs" role="tablist" aria-label="Filter new releases">
          {(
            [
              { id: 'all', label: 'All Drops' },
              { id: 'africa', label: 'Afrobeats & Africa' },
              { id: 'gospel', label: 'Gospel & Worship' },
              { id: 'global', label: 'Global' },
            ] as const
          ).map((tab) => (
            <button
              type="button"
              key={tab.id}
              role="tab"
              aria-selected={bucket === tab.id}
              className={`zv-pill ${bucket === tab.id ? 'active' : ''}`}
              onClick={() => setBucket(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="nr-refresh"
          onClick={handleManualRefresh}
          disabled={refreshing}
        >
          <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
          {refreshing
            ? 'Checking for drops…'
            : updatedAt
              ? `Live · synced ${new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : loading
                ? 'Syncing live drops…'
                : 'Refresh feed'}
        </button>
      </div>

      {/* Fresh Drops Grid */}
      {gridDrops.length > 0 && (
        <section className="nr-block">
          <h2>Just Dropped</h2>
          <div className="nr-grid">
            {gridDrops.map((item) => {
              const active = current?.id === item.id && isPlaying
              return (
                <button
                  type="button"
                  key={`nr-card-${item.id}`}
                  className={`nr-card ${active ? 'is-current' : ''}`}
                  onClick={() => onPlayTrack(toTrack(item))}
                >
                  <span className="nr-card-art">
                    <img src={item.cover} onError={coverFallback} alt={item.title} loading="lazy" decoding="async" />
                    <span className="nr-age">{formatReleaseAge(item.releasedAt)}</span>
                    <span className="nr-card-play" aria-hidden="true">
                      {active ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                    </span>
                  </span>
                  <strong>{item.title}</strong>
                  <small className="artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onOpenArtist?.(item.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onOpenArtist?.(item.artist) } }}>{item.artist}</small>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Full Live Release Feed */}
      <section className="nr-block">
        <h2>Latest Releases ({listDrops.length})</h2>
        <div className="zv-list" role="list">
          {listDrops.map((item, idx) => {
            const track = toTrack(item)
            const isCurrent = current?.id === item.id
            const isLiked = liked.includes(item.id)
            return (
              <div key={`nr-row-${item.id}`} role="listitem" className={`zv-track ${isCurrent ? 'is-current' : ''}`}>
                <button type="button" className="zv-track-main" onClick={() => onPlayTrack(track)}>
                  <span className="zv-track-idx">
                    {isCurrent && isPlaying ? <Pause size={14} fill="currentColor" /> : String(idx + 1).padStart(2, '0')}
                  </span>
                  <img className="zv-track-cover" src={item.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                  <span className="zv-track-info">
                    <strong>{item.title}</strong>
                    <small><span className="artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onOpenArtist?.(item.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onOpenArtist?.(item.artist) } }}>{item.artist}</span> · {item.genre} · {formatReleaseAge(item.releasedAt)}</small>
                  </span>
                </button>
                <span className="zv-track-dur">{item.duration}</span>
                <div className="zv-track-actions">
                  <button
                    type="button"
                    className={`zv-icon-btn ${isLiked ? 'liked' : ''}`}
                    onClick={() => onToggleLike(track)}
                    aria-label={isLiked ? `Unlike ${item.title}` : `Like ${item.title}`}
                  >
                    <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    className="zv-icon-btn"
                    onClick={() => onAddToQueue(track)}
                    aria-label={`Add ${item.title} to queue`}
                  >
                    <ListPlus size={16} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </section>
  )
}
