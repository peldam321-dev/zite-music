import { useEffect, useState, type DragEvent, type FormEvent, type SyntheticEvent } from 'react'
import { ChevronDown, Disc3, Image as ImageIcon, Mic2, Music2, Pause, Play, Trash2, UploadCloud, X } from 'lucide-react'
import { genres } from '../data/catalog'
import type { Track, TrackCategory } from '../data/tracks'

type Props = {
  creatorName: string
  current: Track | null
  isPlaying: boolean
  customTracks: Track[]
  onPublish: (track: Track, lyrics?: string) => void
  onPlayTrack: (track: Track) => void
  onPlayCollection: (tracks: Track[]) => void
  onRemoveTrack: (id: number) => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

const PODCAST_CATEGORIES = [
  'Faith & Inspiration',
  'Talk & Culture',
  'Business & Tech',
  'News & Current Affairs',
  'Self-Improvement',
  'Music & Entertainment',
] as const

const REGIONS = [
  'Nigeria',
  'Ghana',
  'South Africa',
  'United Kingdom',
  'United States',
  'Global',
] as const

type PickerKey = 'genre' | 'subgenre' | 'podcastCategory' | 'country' | null

function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '3:45'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

function createReleaseId(): number {
  return Date.now()
}

export default function CreateView({
  creatorName,
  current,
  isPlaying,
  customTracks,
  onPublish,
  onPlayTrack,
  onPlayCollection,
  onRemoveTrack,
  coverFallback,
}: Props) {
  const [kind, setKind] = useState<'song' | 'podcast'>('song')
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [genreId, setGenreId] = useState('gospel')
  const [subgenre, setSubgenre] = useState('Gospel Praise')
  const [podcastCategory, setPodcastCategory] = useState<string>(PODCAST_CATEGORIES[0])
  const [country, setCountry] = useState('Nigeria')
  const [audioUrl, setAudioUrl] = useState('')
  const [audioFileName, setAudioFileName] = useState('')
  const [duration, setDuration] = useState('3:45')
  const [coverUrl, setCoverUrl] = useState('')
  const [lyrics, setLyrics] = useState('')
  const [showLyrics, setShowLyrics] = useState(false)
  const [showUrlInput, setShowUrlInput] = useState(false)
  const [draggingAudio, setDraggingAudio] = useState(false)
  const [openPicker, setOpenPicker] = useState<PickerKey>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!openPicker) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPicker(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openPicker])

  const selectedGenre = genres.find((g) => g.id === genreId) ?? genres[0]

  const loadAudioFile = (file: File | null) => {
    if (!file) return
    const objectUrl = URL.createObjectURL(file)
    setAudioUrl(objectUrl)
    setAudioFileName(file.name)
    setError('')
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
    }
    const probe = new Audio(objectUrl)
    probe.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setDuration(formatSeconds(probe.duration))
      }
    })
  }

  const loadCoverFile = (file: File | null) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setCoverUrl(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const handleAudioDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setDraggingAudio(false)
    const file = event.dataTransfer.files?.[0] ?? null
    if (file && file.type.startsWith('audio/')) {
      loadAudioFile(file)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const cleanTitle = title.trim()
    const cleanArtist = artist.trim() || creatorName || 'Zite Creator'
    const cleanAudio = audioUrl.trim()

    if (!cleanTitle) {
      setError(kind === 'podcast' ? 'Enter an episode title.' : 'Enter a track title.')
      return
    }
    if (!cleanAudio) {
      setError('Attach an audio file (.mp3, .wav, .m4a) or paste a direct audio URL.')
      return
    }

    const isPodcast = kind === 'podcast'
    const category: TrackCategory = genreId === 'gospel' ? 'Gospel' : 'Secular'
    const cleanLyrics = lyrics.trim() || undefined

    const created: Track = {
      id: createReleaseId(),
      title: cleanTitle,
      artist: cleanArtist,
      album: isPodcast ? `${cleanArtist} · Podcasts` : `${cleanArtist} · Single`,
      duration: duration || '3:45',
      mood: isPodcast ? 'Podcast' : subgenre.includes('Worship') ? 'Deep Worship' : subgenre,
      category,
      genre: isPodcast ? 'Podcast' : category === 'Gospel' ? 'Gospel' : selectedGenre.name,
      subgenre: isPodcast ? podcastCategory : subgenre,
      country,
      region: country === 'Nigeria' || country === 'Ghana' || country === 'South Africa' ? 'africa' : 'america',
      year: new Date().getFullYear(),
      plays: 1,
      cover: coverUrl.trim() || '/cat-mood.jpg',
      audio: cleanAudio,
      lyrics: cleanLyrics,
    }

    onPublish(created, cleanLyrics)
    setTitle('')
    setArtist('')
    setAudioUrl('')
    setAudioFileName('')
    setCoverUrl('')
    setLyrics('')
    setShowLyrics(false)
    setError('')
  }

  return (
    <section className="cs-page" aria-label="Creator Studio">
      <header className="cs-header">
        <div>
          <h1>Creator Studio</h1>
          <p>Publish singles and podcast episodes directly to Zite.</p>
        </div>
        <div className="cs-kind-tabs" role="tablist" aria-label="Release format">
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'song'}
            className={kind === 'song' ? 'active' : ''}
            onClick={() => setKind('song')}
          >
            <Music2 size={15} /> Song / Single
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'podcast'}
            className={kind === 'podcast' ? 'active' : ''}
            onClick={() => setKind('podcast')}
          >
            <Mic2 size={15} /> Podcast Episode
          </button>
        </div>
      </header>

      <form className="cs-studio" onSubmit={handleSubmit} noValidate>
        {/* Left: Cover Art & Audio Dropzone */}
        <div className="cs-media-col">
          <label className="cs-cover-drop">
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => loadCoverFile(e.target.files?.[0] ?? null)}
            />
            {coverUrl ? (
              <img src={coverUrl} onError={coverFallback} alt="Release cover preview" />
            ) : (
              <span className="cs-cover-empty">
                <ImageIcon size={26} />
                <strong>Upload Artwork</strong>
                <small>Square JPG or PNG · 1000×1000</small>
              </span>
            )}
            <span className="cs-cover-overlay">Change Cover</span>
          </label>

          <div className="cs-preview-meta">
            <span>{kind === 'podcast' ? 'PODCAST EPISODE' : 'SINGLE'} · {duration}</span>
            <strong>{title.trim() || (kind === 'podcast' ? 'Untitled Episode' : 'Untitled Track')}</strong>
            <small>{artist.trim() || creatorName}</small>
          </div>

          <label
            className={`cs-audio-drop ${draggingAudio ? 'dragging' : ''} ${audioFileName ? 'loaded' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDraggingAudio(true) }}
            onDragLeave={() => setDraggingAudio(false)}
            onDrop={handleAudioDrop}
          >
            <input
              type="file"
              accept="audio/*"
              hidden
              onChange={(e) => loadAudioFile(e.target.files?.[0] ?? null)}
            />
            <UploadCloud size={22} />
            <div>
              <strong>{audioFileName || 'Drop audio file or browse'}</strong>
              <small>{audioFileName ? `Ready to stream · ${duration}` : 'MP3, WAV, or M4A'}</small>
            </div>
          </label>

          <button
            type="button"
            className="cs-link-toggle"
            onClick={() => setShowUrlInput((open) => !open)}
          >
            {showUrlInput ? 'Hide direct stream URL' : 'Or paste a direct audio URL'}
          </button>

          {showUrlInput && (
            <input
              className="cs-input"
              value={audioUrl.startsWith('blob:') ? '' : audioUrl}
              onChange={(e) => { setAudioUrl(e.target.value); setAudioFileName(''); setError('') }}
              placeholder="https://example.com/audio.mp3"
              aria-label="Direct audio URL"
            />
          )}
        </div>

        {/* Right: Clean Release Details */}
        <div className="cs-form-col">
          <div className="cs-field">
            <label htmlFor="cs-title">{kind === 'podcast' ? 'Episode Title' : 'Track Title'}</label>
            <input
              id="cs-title"
              className="cs-input"
              value={title}
              onChange={(e) => { setTitle(e.target.value); setError('') }}
              placeholder={kind === 'podcast' ? 'e.g. Building Purpose & Focus — Ep. 1' : 'e.g. Excess Love, Way Maker'}
              required
            />
          </div>

          <div className="cs-field">
            <label htmlFor="cs-artist">{kind === 'podcast' ? 'Host / Show Name' : 'Primary Artist'}</label>
            <input
              id="cs-artist"
              className="cs-input"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder={creatorName || 'Artist or show name'}
            />
          </div>

          <div className="cs-row-2">
            {kind === 'song' ? (
              <>
                <div className="cs-field">
                  <label>Genre</label>
                  <button
                    type="button"
                    className="cs-input cs-select-trigger"
                    onClick={() => setOpenPicker('genre')}
                    aria-haspopup="listbox"
                  >
                    <span>{selectedGenre.name}</span>
                    <ChevronDown size={15} />
                  </button>
                </div>

                {selectedGenre.subgenres.length > 0 && (
                  <div className="cs-field">
                    <label>Style</label>
                    <button
                      type="button"
                      className="cs-input cs-select-trigger"
                      onClick={() => setOpenPicker('subgenre')}
                      aria-haspopup="listbox"
                    >
                      <span>{subgenre}</span>
                      <ChevronDown size={15} />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="cs-field">
                <label>Podcast Category</label>
                <button
                  type="button"
                  className="cs-input cs-select-trigger"
                  onClick={() => setOpenPicker('podcastCategory')}
                  aria-haspopup="listbox"
                >
                  <span>{podcastCategory}</span>
                  <ChevronDown size={15} />
                </button>
              </div>
            )}

            <div className="cs-field">
              <label>Region</label>
              <button
                type="button"
                className="cs-input cs-select-trigger"
                onClick={() => setOpenPicker('country')}
                aria-haspopup="listbox"
              >
                <span>{country}</span>
                <ChevronDown size={15} />
              </button>
            </div>
          </div>

          {/* Optional Collapsible Lyrics / Show Notes */}
          <div className="cs-accordion">
            <button type="button" className="cs-accordion-btn" onClick={() => setShowLyrics((open) => !open)}>
              <span>{kind === 'podcast' ? 'Episode Transcript / Notes (optional)' : 'Synced or Plain Lyrics (optional)'}</span>
              <ChevronDown size={16} className={showLyrics ? 'open' : ''} />
            </button>
            {showLyrics && (
              <textarea
                className="cs-textarea"
                rows={5}
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                placeholder={kind === 'podcast' ? 'Paste key takeaways or transcript...' : '[00:12.00] First sung line\n[00:18.50] Second sung line...'}
              />
            )}
          </div>

          {error && <p className="cs-error" role="alert">{error}</p>}

          <div className="cs-submit-row">
            <button type="submit" className="zv-play-btn">
              <Disc3 size={16} /> {kind === 'podcast' ? 'Publish Episode' : 'Publish Release'}
            </button>
          </div>
        </div>
      </form>

      {/* Published Catalog */}
      <section className="cs-catalog">
        <div className="cs-catalog-head">
          <h2>Your Releases ({customTracks.length})</h2>
          {customTracks.length > 0 && (
            <button type="button" className="zv-refresh-link" onClick={() => onPlayCollection(customTracks)}>
              Play all
            </button>
          )}
        </div>

        {customTracks.length > 0 ? (
          <div className="zv-list" role="list">
            {customTracks.map((t, idx) => {
              const active = current?.id === t.id && isPlaying
              return (
                <div key={t.id} role="listitem" className={`zv-track ${current?.id === t.id ? 'is-current' : ''}`}>
                  <button type="button" className="zv-track-main" onClick={() => onPlayTrack(t)}>
                    <span className="zv-track-idx">
                      {active ? <Pause size={14} fill="currentColor" /> : String(idx + 1).padStart(2, '0')}
                    </span>
                    <img className="zv-track-cover" src={t.cover} onError={coverFallback} alt="" />
                    <span className="zv-track-info">
                      <strong>{t.title}</strong>
                      <small>{t.artist} · {t.subgenre || t.genre} · {t.country}</small>
                    </span>
                  </button>
                  <span className="zv-track-dur">{t.duration}</span>
                  <button
                    type="button"
                    className="zv-icon-btn"
                    onClick={() => onRemoveTrack(t.id)}
                    aria-label={`Remove ${t.title}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="cs-empty">
            <Play size={18} />
            <span>Your published songs and podcast episodes will appear here.</span>
          </div>
        )}
      </section>
      {openPicker && (
        <div
          className="zs2-picker-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpenPicker(null)}
        >
          <div className="zs2-picker-sheet" onClick={(e) => e.stopPropagation()}>
            <span className="zs2-picker-handle" aria-hidden="true" />
            <div className="zs2-picker-head">
              <div>
                <strong>
                  {openPicker === 'genre'
                    ? 'Choose Genre'
                    : openPicker === 'subgenre'
                      ? 'Choose Style'
                      : openPicker === 'podcastCategory'
                        ? 'Podcast Category'
                        : 'Select Region'}
                </strong>
                <small>Zite Creator Studio</small>
              </div>
              <button
                type="button"
                className="zs2-picker-close"
                onClick={() => setOpenPicker(null)}
                aria-label="Close picker"
              >
                <X size={16} />
              </button>
            </div>
            <div className="zs2-picker-list" role="listbox">
              {openPicker === 'genre' && genres.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="option"
                  aria-selected={genreId === g.id}
                  className={`zs2-picker-opt ${genreId === g.id ? 'selected' : ''}`}
                  onClick={() => {
                    setGenreId(g.id)
                    setSubgenre(g.subgenres[0]?.name ?? g.name)
                    setOpenPicker(null)
                  }}
                >
                  <span className="zs2-picker-label">{g.name}</span>
                  <span className="zs2-picker-radio" aria-hidden="true"><i /></span>
                </button>
              ))}
              {openPicker === 'subgenre' && selectedGenre.subgenres.map((sg) => (
                <button
                  key={sg.id}
                  type="button"
                  role="option"
                  aria-selected={subgenre === sg.name}
                  className={`zs2-picker-opt ${subgenre === sg.name ? 'selected' : ''}`}
                  onClick={() => {
                    setSubgenre(sg.name)
                    setOpenPicker(null)
                  }}
                >
                  <span className="zs2-picker-label">{sg.name}</span>
                  <span className="zs2-picker-radio" aria-hidden="true"><i /></span>
                </button>
              ))}
              {openPicker === 'podcastCategory' && PODCAST_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="option"
                  aria-selected={podcastCategory === cat}
                  className={`zs2-picker-opt ${podcastCategory === cat ? 'selected' : ''}`}
                  onClick={() => {
                    setPodcastCategory(cat)
                    setOpenPicker(null)
                  }}
                >
                  <span className="zs2-picker-label">{cat}</span>
                  <span className="zs2-picker-radio" aria-hidden="true"><i /></span>
                </button>
              ))}
              {openPicker === 'country' && REGIONS.map((region) => (
                <button
                  key={region}
                  type="button"
                  role="option"
                  aria-selected={country === region}
                  className={`zs2-picker-opt ${country === region ? 'selected' : ''}`}
                  onClick={() => {
                    setCountry(region)
                    setOpenPicker(null)
                  }}
                >
                  <span className="zs2-picker-label">{region}</span>
                  <span className="zs2-picker-radio" aria-hidden="true"><i /></span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
