import { useMemo, useState, type SyntheticEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Plus, Search } from 'lucide-react'
import { getArtistPhoto } from '../data/artistPhotos'
import { loadLibraryExtras, saveLibraryExtras } from '../data/libraryStore'
import type { Track } from '../data/tracks'
import { ZiteMark, ZiteWordmark } from './ZiteBrand'

export type TasteProfile = {
  completed: boolean
  genres: string[]
  otherGenre: string
  artists: string[]
}

const GENRE_CHOICES = [
  { id: 'Afrobeats', label: 'Afrobeats', tag: 'Naija & Africa', img: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=480&q=80' },
  { id: 'Gospel', label: 'Gospel & Worship', tag: 'Praise & Worship', img: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=480&q=80' },
  { id: 'Amapiano', label: 'Amapiano', tag: 'Log drum & groove', img: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=480&q=80' },
  { id: 'Afropop', label: 'Afropop', tag: 'Melodic hits', img: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=480&q=80' },
  { id: 'Yoruba Praise', label: 'Yoruba Praise', tag: 'Church & Fuji', img: 'https://images.unsplash.com/photo-1507838153414-b4b713384a76?auto=format&fit=crop&w=480&q=80' },
  { id: 'Hip-Hop/Rap', label: 'Hip-Hop & Rap', tag: 'Street & Global', img: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=480&q=80' },
  { id: 'R&B/Soul', label: 'R&B & Soul', tag: 'Smooth & chill', img: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=480&q=80' },
  { id: 'Highlife', label: 'Highlife', tag: 'Classic African', img: 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?auto=format&fit=crop&w=480&q=80' },
  { id: 'Pop', label: 'Pop & Global', tag: 'World charts', img: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=480&q=80' },
  { id: 'Podcast', label: 'Podcasts', tag: 'Faith & Talk', img: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?auto=format&fit=crop&w=480&q=80' },
] as const

const STORAGE_PREFIX = 'zite.taste.v1.'

export function loadTasteProfile(userId: string): TasteProfile {
  if (typeof window === 'undefined') {
    return { completed: false, genres: [], otherGenre: '', artists: [] }
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`)
    if (!raw) return { completed: false, genres: [], otherGenre: '', artists: [] }
    const parsed = JSON.parse(raw) as Partial<TasteProfile>
    return {
      completed: Boolean(parsed.completed),
      genres: Array.isArray(parsed.genres) ? parsed.genres : [],
      otherGenre: typeof parsed.otherGenre === 'string' ? parsed.otherGenre : '',
      artists: Array.isArray(parsed.artists) ? parsed.artists : [],
    }
  } catch {
    return { completed: false, genres: [], otherGenre: '', artists: [] }
  }
}

export function saveTasteProfile(userId: string, taste: TasteProfile): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(taste))
  } catch {
    // ignore storage errors
  }
}

/** Scores a track against the listener's onboarding taste preferences. */
export function scoreTrackForTaste(track: Track, taste: TasteProfile): number {
  if (taste.genres.length === 0 && taste.artists.length === 0 && !taste.otherGenre.trim()) return 0
  let score = 0
  const artistLower = track.artist.toLowerCase()
  const blob = `${track.category} ${track.genre || ''} ${track.subgenre || ''} ${track.mood || ''}`.toLowerCase()

  if (taste.artists.some((a) => artistLower.includes(a.toLowerCase()))) score += 50
  for (const g of taste.genres) {
    const gl = g.toLowerCase()
    if (gl === 'gospel' && track.category === 'Gospel') score += 32
    else if (gl === 'yoruba praise' && (blob.includes('yoruba') || blob.includes('church praise') || track.category === 'Gospel')) score += 28
    else if (blob.includes(gl)) score += 26
  }
  const other = taste.otherGenre.trim().toLowerCase()
  if (other && (blob.includes(other) || artistLower.includes(other) || track.title.toLowerCase().includes(other))) {
    score += 24
  }
  return score
}

type Props = {
  userId: string
  userName: string
  allTracks: Track[]
  onFinish: (taste: TasteProfile) => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

export default function TasteOnboarding({
  userId,
  userName,
  allTracks,
  onFinish,
  coverFallback,
}: Props) {
  const [step, setStep] = useState<1 | 2>(1)
  const [selectedGenres, setSelectedGenres] = useState<string[]>([])
  const [showOther, setShowOther] = useState(false)
  const [otherGenre, setOtherGenre] = useState('')
  const [selectedArtists, setSelectedArtists] = useState<string[]>([])
  const [artistQuery, setArtistQuery] = useState('')

  const toggleGenre = (id: string) => {
    setSelectedGenres((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]))
  }

  const toggleArtist = (name: string) => {
    setSelectedArtists((prev) => (prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name]))
  }

  // Build artist list prioritized by the genres picked in Step 1, using real official portrait photos
  const candidateArtists = useMemo(() => {
    const map = new Map<string, { name: string; cover: string; score: number }>()
    for (const t of allTracks) {
      if (t.genre === 'Podcast') continue
      const name = t.artist.trim()
      if (!name || name.length < 2) continue
      const blob = `${t.category} ${t.genre || ''} ${t.subgenre || ''} ${t.mood || ''}`.toLowerCase()
      let score = Math.min(12, Math.log10((t.plays ?? 200) + 10) * 2.5)
      if (selectedGenres.length > 0) {
        for (const g of selectedGenres) {
          const gl = g.toLowerCase()
          if (gl === 'gospel' && t.category === 'Gospel') score += 40
          else if (gl === 'yoruba praise' && (blob.includes('yoruba') || blob.includes('praise'))) score += 36
          else if (blob.includes(gl)) score += 32
        }
      }
      const existing = map.get(name)
      if (!existing || score > existing.score) {
        map.set(name, { name, cover: getArtistPhoto(name, t.cover), score })
      }
    }
    const list = [...map.values()].sort((a, b) => b.score - a.score)
    const q = artistQuery.trim().toLowerCase()
    return (q ? list.filter((a) => a.name.toLowerCase().includes(q)) : list).slice(0, 24)
  }, [allTracks, selectedGenres, artistQuery])

  const complete = (skipped = false) => {
    const taste: TasteProfile = skipped
      ? { completed: true, genres: [], otherGenre: '', artists: [] }
      : {
          completed: true,
          genres: selectedGenres,
          otherGenre: showOther ? otherGenre.trim() : '',
          artists: selectedArtists,
        }

    saveTasteProfile(userId, taste)

    // Auto-follow chosen artists so they appear pinned in Your Library immediately
    if (!skipped && selectedArtists.length > 0) {
      const extras = loadLibraryExtras(userId)
      const merged = [...new Set([...selectedArtists, ...extras.followedArtists])]
      saveLibraryExtras(userId, { ...extras, followedArtists: merged })
    }

    onFinish(taste)
  }

  const firstName = (userName || '').trim().split(/\s+/)[0] || 'there'

  return (
    <div className="ob-backdrop" role="dialog" aria-modal="true" aria-label="Personalize your Zite music">
      <div className="ob-card">
        <div className="ob-progress" aria-hidden="true">
          <span className="ob-progress-seg is-filled" />
          <span className={`ob-progress-seg ${step === 2 ? 'is-filled' : ''}`} />
        </div>

        <header className="ob-top">
          <div className="ob-brand">
            <ZiteMark className="ob-mark" />
            <ZiteWordmark className="ob-wordmark" />
          </div>
          <button type="button" className="ob-skip" onClick={() => complete(true)}>
            Skip
          </button>
        </header>

        {step === 1 ? (
          <>
            <div className="ob-head">
              <span className="ob-kicker">Welcome, {firstName}</span>
              <h1>What do you love listening to?</h1>
              <p>Pick a few genres so Zite tunes your Home feed and Vibe.</p>
            </div>

            <div className="ob-genre-grid" role="group" aria-label="Choose your favorite genres">
              {GENRE_CHOICES.map((g) => {
                const active = selectedGenres.includes(g.id)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`ob-genre-tile ${active ? 'active' : ''}`}
                    onClick={() => toggleGenre(g.id)}
                  >
                    <img src={g.img} onError={coverFallback} alt="" loading="lazy" decoding="async" aria-hidden="true" />
                    <span className="ob-genre-scrim" aria-hidden="true" />
                    {active && (
                      <span className="ob-tile-check" aria-hidden="true">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                    <span className="ob-genre-copy">
                      <strong>{g.label}</strong>
                      <small>{g.tag}</small>
                    </span>
                  </button>
                )
              })}

              <button
                type="button"
                className={`ob-other-row ${showOther ? 'active' : ''}`}
                onClick={() => setShowOther((open) => !open)}
              >
                <span className="ob-other-ico" aria-hidden="true">
                  {showOther ? <Check size={14} strokeWidth={2.8} /> : <Plus size={15} />}
                </span>
                <span className="ob-other-copy">
                  <strong>Other</strong>
                  <small>Add your own genre or style (optional)</small>
                </span>
              </button>
            </div>

            {showOther && (
              <div className="ob-other-wrap">
                <input
                  className="ob-other-input"
                  value={otherGenre}
                  onChange={(e) => setOtherGenre(e.target.value)}
                  placeholder="e.g. Fuji, Jazz, Reggae, Classical, Choral..."
                  aria-label="Other music genre"
                  autoFocus
                />
              </div>
            )}

            <footer className="ob-foot ob-foot-single">
              <button
                type="button"
                className="ob-primary-btn"
                onClick={() => setStep(2)}
              >
                <span>
                  {selectedGenres.length > 0 ? `Continue (${selectedGenres.length})` : 'Continue'}
                </span>
                <ArrowRight size={16} />
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="ob-head">
              <span className="ob-kicker">Personalize your library</span>
              <h1>Choose artists you like</h1>
              <p>Select favorites to follow them and build your personal mix.</p>
            </div>

            <div className="ob-search">
              <Search size={15} />
              <input
                value={artistQuery}
                onChange={(e) => setArtistQuery(e.target.value)}
                placeholder="Search artists..."
                aria-label="Search artists"
              />
            </div>

            <div className="ob-artist-grid" role="group" aria-label="Choose artists you like">
              {candidateArtists.map((artist) => {
                const active = selectedArtists.includes(artist.name)
                return (
                  <button
                    key={artist.name}
                    type="button"
                    className={`ob-artist-card ${active ? 'active' : ''}`}
                    onClick={() => toggleArtist(artist.name)}
                  >
                    <span className="ob-artist-ring">
                      <img src={artist.cover} onError={coverFallback} alt={artist.name} loading="lazy" decoding="async" />
                      {active && (
                        <span className="ob-artist-badge" aria-hidden="true">
                          <Check size={13} strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <strong>{artist.name}</strong>
                  </button>
                )
              })}
            </div>

            <footer className="ob-foot">
              <button type="button" className="ob-back-btn" onClick={() => setStep(1)}>
                <ArrowLeft size={15} /> Back
              </button>
              <button
                type="button"
                className="ob-primary-btn"
                onClick={() => complete(false)}
              >
                <span>
                  {selectedArtists.length > 0 ? `Start Listening (${selectedArtists.length})` : 'Start Listening'}
                </span>
                <ArrowRight size={16} />
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
