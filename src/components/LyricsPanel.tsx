import { useEffect, useRef, useState } from 'react'
import { Check, Edit3, Maximize2, Music2, X } from 'lucide-react'
import type { Track } from '../data/tracks'
import type { LyricsSyncState } from '../lyrics/useLyricsSync'

type Props = {
  track: Track
  sync: LyricsSyncState
  savedLyrics?: string
  compact?: boolean
  onSeek: (time: number) => void
  onSaveLyrics: (trackId: number, lyrics: string) => void
  onExpand?: () => void
  onClose?: () => void
}

export default function LyricsPanel({
  track,
  sync,
  savedLyrics,
  compact = false,
  onSeek,
  onSaveLyrics,
  onExpand,
  onClose,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const activeLineRef = useRef<HTMLButtonElement | null>(null)

  const { payload, loading, activeLineIndex, activeWordIndex } = sync
  const isSynced = payload?.kind === 'synced' && payload.syncedLines.length > 0

  useEffect(() => {
    if (!isSynced || activeLineIndex < 0 || editing) return
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [activeLineIndex, isSynced, editing])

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

  return (
    <div className={`lyrics-panel ${compact ? 'lyrics-compact' : ''}`} aria-label={`Lyrics for ${track.title}`}>
      <div className="lyrics-head">
        <div className="lyrics-head-title">
          <span className="lyrics-badge">Lyrics</span>
          {!compact && <small>{track.title} · {track.artist}</small>}
        </div>
        <div className="lyrics-head-actions">
          {!compact && (
            <button type="button" className="lyrics-icon-btn" onClick={openEditor} aria-label="Edit or add lyrics" title="Add or edit lyrics">
              <Edit3 size={14} />
            </button>
          )}
          {compact && onExpand && (
            <button type="button" className="lyrics-icon-btn" onClick={onExpand} aria-label="Expand full-screen lyrics" title="Full screen lyrics">
              <Maximize2 size={14} />
            </button>
          )}
          {onClose && (
            <button type="button" className="lyrics-icon-btn" onClick={onClose} aria-label="Hide lyrics">
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <form className="lyrics-editor" onSubmit={handleSave}>
          <p className="lyrics-editor-hint">
            Paste plain lyrics or LRC timestamps (e.g. <code>[00:15.00] First line</code>).
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste or type lyrics here..."
            rows={8}
            autoFocus
          />
          <div className="lyrics-editor-actions">
            <button type="button" className="promo-secondary" onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" className="promo-primary"><Check size={15} /> Save Lyrics</button>
          </div>
        </form>
      ) : loading ? (
        <div className="lyrics-state">
          <span className="lyrics-pulse" aria-hidden="true" />
          <p>Loading lyrics for <strong>{track.title}</strong>…</p>
        </div>
      ) : isSynced ? (
        <div className="lyrics-scroll" role="list">
          {payload.syncedLines.map((line, index) => {
            const isActive = index === activeLineIndex
            const state = isActive ? 'active' : index < activeLineIndex ? 'past' : 'upcoming'
            return (
              <button
                key={`${line.time}-${index}`}
                ref={isActive ? activeLineRef : undefined}
                type="button"
                role="listitem"
                className={`lyric-line ${state}`}
                onClick={() => onSeek(line.time)}
              >
                {line.words && line.words.length > 0 ? (
                  line.words.map((word, wIdx) => (
                    <span
                      key={`${word.time}-${wIdx}`}
                      style={
                        isActive && wIdx === activeWordIndex
                          ? { color: '#00e65a' }
                          : isActive && wIdx > activeWordIndex
                            ? { opacity: 0.45 }
                            : undefined
                      }
                    >
                      {word.text}{' '}
                    </span>
                  ))
                ) : (
                  line.text
                )}
              </button>
            )
          })}
        </div>
      ) : payload?.kind === 'plain' && payload.plainLines.length > 0 ? (
        <div className="lyrics-scroll plain">
          {payload.plainLines.map((line, index) =>
            line === '' ? (
              <div key={index} style={{ height: 6 }} aria-hidden="true" />
            ) : (
              <p key={index} className="lyric-plain-line">{line}</p>
            ),
          )}
        </div>
      ) : payload?.kind === 'instrumental' ? (
        <div className="lyrics-state">
          <Music2 size={22} />
          <strong>Instrumental</strong>
          <p>No vocals on this track.</p>
        </div>
      ) : payload?.kind === 'temporary-error' ? (
        <div className="lyrics-state">
          <Music2 size={22} />
          <strong>Lyrics temporarily unavailable</strong>
          {!compact && <p>{payload.errorReason || 'Provider is busy. Try again in a moment.'}</p>}
          <button type="button" className="promo-secondary" onClick={sync.retry}>
            Retry
          </button>
        </div>
      ) : (
        <div className="lyrics-state">
          <Music2 size={22} />
          <strong>Lyrics unavailable</strong>
          {!compact && <p>No verified lyrics for this recording yet.</p>}
          <button type="button" className="promo-secondary" onClick={compact && onExpand ? onExpand : openEditor}>
            <Edit3 size={13} /> Add Lyrics
          </button>
        </div>
      )}
    </div>
  )
}
