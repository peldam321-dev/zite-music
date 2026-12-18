import { useMemo, useRef, useState, type RefObject, type SyntheticEvent } from 'react'
import {
  BadgeCheck,
  ChevronDown,
  CirclePlus,
  Download,
  Heart,
  ListMusic,
  Music,
  Pause,
  Play,
  Repeat1,
  Repeat2,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
} from 'lucide-react'
import type { ZiteWebAudioEqualizer } from '../audio/equalizer'
import { buildRelatedFlow } from '../audio/radioFlow'
import { getArtistPhoto } from '../data/artistPhotos'
import type { Track } from '../data/tracks'
import type { LyricsSyncState } from '../lyrics/useLyricsSync'
import type { UserSettings } from '../settings'
import EqualizerStudio from './EqualizerStudio'

type Props = {
  track: Track
  allTracks: Track[]
  isPlaying: boolean
  progress: number
  duration: number
  isLiked: boolean
  isDownloaded: boolean
  shuffle: boolean
  repeatMode: 'off' | 'all' | 'one'
  lyricsSync: LyricsSyncState
  playerSubtitle: string
  settings: UserSettings
  equalizerRef: RefObject<ZiteWebAudioEqualizer | null>
  isFollowingArtist: boolean
  onClose: () => void
  onTogglePlay: () => void
  onPrevious: () => void
  onNext: () => void
  onSeek: (time: number) => void
  onToggleLike: () => void
  onToggleDownload: () => void
  onAddToQueue: () => void
  onOpenQueue: () => void
  onToggleShuffle: () => void
  onCycleRepeat: () => void
  onOpenLyrics: () => void
  onOpenArtist: (artistName: string) => void
  onToggleFollowArtist: (artistName: string) => void
  onPlayCollection: (tracks: Track[]) => void
  onUpdateSettings: (patch: Partial<UserSettings>) => void
  onShare: () => void
  formatTime: (seconds: number) => string
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

const INSTRUMENTAL_RE = /\b(instrumental|karaoke|type\s*beat|beats?\s*only|karaoke\s*version)\b/i

export default function NowPlayingSheet({
  track,
  allTracks,
  isPlaying,
  progress,
  duration,
  isLiked,
  isDownloaded,
  shuffle,
  repeatMode,
  lyricsSync,
  playerSubtitle,
  settings,
  equalizerRef,
  isFollowingArtist,
  onClose,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeek,
  onToggleLike,
  onToggleDownload,
  onAddToQueue,
  onOpenQueue,
  onToggleShuffle,
  onCycleRepeat,
  onOpenLyrics,
  onOpenArtist,
  onToggleFollowArtist,
  onPlayCollection,
  onUpdateSettings,
  onShare,
  formatTime,
  coverFallback,
}: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const [showEq, setShowEq] = useState(false)

  const handleScroll = () => {
    const top = scrollRef.current?.scrollTop ?? 0
    setScrolled(top > 340)
  }

  // Lyrics state: strictly hide the Lyrics box when a song has no lyrics; show subtle Instrumental badge for instrumentals
  const payload = lyricsSync.payload
  const isInstrumental = payload?.kind === 'instrumental' || INSTRUMENTAL_RE.test(track.title)
  const hasSyncedLyrics = payload?.kind === 'synced' && payload.syncedLines.length > 0
  const hasPlainLyrics = payload?.kind === 'plain' && payload.plainLines.length > 0
  const hasAnyLyrics = hasSyncedLyrics || hasPlainLyrics

  const previewLines = useMemo(() => {
    if (hasSyncedLyrics && payload) {
      const lines = payload.syncedLines
      const activeIdx = Math.max(0, lyricsSync.activeLineIndex)
      const start = Math.max(0, activeIdx - 1)
      return lines.slice(start, start + 4).map((line, i) => ({
        text: line.text,
        time: line.time,
        active: start + i === activeIdx,
      }))
    }
    if (hasPlainLyrics && payload) {
      return payload.plainLines.slice(0, 4).map((text, i) => ({
        text,
        time: null as number | null,
        active: i === 0,
      }))
    }
    return []
  }, [hasPlainLyrics, hasSyncedLyrics, lyricsSync.activeLineIndex, payload])

  // Artist & Explore data
  const artistTracks = useMemo(() => {
    const target = track.artist.toLowerCase()
    return allTracks.filter((t) => t.artist.toLowerCase() === target)
  }, [allTracks, track.artist])

  const similarTracks = useMemo(
    () => buildRelatedFlow(track, allTracks, new Set([track.id]), 12),
    [allTracks, track],
  )

  const artistPhoto = useMemo(
    () => getArtistPhoto(track.artist, track.cover),
    [track.artist, track.cover],
  )

  const totalArtistPlays = useMemo(() => {
    const sum = artistTracks.reduce((acc, t) => acc + (t.plays ?? 1200), 0)
    if (sum >= 1_000_000) return `${(sum / 1_000_000).toFixed(1)}M plays on Zite`
    if (sum >= 1_000) return `${(sum / 1_000).toFixed(1)}K plays on Zite`
    return `${Math.max(artistTracks.length, 1)} ${artistTracks.length === 1 ? 'release' : 'releases'} on Zite`
  }, [artistTracks])

  const artistBio = useMemo(() => {
    const genre = track.genre || track.mood || 'music'
    const region = track.country ? ` from ${track.country}` : ''
    return `${track.artist}${region} brings ${genre.toLowerCase()} to listeners on Zite — stream their full releases, live sessions, and curated mixes in HD.`
  }, [track.artist, track.country, track.genre, track.mood])

  const progressPct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0

  return (
    <div className="now-playing np-ambient" role="dialog" aria-modal="true" aria-label={`Now playing: ${track.title}`}>
      {/* GPU-accelerated ambient color wash derived from the playing track */}
      <div className="np-ambient-bg" aria-hidden="true">
        <img src={track.cover} onError={coverFallback} alt="" decoding="async" />
        <div className="np-ambient-scrim" />
      </div>

      {/* Sticky compact bar when scrolled down (Screenshots 3 & 4) */}
      <div className={`np-sticky-bar ${scrolled ? 'is-visible' : ''}`} aria-hidden={!scrolled}>
        <button type="button" className="np-sticky-copy" onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}>
          <strong>{track.title}</strong>
          <span>
            <Sparkles size={11} className="np-zite-spark" /> {track.artist}
          </span>
        </button>
        <div className="np-sticky-actions">
          <button
            type="button"
            className={`icon-button ${isLiked ? 'liked' : ''}`}
            onClick={onToggleLike}
            aria-label={isLiked ? 'Unlike song' : 'Like song'}
          >
            <Heart size={19} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
          <button type="button" className="icon-button np-sticky-play" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
            {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
        </div>
        <div className="np-sticky-progress" aria-hidden="true">
          <span style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {/* Main Scrollable Container */}
      <div className="np-scroll" ref={scrollRef} onScroll={handleScroll}>
        {/* Top Header */}
        <header className="np-head">
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close now playing">
            <ChevronDown size={24} />
          </button>
          <div className="np-context">
            <small>PLAYING FROM</small>
            <strong>{track.album || track.genre || 'Zite Music'}</strong>
          </div>
          <button type="button" className="icon-button" onClick={onOpenQueue} aria-label="Open queue">
            <ListMusic size={20} />
          </button>
        </header>

        {/* First Fold: Artwork, Live Subtitle, Meta, Scrubber, Transport, Equalizer & Share */}
        <div className="np-stage">
          <div className="np-art">
            <img className="np-art-bg" onError={coverFallback} src={track.cover} alt="" aria-hidden="true" decoding="async" />
            <img
              className="np-art-main"
              onError={coverFallback}
              src={track.cover}
              alt={track.title}
              fetchPriority="high"
              decoding="async"
            />
          </div>

          {/* Live single-line synced lyric (like Screenshot 1) or subtle Instrumental note */}
          {playerSubtitle ? (
            <button type="button" className="np-live-line" onClick={onOpenLyrics} title="Open full-screen lyrics">
              {playerSubtitle}
            </button>
          ) : isInstrumental ? (
            <div className="np-instrumental-line">
              <Music size={14} /> <span>Instrumental sound</span>
            </div>
          ) : null}

          <div className="np-meta">
            <div className="np-meta-copy">
              <strong>{track.title}</strong>
              <button type="button" className="np-artist-btn" onClick={() => onOpenArtist(track.artist)}>
                <span className="np-artist-badge" aria-hidden="true"><Sparkles size={10} /></span>
                <span>{track.artist}</span>
              </button>
            </div>
            <div className="np-meta-actions">
              <button
                type="button"
                className={`icon-button np-like ${isLiked ? 'liked' : ''}`}
                onClick={onToggleLike}
                aria-label={isLiked ? 'Unlike song' : 'Like song'}
              >
                <Heart size={22} fill={isLiked ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                className="icon-button np-queue-add"
                onClick={onAddToQueue}
                aria-label="Add to queue"
                title="Add to queue"
              >
                <CirclePlus size={22} />
              </button>
            </div>
          </div>

          <div className="np-scrubber">
            <input
              aria-label="Track progress"
              type="range"
              min="0"
              max={duration || 1}
              value={Math.min(progress, duration || 1)}
              onChange={(event) => onSeek(Number(event.target.value))}
              style={{ '--range-progress': `${progressPct}%` } as React.CSSProperties}
            />
            <div className="np-time-row">
              <span>{formatTime(progress)}</span>
              <span>{track.duration}</span>
            </div>
          </div>

          <div className="np-controls">
            <button
              type="button"
              className={`icon-button control-secondary ${shuffle ? 'control-active' : ''}`}
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            >
              <Shuffle size={20} />
            </button>
            <button type="button" className="icon-button control-secondary" onClick={onPrevious} aria-label="Previous track">
              <SkipBack size={24} fill="currentColor" />
            </button>
            <button type="button" className="main-play-button np-play" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
            </button>
            <button type="button" className="icon-button control-secondary" onClick={onNext} aria-label="Next track">
              <SkipForward size={24} fill="currentColor" />
            </button>
            <button
              type="button"
              className={`icon-button control-secondary ${repeatMode !== 'off' ? 'control-active' : ''}`}
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
            >
              {repeatMode === 'one' ? <Repeat1 size={20} /> : <Repeat2 size={20} />}
            </button>
          </div>

          {/* Utility Bar in First Fold: Equalizer icon only (left) + Save, Share & Queue (right) */}
          <div className="np-util-row">
            <button
              type="button"
              className={`icon-button np-eq-icon-btn ${showEq || (settings.eqEnabled && (settings.eqPreset !== 'flat' || settings.bassBoost > 0)) ? 'control-active' : ''}`}
              onClick={() => setShowEq((v) => !v)}
              aria-expanded={showEq}
              aria-label="Toggle Equalizer"
              title="Equalizer & Sound"
            >
              <Sliders size={19} />
              {settings.eqEnabled && (settings.eqPreset !== 'flat' || settings.bassBoost > 0) && (
                <span className="np-eq-dot" aria-hidden="true" />
              )}
            </button>

            <div className="np-util-right">
              <button
                type="button"
                className={`icon-button ${isDownloaded ? 'control-active' : ''}`}
                onClick={onToggleDownload}
                aria-label={isDownloaded ? 'Remove saved track' : 'Save track'}
                title={isDownloaded ? 'Saved' : 'Save'}
              >
                <Download size={18} />
              </button>
              <button type="button" className="icon-button" onClick={onShare} aria-label="Share track" title="Share">
                <Share2 size={18} />
              </button>
              <button type="button" className="icon-button" onClick={onOpenQueue} aria-label="Open queue" title="Queue">
                <ListMusic size={19} />
              </button>
            </div>
          </div>

          {/* Inline 10-Band Equalizer + Live Spectrum Visualizer + Bass Booster + Data Saver */}
          {showEq && (
            <EqualizerStudio
              settings={settings}
              isPlaying={isPlaying}
              equalizerRef={equalizerRef}
              onUpdateSettings={onUpdateSettings}
              onClose={() => setShowEq(false)}
              compact
            />
          )}
        </div>

        {/* Screen 2: Ambient Lyrics Preview Card (immediately after Equalizer; hidden when no lyrics) */}
        {hasAnyLyrics ? (
          <section className="np-card np-lyrics-card" aria-label="Lyrics preview">
            <div className="np-card-top">
              <h3>Lyrics preview</h3>
            </div>
            <div className="np-lyrics-lines">
              {previewLines.map((line, idx) => (
                <button
                  key={`${idx}-${line.text.slice(0, 12)}`}
                  type="button"
                  className={`np-lyric-row ${line.active ? 'is-active' : ''}`}
                  onClick={() => {
                    if (line.time !== null) onSeek(line.time)
                    else onOpenLyrics()
                  }}
                >
                  {line.text}
                </button>
              ))}
            </div>
            <button type="button" className="np-show-lyrics-btn" onClick={onOpenLyrics}>
              Show lyrics
            </button>
          </section>
        ) : isInstrumental ? (
          <section className="np-card np-instrumental-card" aria-label="Instrumental track">
            <Music size={18} />
            <div>
              <strong>Instrumental sound</strong>
              <small>Pure studio audio — no vocals on this recording.</small>
            </div>
          </section>
        ) : null}

        {/* Screen 3: About the Artist */}
        <section className="np-card np-artist-card" aria-label="About the artist">
          <button type="button" className="np-artist-hero" onClick={() => onOpenArtist(track.artist)}>
            <img src={artistPhoto} onError={coverFallback} alt={track.artist} loading="lazy" decoding="async" />
            <span className="np-artist-hero-label">About the artist</span>
          </button>
          <div className="np-artist-body">
            <div className="np-artist-row">
              <button type="button" className="np-artist-id" onClick={() => onOpenArtist(track.artist)}>
                <strong>
                  {track.artist} <BadgeCheck size={16} className="verified-badge" />
                </strong>
                <small>{totalArtistPlays}</small>
              </button>
              <button
                type="button"
                className={`np-follow-btn ${isFollowingArtist ? 'following' : ''}`}
                onClick={() => onToggleFollowArtist(track.artist)}
              >
                {isFollowingArtist ? 'Following' : 'Follow'}
              </button>
            </div>
            <p className="np-artist-bio">{artistBio}</p>
          </div>
        </section>

        {/* Screen 3: Credits */}
        <section className="np-card np-credits-card" aria-label="Track credits">
          <div className="np-card-top">
            <h3>Credits</h3>
            <button type="button" className="np-text-link" onClick={() => onOpenArtist(track.artist)}>
              Artist profile
            </button>
          </div>
          <div className="np-credit-row">
            <div>
              <strong>{track.artist}</strong>
              <small>Main Artist</small>
            </div>
            <button
              type="button"
              className={`np-follow-btn sm ${isFollowingArtist ? 'following' : ''}`}
              onClick={() => onToggleFollowArtist(track.artist)}
            >
              {isFollowingArtist ? 'Following' : 'Follow'}
            </button>
          </div>
          <div className="np-credit-row">
            <div>
              <strong>{track.genre || track.mood || 'Music'}</strong>
              <small>{track.country ? `${track.country} · ${track.year || 'HD Release'}` : `${track.year || 'HD Release'}`}</small>
            </div>
          </div>
          <div className="np-credit-row">
            <div>
              <strong>{settings.streamingQuality === 'lossless' ? 'Lossless Hi-Fi' : '320 kbps HD Audio'}</strong>
              <small>Zite Studio Stream</small>
            </div>
          </div>
        </section>

        {/* Screen 4: Explore Artist */}
        <section className="np-card np-explore-card" aria-label={`Explore ${track.artist}`}>
          <div className="np-card-top">
            <h3>Explore {track.artist}</h3>
          </div>
          <div className="np-explore-grid">
            <button
              type="button"
              className="np-explore-tile"
              onClick={() => {
                if (artistTracks.length > 0) onPlayCollection(artistTracks)
                else onOpenArtist(track.artist)
              }}
            >
              <img src={artistPhoto} onError={coverFallback} alt="" loading="lazy" decoding="async" />
              <span>Songs by {track.artist}</span>
            </button>

            <button
              type="button"
              className="np-explore-tile"
              onClick={() => {
                if (similarTracks.length > 0) onPlayCollection(similarTracks)
              }}
            >
              <img src={similarTracks[0]?.cover || track.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
              <span>Similar to {track.artist}</span>
            </button>

            <button
              type="button"
              className="np-explore-tile"
              onClick={() => {
                if (similarTracks.length > 1) onPlayCollection(similarTracks.slice(1))
                else if (similarTracks.length > 0) onPlayCollection(similarTracks)
              }}
            >
              <img src={similarTracks[1]?.cover || track.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
              <span>Similar to {track.title}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
