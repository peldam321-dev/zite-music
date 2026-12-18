import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import {
  Check,
  ChevronDown,
  Edit3,
  Heart,
  Mic2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react'
import type { Track } from '../data/tracks'
import type { LyricsSyncState } from '../lyrics/useLyricsSync'
import './lyrics-view.css'

type Props = {
  track: Track
  sync: LyricsSyncState
  isPlaying: boolean
  duration: number
  isLiked: boolean
  savedLyrics?: string
  onClose: () => void
  onTogglePlay: () => void
  onPrevious: () => void
  onNext: () => void
  onSeek: (time: number) => void
  onToggleLike: () => void
  onSaveLyrics: (trackId: number, lyrics: string) => void
  onOpenArtist?: (artistName: string) => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

const formatClock = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

export default function FullScreenLyrics({
  track,
  sync,
  isPlaying,
  duration,
  isLiked,
  savedLyrics,
  onClose,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeek,
  onToggleLike,
  onSaveLyrics,
  onOpenArtist,
  coverFallback,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [userScrolled, setUserScrolled] = useState(false)
  const activeLineRef = useRef<HTMLButtonElement | null>(null)
  const scrollResumeTimer = useRef<number | null>(null)
  const programmaticScroll = useRef(false)

  const { payload, loading, currentTime, activeLineIndex, activeWordIndex } = sync
  const isSynced = payload?.kind === 'synced' && payload.syncedLines.length > 0

  // Smoothly center the active lyric line unless the listener is manually scrolling.
  useEffect(() => {
    if (!isSynced || activeLineIndex < 0 || userScrolled || editing) return
    const el = activeLineRef.current
    if (!el) return
    programmaticScroll.current = true
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const clear = window.setTimeout(() => {
      programmaticScroll.current = false
    }, 450)
    return () => window.clearTimeout(clear)
  }, [activeLineIndex, isSynced, userScrolled, editing])

  // Close with Escape key (unless editing textarea).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (editing) setEditing(false)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editing, onClose])

  useEffect(() => {
    return () => {
      if (scrollResumeTimer.current !== null) window.clearTimeout(scrollResumeTimer.current)
    }
  }, [])

  const handleManualScroll = () => {
    if (programmaticScroll.current || !isSynced) return
    setUserScrolled(true)
    if (scrollResumeTimer.current !== null) window.clearTimeout(scrollResumeTimer.current)
    scrollResumeTimer.current = window.setTimeout(() => {
      setUserScrolled(false)
    }, 4500)
  }

  const snapToCurrentLine = () => {
    setUserScrolled(false)
    if (scrollResumeTimer.current !== null) window.clearTimeout(scrollResumeTimer.current)
    programmaticScroll.current = true
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => {
      programmaticScroll.current = false
    }, 450)
  }

  const openEditor = () => {
    const existing = savedLyrics ?? track.lyrics ?? ''
    if (existing) {
      setDraft(existing)
    } else if (payload?.plainLines.length) {
      setDraft(payload.plainLines.join('\n'))
    } else {
      setDraft('')
    }
    setEditing(true)
  }

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault()
    onSaveLyrics(track.id, draft.trim())
    setEditing(false)
  }

  const totalDuration = duration > 0 ? duration : 1
  const pct = Math.min(100, Math.max(0, (currentTime / totalDuration) * 100))

  return (
    <div className="zite-fs-lyrics" role="dialog" aria-modal="true" aria-label={`Lyrics for ${track.title}`}>
      {/* Subtle blurred artwork backdrop */}
      <div className="zite-fs-backdrop" aria-hidden="true">
        <img src={track.cover} onError={coverFallback} alt="" />
        <div className="zite-fs-scrim" />
      </div>

      {/* Minimalist top bar */}
      <header className="zite-fs-head">
        <button type="button" className="zite-fs-close" onClick={onClose} aria-label="Close lyrics">
          <ChevronDown size={22} />
        </button>

        <div className="zite-fs-track">
          <img src={track.cover} onError={coverFallback} alt="" className="zite-fs-thumb" />
          <div className="zite-fs-meta">
            <strong>{track.title}</strong>
            {onOpenArtist ? (
              <button type="button" className="artist-link" onClick={() => onOpenArtist(track.artist)}>{track.artist}</button>
            ) : (
              <span>{track.artist}</span>
            )}
          </div>
        </div>

        <div className="zite-fs-head-actions">
          {isSynced && (
            <span className="zite-fs-sync-tag">
              <Mic2 size={12} /> Synced
            </span>
          )}
          <button type="button" className="zite-fs-icon-btn" onClick={openEditor} aria-label="Add or edit lyrics" title="Add or edit lyrics">
            <Edit3 size={16} />
          </button>
        </div>
      </header>

      {/* Main lyrics stage */}
      <main className="zite-fs-stage" onScroll={handleManualScroll}>
        {editing ? (
          <form className="zite-fs-editor" onSubmit={handleSave}>
            <h3>Edit lyrics</h3>
            <p>Supports plain text, LRC timestamps (<code>[00:15.00]</code>), and word-level timestamps (<code>&lt;00:15.40&gt;</code>).</p>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="[00:12.00] Paste or type lyrics here..."
              rows={12}
              autoFocus
            />
            <div className="zite-fs-editor-actions">
              <button type="button" className="promo-secondary" onClick={() => setEditing(false)}>Cancel</button>
              <button type="submit" className="promo-primary"><Check size={15} /> Save Lyrics</button>
            </div>
          </form>
        ) : loading ? (
          <div className="zite-fs-empty">
            <span className="lyrics-pulse" aria-hidden="true" />
            <p>Loading lyrics for <strong>{track.title}</strong>…</p>
          </div>
        ) : isSynced ? (
          <div className="zite-fs-lines" role="list">
            {payload.syncedLines.map((line, lineIdx) => {
              const isActive = lineIdx === activeLineIndex
              const state = isActive ? 'is-active' : lineIdx < activeLineIndex ? 'is-past' : 'is-upcoming'
              return (
                <button
                  key={`${line.time}-${lineIdx}`}
                  ref={isActive ? activeLineRef : undefined}
                  type="button"
                  role="listitem"
                  className={`zite-fs-line ${state}`}
                  onClick={() => {
                    onSeek(line.time)
                    setUserScrolled(false)
                  }}
                >
                  {line.words && line.words.length > 0 ? (
                    <span className="zite-fs-words">
                      {line.words.map((word, wIdx) => {
                        const wordState = !isActive
                          ? ''
                          : wIdx < activeWordIndex
                            ? 'word-sung'
                            : wIdx === activeWordIndex
                              ? 'word-active'
                              : 'word-upcoming'
                        return (
                          <span key={`${word.time}-${wIdx}`} className={`zite-fs-word ${wordState}`}>
                            {word.text}{' '}
                          </span>
                        )
                      })}
                    </span>
                  ) : (
                    line.text
                  )}
                </button>
              )
            })}
          </div>
        ) : payload?.kind === 'plain' && payload.plainLines.length > 0 ? (
          <div className="zite-fs-lines is-plain">
            {payload.plainLines.map((line, idx) =>
              line === '' ? (
                <div key={idx} className="zite-fs-gap" aria-hidden="true" />
              ) : (
                <p key={idx} className="zite-fs-plain-line">{line}</p>
              ),
            )}
          </div>
        ) : payload?.kind === 'instrumental' ? (
          <div className="zite-fs-empty">
            <Music2 size={30} />
            <strong>Instrumental</strong>
            <p>This track has no vocals. Sit back and enjoy the music.</p>
          </div>
        ) : payload?.kind === 'temporary-error' ? (
          <div className="zite-fs-empty">
            <Music2 size={30} />
            <strong>Lyrics temporarily unavailable</strong>
            <p>{payload.errorReason || 'The lyrics provider is busy right now. Please try again.'}</p>
            <button type="button" className="promo-secondary" onClick={sync.retry}>
              Retry
            </button>
          </div>
        ) : (
          <div className="zite-fs-empty">
            <Music2 size={30} />
            <strong>Lyrics unavailable</strong>
            <p>We don&apos;t have verified lyrics for this recording yet.</p>
            <button type="button" className="promo-secondary" onClick={openEditor}>
              <Edit3 size={14} /> Add Lyrics
            </button>
          </div>
        )}

        {userScrolled && isSynced && !editing && (
          <button type="button" className="zite-fs-resync" onClick={snapToCurrentLine}>
            <Mic2 size={13} /> Sync to current line
          </button>
        )}
      </main>

      {/* Minimalist integrated playback dock */}
      <footer className="zite-fs-dock">
        <div className="zite-fs-scrubber">
          <span>{formatClock(currentTime)}</span>
          <input
            aria-label="Track progress"
            type="range"
            min="0"
            max={totalDuration}
            step="0.1"
            value={Math.min(currentTime, totalDuration)}
            onChange={(event) => onSeek(Number(event.target.value))}
            style={{ '--range-progress': `${pct}%` } as React.CSSProperties}
          />
          <span>{track.duration || formatClock(totalDuration)}</span>
        </div>

        <div className="zite-fs-controls">
          <button
            type="button"
            className={`zite-fs-icon-btn ${isLiked ? 'is-liked' : ''}`}
            onClick={onToggleLike}
            aria-label={isLiked ? 'Unlike song' : 'Like song'}
          >
            <Heart size={19} fill={isLiked ? 'currentColor' : 'none'} />
          </button>

          <div className="zite-fs-transport">
            <button type="button" className="zite-fs-icon-btn" onClick={onPrevious} aria-label="Previous track">
              <SkipBack size={21} fill="currentColor" />
            </button>
            <button type="button" className="zite-fs-play" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
            </button>
            <button type="button" className="zite-fs-icon-btn" onClick={onNext} aria-label="Next track">
              <SkipForward size={21} fill="currentColor" />
            </button>
          </div>

          <span className="zite-fs-spacer" aria-hidden="true" />
        </div>
      </footer>
    </div>
  )
}
