import { useMemo, useState, type SyntheticEvent } from 'react'
import {
  BadgeCheck,
  Heart,
  ListPlus,
  Maximize2,
  Music,
  Plus,
  Share2,
  X,
} from 'lucide-react'
import { getArtistPhoto } from '../data/artistPhotos'
import type { Track } from '../data/tracks'
import type { LyricsSyncState } from '../lyrics/useLyricsSync'
import type { UserSettings } from '../settings'

type Props = {
  track: Track
  allTracks: Track[]
  queue: Track[]
  playlists: string[]
  isLiked: boolean
  isFollowingArtist: boolean
  lyricsSync: LyricsSyncState
  settings: UserSettings
  onClose: () => void
  onExpandNowPlaying: () => void
  onOpenLyrics: () => void
  onSeek: (time: number) => void
  onToggleLike: () => void
  onShare: () => void
  onOpenArtist: (artistName: string) => void
  onToggleFollowArtist: (artistName: string) => void
  onPlayTrack: (track: Track) => void
  onRemoveFromQueue: (trackId: number) => void
  onClearQueue: () => void
  onAddToPlaylist: (playlistName: string) => void
  onCreatePlaylist: () => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

const INSTRUMENTAL_RE = /\b(instrumental|karaoke|type\s*beat|beats?\s*only)\b/i

export default function DesktopNowPlayingRail({
  track,
  allTracks,
  queue,
  playlists,
  isLiked,
  isFollowingArtist,
  lyricsSync,
  settings,
  onClose,
  onExpandNowPlaying,
  onOpenLyrics,
  onSeek,
  onToggleLike,
  onShare,
  onOpenArtist,
  onToggleFollowArtist,
  onPlayTrack,
  onRemoveFromQueue,
  onClearQueue,
  onAddToPlaylist,
  onCreatePlaylist,
  coverFallback,
}: Props) {
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false)
  const [showFullQueue, setShowFullQueue] = useState(false)

  const payload = lyricsSync.payload
  const isInstrumental = payload?.kind === 'instrumental' || INSTRUMENTAL_RE.test(track.title)
  const hasSynced = payload?.kind === 'synced' && payload.syncedLines.length > 0
  const hasPlain = payload?.kind === 'plain' && payload.plainLines.length > 0
  const hasLyrics = hasSynced || hasPlain

  const previewLines = useMemo(() => {
    if (hasSynced && payload) {
      const lines = payload.syncedLines
      const activeIdx = Math.max(0, lyricsSync.activeLineIndex)
      const start = Math.max(0, activeIdx - 1)
      return lines.slice(start, start + 4).map((line, i) => ({
        text: line.text,
        time: line.time,
        active: start + i === activeIdx,
      }))
    }
    if (hasPlain && payload) {
      return payload.plainLines.slice(0, 4).map((text, i) => ({
        text,
        time: null as number | null,
        active: i === 0,
      }))
    }
    return []
  }, [hasPlain, hasSynced, lyricsSync.activeLineIndex, payload])

  const artistPhoto = useMemo(
    () => getArtistPhoto(track.artist, track.cover),
    [track.artist, track.cover],
  )

  const artistTracks = useMemo(() => {
    const target = track.artist.toLowerCase()
    return allTracks.filter((t) => t.artist.toLowerCase() === target)
  }, [allTracks, track.artist])

  const listenerStat = useMemo(() => {
    const sum = artistTracks.reduce((acc, t) => acc + (t.plays ?? 1800), 0)
    if (sum >= 1_000_000) return `${(sum / 1_000_000).toFixed(1)}M plays on Zite`
    if (sum >= 1_000) return `${Math.round(sum).toLocaleString()} plays on Zite`
    return `${Math.max(artistTracks.length, 1)} ${artistTracks.length === 1 ? 'release' : 'releases'} on Zite`
  }, [artistTracks])

  const artistBio = useMemo(() => {
    const genre = track.genre || track.mood || 'music'
    const region = track.country ? ` from ${track.country}` : ''
    return `${track.artist}${region} brings ${genre.toLowerCase()} to listeners on Zite — stream full releases, live sessions, and curated mixes in studio HD.`
  }, [track.artist, track.country, track.genre, track.mood])

  const upcoming = useMemo(
    () => queue.filter((t) => t.id !== track.id),
    [queue, track.id],
  )

  return (
    <div className="dnpr-root">
      {/* Top sticky header (Screenshot 3) */}
      <header className="dnpr-head">
        <button type="button" className="dnpr-head-title" onClick={() => onOpenArtist(track.artist)}>
          {track.artist}
        </button>
        <div className="dnpr-head-actions">
          <button
            type="button"
            className="icon-button subtle"
            onClick={() => setShowPlaylistMenu((v) => !v)}
            aria-label="Add to playlist"
            title="Add to playlist"
          >
            <ListPlus size={16} />
          </button>
          <button
            type="button"
            className="icon-button subtle"
            onClick={onExpandNowPlaying}
            aria-label="Expand now playing"
            title="Full screen"
          >
            <Maximize2 size={15} />
          </button>
          <button
            type="button"
            className="icon-button subtle"
            onClick={onClose}
            aria-label="Close panel"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {showPlaylistMenu && (
          <>
            <button className="menu-scrim" onClick={() => setShowPlaylistMenu(false)} aria-label="Close playlist menu" />
            <div className="playlist-menu">
              <span>ADD TO PLAYLIST</span>
              {playlists.length ? (
                playlists.map((playlist) => (
                  <button key={playlist} onClick={() => { onAddToPlaylist(playlist); setShowPlaylistMenu(false) }}>
                    {playlist}
                  </button>
                ))
              ) : (
                <small>Create a playlist first</small>
              )}
              <button onClick={() => { setShowPlaylistMenu(false); onCreatePlaylist() }}>
                <Plus size={14} /> New playlist
              </button>
            </div>
          </>
        )}
      </header>

      {/* Scrollable Spotify-style Card Stack */}
      <div className="dnpr-scroll">
        {/* 1. Large Crisp Artwork + Title/Artist + Share/Like (Screenshot 3) */}
        <div className="dnpr-hero">
          <div className="dnpr-cover">
            <img src={track.cover} onError={coverFallback} alt={track.title} decoding="async" />
          </div>
          <div className="dnpr-meta">
            <div className="dnpr-meta-copy">
              <strong>{track.title}</strong>
              <button type="button" className="dnpr-artist-link" onClick={() => onOpenArtist(track.artist)}>
                {track.artist}
              </button>
            </div>
            <div className="dnpr-meta-actions">
              <button type="button" className="icon-button subtle" onClick={onShare} aria-label="Share song" title="Share">
                <Share2 size={17} />
              </button>
              <button
                type="button"
                className={`icon-button subtle ${isLiked ? 'liked' : ''}`}
                onClick={onToggleLike}
                aria-label={isLiked ? 'Unlike song' : 'Like song'}
                title={isLiked ? 'Liked' : 'Like'}
              >
                <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>
        </div>

        {/* 2. Lyrics Preview Card (Screenshot 3 — hidden when track has no lyrics) */}
        {hasLyrics ? (
          <section className="dnpr-card dnpr-lyrics-card" aria-label="Lyrics preview">
            <div className="dnpr-card-head">
              <h3>Lyrics preview</h3>
            </div>
            <div className="dnpr-lyrics-lines">
              {previewLines.map((line, i) => (
                <button
                  key={`${i}-${line.text.slice(0, 12)}`}
                  type="button"
                  className={`dnpr-lyric-line ${line.active ? 'is-active' : ''}`}
                  onClick={() => (line.time !== null ? onSeek(line.time) : onOpenLyrics())}
                >
                  {line.text}
                </button>
              ))}
            </div>
            <button type="button" className="dnpr-show-lyrics" onClick={onOpenLyrics}>
              Show lyrics
            </button>
          </section>
        ) : isInstrumental ? (
          <section className="dnpr-card dnpr-inst-card" aria-label="Instrumental track">
            <Music size={16} />
            <span>Instrumental sound</span>
          </section>
        ) : null}

        {/* 3. About the Artist Card (Screenshot 1) */}
        <section className="dnpr-card" aria-label="About the artist">
          <div className="dnpr-card-head">
            <h3>About the artist</h3>
          </div>
          <button type="button" className="dnpr-artist-avatar" onClick={() => onOpenArtist(track.artist)}>
            <img src={artistPhoto} onError={coverFallback} alt={track.artist} loading="lazy" decoding="async" />
          </button>
          <button type="button" className="dnpr-artist-name" onClick={() => onOpenArtist(track.artist)}>
            {track.artist} <BadgeCheck size={15} className="verified-badge" />
          </button>
          <div className="dnpr-artist-stat-row">
            <span>{listenerStat}</span>
            <button
              type="button"
              className={`dnpr-follow-btn ${isFollowingArtist ? 'following' : ''}`}
              onClick={() => onToggleFollowArtist(track.artist)}
            >
              {isFollowingArtist ? 'Following' : 'Follow'}
            </button>
          </div>
          <p className="dnpr-artist-bio">{artistBio}</p>
        </section>

        {/* 4. Credits Card (Screenshots 1 & 2) */}
        <section className="dnpr-card" aria-label="Credits">
          <div className="dnpr-card-head">
            <h3>Credits</h3>
            <button type="button" className="dnpr-link-btn" onClick={() => onOpenArtist(track.artist)}>
              Show all
            </button>
          </div>
          <div className="dnpr-credit-row">
            <div>
              <strong>{track.artist}</strong>
              <small>Main Artist</small>
            </div>
            <button
              type="button"
              className={`dnpr-follow-btn ${isFollowingArtist ? 'following' : ''}`}
              onClick={() => onToggleFollowArtist(track.artist)}
            >
              {isFollowingArtist ? 'Following' : 'Follow'}
            </button>
          </div>
          <div className="dnpr-credit-row">
            <div>
              <strong>{track.genre || track.mood || 'Music'}</strong>
              <small>{track.country ? `${track.country} · ${track.year || 'HD Release'}` : `${track.year || 'HD Release'}`}</small>
            </div>
          </div>
          <div className="dnpr-credit-row">
            <div>
              <strong>{settings.streamingQuality === 'lossless' ? 'Lossless Hi-Fi' : '320 kbps Studio HD'}</strong>
              <small>Zite Audio Engine</small>
            </div>
          </div>
        </section>

        {/* 5. Next in Queue Card (Screenshot 2) */}
        {upcoming.length > 0 && (
          <section className="dnpr-card" aria-label="Next in queue">
            <div className="dnpr-card-head">
              <h3>Next in queue</h3>
              <button
                type="button"
                className="dnpr-link-btn"
                onClick={() => setShowFullQueue((v) => !v)}
              >
                {showFullQueue ? 'Hide queue' : 'Open queue'}
              </button>
            </div>

            {!showFullQueue ? (
              <button type="button" className="dnpr-next-row" onClick={() => onPlayTrack(upcoming[0])}>
                <img src={upcoming[0].cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                <div>
                  <strong>{upcoming[0].title}</strong>
                  <small>{upcoming[0].artist}</small>
                </div>
              </button>
            ) : (
              <div className="dnpr-queue-expanded">
                <div className="dnpr-queue-list">
                  {upcoming.slice(0, 10).map((item, idx) => (
                    <div key={`${item.id}-${idx}`} className="dnpr-queue-item">
                      <button type="button" className="dnpr-next-row" onClick={() => onPlayTrack(item)}>
                        <img src={item.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                        <div>
                          <strong>{item.title}</strong>
                          <small>{item.artist}</small>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="icon-button subtle"
                        onClick={() => onRemoveFromQueue(item.id)}
                        aria-label={`Remove ${item.title} from queue`}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className="dnpr-clear-btn" onClick={onClearQueue}>
                  Clear queue
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
