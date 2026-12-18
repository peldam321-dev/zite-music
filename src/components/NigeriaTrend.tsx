import { useEffect, useMemo, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { compactPlays } from '../data/trending'
import { nigeriaTrending, type TrendingSong } from '../data/nigeriaTrending'
import { ROTATION_PERIODS, rotateRanked, useRotationBucket } from '../data/rotation'
import type { Track } from '../data/tracks'

type LiveTrendingRow = {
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
  movement?: 'up' | 'new' | 'steady'
}

type Props = {
  /** `list` is the Top 10 chart page, `strip` is the horizontal shelf used on Home. */
  layout?: 'list' | 'strip'
  limit?: number
  currentTrackId?: number | null
  isPlaying?: boolean
  onPlayTrack: (track: Track) => void
  onOpenArtist?: (artistName: string) => void
}

const fallbackRows: LiveTrendingRow[] = nigeriaTrending.map((song: TrendingSong) => ({
  rank: song.rank,
  id: 900_000 + song.rank,
  title: song.title,
  artist: song.artist,
  album: song.album,
  streams: song.streams,
  artwork: song.artwork,
  audio: song.preview,
  duration: '0:30',
  genre: 'Afrobeats',
  movement: 'steady',
}))

let cachedLiveRows: LiveTrendingRow[] | null = null
let cachedAt = 0
let cachedBucket = -1

const toTrack = (song: LiveTrendingRow): Track => ({
  id: song.id,
  title: song.title,
  artist: song.artist,
  album: song.album,
  duration: song.duration,
  mood: 'Trending Now',
  category: /gospel|worship/i.test(song.genre) ? 'Gospel' : 'Secular',
  genre: song.genre || 'Afrobeats',
  country: 'Nigeria',
  region: 'africa',
  plays: song.streams,
  trending: song.rank,
  cover: song.artwork,
  audio: song.audio,
})

export default function NigeriaTrend({ layout = 'list', limit = 10, currentTrackId = null, isPlaying = false, onPlayTrack, onOpenArtist }: Props) {
  const bucket = useRotationBucket(ROTATION_PERIODS.trending)
  const [rows, setRows] = useState<LiveTrendingRow[]>(() => cachedLiveRows ?? fallbackRows)

  useEffect(() => {
    // Reuse the live feed within the same hour; refetch when a new hourly chart starts.
    if (cachedLiveRows && cachedBucket === bucket && Date.now() - cachedAt < 15 * 60 * 1000) return
    const controller = new AbortController()
    void fetch('/api/trending-live', { signal: controller.signal, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tracks?: LiveTrendingRow[] } | null) => {
        if (controller.signal.aborted) return
        if (data && Array.isArray(data.tracks) && data.tracks.length >= 5) {
          cachedLiveRows = data.tracks
          cachedAt = Date.now()
          cachedBucket = bucket
          setRows(data.tracks)
        }
      })
      .catch(() => {
        // Keeps fallback rows seamlessly
      })
    return () => controller.abort()
  }, [bucket])

  // Re-rank the 20 live candidates for this hour so the Top 10 keeps moving.
  const songs = useMemo(
    () => rotateRanked(rows, limit, 'trending-now', bucket).map((row, index) => ({ ...row, rank: index + 1 })),
    [rows, limit, bucket],
  )
  const isSongPlaying = (song: LiveTrendingRow) => currentTrackId === song.id && isPlaying

  const playIcon = (song: LiveTrendingRow) =>
    isSongPlaying(song) ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />

  return (
    <div className={`ng-trend ng-trend-${layout}`}>
      {layout === 'strip' ? (
        <div className="ng-strip">
          {songs.map((song) => {
            const active = isSongPlaying(song)
            return (
              <div className="ng-card" key={`strip-${song.id}`}>
                <button className="ng-card-art" onClick={() => onPlayTrack(toTrack(song))} aria-label={active ? `Pause ${song.title}` : `Play ${song.title}`}>
                  <img src={song.artwork} alt={`${song.title} cover`} loading="lazy" decoding="async" />
                  <span className="ng-card-rank">{song.rank}</span>
                  <span className="ng-card-play">{playIcon(song)}</span>
                </button>
                <strong className="ng-card-title">{song.title}</strong>
                {onOpenArtist ? (
                  <button type="button" className="ng-card-artist artist-link" onClick={() => onOpenArtist(song.artist)}>{song.artist}</button>
                ) : (
                  <small className="ng-card-artist">{song.artist}</small>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <>
          <div className="charts-podium">
            {songs.slice(0, 3).map((song) => {
              const active = isSongPlaying(song)
              return (
                <button
                  type="button"
                  key={`pod-${song.id}`}
                  className={`podium-card rank-${song.rank} ${active ? 'is-playing' : ''}`}
                  onClick={() => onPlayTrack(toTrack(song))}
                >
                  <span className="podium-art">
                    <img src={song.artwork} alt={`${song.title} cover`} loading="lazy" decoding="async" />
                    <span className="podium-rank">#{song.rank}</span>
                    <span className="podium-play" aria-hidden="true">{playIcon(song)}</span>
                  </span>
                  <span className="podium-copy">
                    <strong className="podium-title">{song.title}</strong>
                    <small className="podium-artist artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onOpenArtist?.(song.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onOpenArtist?.(song.artist) } }}>{song.artist}</small>
                  </span>
                </button>
              )
            })}
          </div>

          <ol className="ng-list ng-list-pro">
            {songs.map((song) => {
              const active = isSongPlaying(song)
              return (
                <li className={`ng-row ng-row-pro ${song.rank <= 3 ? 'is-top3' : ''} ${active ? 'is-playing' : ''}`} key={`row-${song.id}`}>
                  <span className={`ng-rank ${song.rank === 1 ? 'rank-one' : ''}`}>{String(song.rank).padStart(2, '0')}</span>
                  <img className="ng-art" src={song.artwork} alt="" loading="lazy" decoding="async" />
                  <span className="ng-copy">
                    <strong>{song.title}</strong>
                    <small>
                      {onOpenArtist ? (
                        <button type="button" className="artist-link" onClick={() => onOpenArtist(song.artist)}>{song.artist}</button>
                      ) : (
                        song.artist
                      )}
                      {song.movement === 'new' ? ' · NEW' : song.movement === 'up' ? ' · ↑ Rising' : ''}
                    </small>
                  </span>
                  <span className="ng-plays"><strong>{compactPlays(song.streams)}</strong></span>
                  <button
                    type="button"
                    className={`ng-play ${active ? 'is-playing' : ''}`}
                    onClick={() => onPlayTrack(toTrack(song))}
                    aria-label={active ? `Pause ${song.title}` : `Play ${song.title}`}
                  >
                    {playIcon(song)}
                  </button>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </div>
  )
}
