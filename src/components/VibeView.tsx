import { useEffect, useMemo, useState, type FormEvent, type SyntheticEvent } from 'react'
import { AudioLines, Heart, ListPlus, Pause, Play, RefreshCw, Search, Shuffle, ThumbsDown, X } from 'lucide-react'
import { moods, tracksForMood } from '../data/catalog'
import type { Track } from '../data/tracks'
import { interpretVibePrompt, parseVibePromptLocally } from '../vibe/interpreter'
import { rankVibeRecommendations } from '../vibe/recommender'
import { readVibeState, recordVibeFeedback, recordVibeSession, type LocalVibeState } from '../vibe/store'
import { VIBE_MOODS, type VibeEnergy, type VibeMoodId, type VibePreferences } from '../vibe/types'

const MOOD_IMAGES: Record<VibeMoodId, string> = {
  worship: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=320&q=80',
  energetic: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=320&q=80',
  motivated: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=320&q=80',
  happy: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=320&q=80',
  relaxed: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=320&q=80',
  romantic: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=320&q=80',
  heartbroken: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=320&q=80',
  reflective: 'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=320&q=80',
  focus: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=320&q=80',
  nostalgic: 'https://images.unsplash.com/photo-1461784121038-f088ca1e7714?auto=format&fit=crop&w=320&q=80',
  inspirational: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=320&q=80',
  celebration: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=320&q=80',
}

const ENERGY_FILTERS: Array<{ id: VibeEnergy; label: string }> = [
  { id: 'unknown', label: 'Balanced' },
  { id: 'low', label: 'Mellow' },
  { id: 'medium', label: 'Steady' },
  { id: 'high', label: 'High Energy' },
]

const REGION_FILTERS = [
  { id: 'unknown', label: 'All Sounds' },
  { id: 'Nigeria', label: 'Nigeria First' },
  { id: 'gospel', label: 'Gospel Only' },
  { id: 'Global', label: 'Global Mix' },
] as const

type Props = {
  userId: string
  current: Track | null
  isPlaying: boolean
  liked: number[]
  recentIds: number[]
  allTracks: Track[]
  onPlayTrack: (track: Track) => void
  onPlayCollection: (tracks: Track[]) => void
  onToggleLike: (track: Track) => void
  onAddToQueue: (track: Track) => void
  onOpenMoodDiscover: (moodId: string) => void
  onOpenArtist?: (artistName: string) => void
  coverFallback: (event: SyntheticEvent<HTMLImageElement>) => void
}

export default function VibeView({
  userId,
  current,
  isPlaying,
  liked,
  recentIds,
  allTracks,
  onPlayTrack,
  onPlayCollection,
  onToggleLike,
  onAddToQueue,
  onOpenMoodDiscover,
  onOpenArtist,
  coverFallback,
}: Props) {
  const [selectedMood, setSelectedMood] = useState<VibeMoodId>('worship')
  const [energy, setEnergy] = useState<VibeEnergy>('unknown')
  const [regionFilter, setRegionFilter] = useState<(typeof REGION_FILTERS)[number]['id']>('unknown')
  const [prompt, setPrompt] = useState('')
  const [aiResult, setAiResult] = useState<{ prompt: string; prefs: VibePreferences } | null>(null)
  const [seed, setSeed] = useState(0)
  const [stationInput, setStationInput] = useState('')
  const [stationQuery, setStationQuery] = useState('')
  const [stationAiResult, setStationAiResult] = useState<{ query: string; prefs: VibePreferences } | null>(null)
  const [stationSeed, setStationSeed] = useState(0)
  const [vibeState, setVibeState] = useState<LocalVibeState>(() => readVibeState(userId))

  const activeMoodDef = VIBE_MOODS.find((m) => m.id === selectedMood) ?? VIBE_MOODS[0]
  const trimmedPrompt = prompt.trim()
  const aiPrefs = trimmedPrompt && aiResult?.prompt === trimmedPrompt ? aiResult.prefs : null
  const interpreting = Boolean(trimmedPrompt && aiResult?.prompt !== trimmedPrompt)

  const trimmedStationQuery = stationQuery.trim()
  const stationAiPrefs = trimmedStationQuery && stationAiResult?.query === trimmedStationQuery ? stationAiResult.prefs : null
  const stationLoading = Boolean(trimmedStationQuery && stationAiResult?.query !== trimmedStationQuery)

  // Interpret natural-language requests via OpenAI -> Gemini -> local parser (debounced & abort-safe)
  useEffect(() => {
    if (!trimmedPrompt) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void interpretVibePrompt(trimmedPrompt, controller.signal)
        .then((prefs) => {
          if (controller.signal.aborted) return
          setAiResult({ prompt: trimmedPrompt, prefs })
        })
        .catch(() => {
          if (controller.signal.aborted) return
          setAiResult({ prompt: trimmedPrompt, prefs: parseVibePromptLocally(trimmedPrompt) })
        })
    }, 450)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [trimmedPrompt])

  // Dedicated Mood Station Gemini interpretation (independent from Zite Vibe above)
  useEffect(() => {
    if (!trimmedStationQuery) return

    const controller = new AbortController()
    void interpretVibePrompt(trimmedStationQuery, controller.signal)
      .then((prefs) => {
        if (controller.signal.aborted) return
        setStationAiResult({ query: trimmedStationQuery, prefs })
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setStationAiResult({ query: trimmedStationQuery, prefs: parseVibePromptLocally(trimmedStationQuery) })
      })

    return () => {
      controller.abort()
    }
  }, [trimmedStationQuery])

  // Real catalog artwork thumbnails for each of the 12 moods
  const moodCovers = useMemo(() => {
    const map: Record<string, string> = {}
    const emptySignals = {
      likedIds: liked,
      recentIds: [],
      skippedIds: [],
      replayedIds: [],
      dismissedIds: [],
      previousMoods: [],
      previouslyRecommendedIds: [],
    }
    for (const def of VIBE_MOODS) {
      const sample = rankVibeRecommendations({
        catalog: allTracks,
        preferences: {
          mood: [def.id],
          genre: [],
          region: 'unknown',
          energy: def.defaultEnergy,
          language: 'unknown',
          lyricThemes: def.themes,
          gospelOnly: def.id === 'worship',
          source: 'local',
        },
        signals: emptySignals,
        limit: 1,
        seed: 0,
      })
      map[def.id] = sample[0]?.track.cover || allTracks[0]?.cover || ''
    }
    return map
  }, [allTracks, liked])

  // Active structured preferences (either AI-interpreted prompt or selected mood + studio filters)
  const activePreferences = useMemo<VibePreferences>(() => {
    if (prompt.trim()) {
      return aiPrefs ?? parseVibePromptLocally(prompt)
    }
    return {
      mood: [selectedMood],
      genre: [],
      region: regionFilter === 'gospel' ? 'unknown' : regionFilter,
      energy: energy === 'unknown' ? activeMoodDef.defaultEnergy : energy,
      language: 'unknown',
      lyricThemes: activeMoodDef.themes,
      gospelOnly: regionFilter === 'gospel' || selectedMood === 'worship',
      source: 'local',
    }
  }, [activeMoodDef, aiPrefs, energy, prompt, regionFilter, selectedMood])

  const ranked = useMemo(
    () =>
      rankVibeRecommendations({
        catalog: allTracks,
        preferences: activePreferences,
        signals: {
          likedIds: liked,
          recentIds,
          skippedIds: vibeState.skippedIds,
          replayedIds: vibeState.replayedIds,
          dismissedIds: vibeState.dismissedIds,
          previousMoods: vibeState.previousMoods,
          previouslyRecommendedIds: seed > 0 ? vibeState.previouslyRecommendedIds : [],
        },
        limit: 16,
        seed,
      }),
    [activePreferences, allTracks, liked, recentIds, seed, vibeState],
  )

  const tracksList = useMemo(() => ranked.map((r) => r.track), [ranked])
  const heroTracks = tracksList.slice(0, 4)
  const leadCover = heroTracks[0]?.cover || allTracks[0]?.cover || ''

  const handlePlayFromVibe = (track: Track) => {
    const nextState = recordVibeFeedback(userId, track.id, 'played', activePreferences.mood[0])
    setVibeState(nextState)
    recordVibeSession(userId, prompt.trim() || activeMoodDef.label, activePreferences, tracksList.map((t) => t.id))
    onPlayTrack(track)
  }

  const handleDismiss = (trackId: number) => {
    const nextState = recordVibeFeedback(userId, trackId, 'dismissed', activePreferences.mood[0])
    setVibeState(nextState)
  }

  const handleLike = (track: Track) => {
    if (!liked.includes(track.id)) {
      const nextState = recordVibeFeedback(userId, track.id, 'liked', activePreferences.mood[0])
      setVibeState(nextState)
    }
    onToggleLike(track)
  }

  const activeTags = [
    ...activePreferences.genre,
    ...(activePreferences.region !== 'unknown' ? [activePreferences.region] : []),
    ...(activePreferences.energy !== 'unknown' ? [`${activePreferences.energy} energy`] : []),
    ...(activePreferences.language !== 'unknown' ? [activePreferences.language] : []),
  ].slice(0, 4)

  const stationPreferences = useMemo<VibePreferences | null>(() => {
    if (!trimmedStationQuery) return null
    return stationAiPrefs ?? parseVibePromptLocally(trimmedStationQuery)
  }, [stationAiPrefs, trimmedStationQuery])

  const stationTracks = useMemo(() => {
    if (!stationPreferences) return []
    return rankVibeRecommendations({
      catalog: allTracks,
      preferences: stationPreferences,
      signals: {
        likedIds: liked,
        recentIds,
        skippedIds: vibeState.skippedIds,
        replayedIds: vibeState.replayedIds,
        dismissedIds: vibeState.dismissedIds,
        previousMoods: vibeState.previousMoods,
        previouslyRecommendedIds: [],
      },
      limit: 10,
      seed: stationSeed + 17,
    }).map((r) => r.track)
  }, [allTracks, liked, recentIds, stationPreferences, stationSeed, vibeState])

  const stationTags = useMemo(() => {
    if (!stationPreferences) return []
    return [
      ...stationPreferences.genre,
      ...(stationPreferences.region !== 'unknown' ? [stationPreferences.region] : []),
      ...(stationPreferences.energy !== 'unknown' ? [`${stationPreferences.energy} energy`] : []),
      ...(stationPreferences.language !== 'unknown' ? [stationPreferences.language] : []),
    ].slice(0, 4)
  }, [stationPreferences])

  const handleStationSearch = (event: FormEvent) => {
    event.preventDefault()
    const clean = stationInput.trim()
    if (!clean) return
    setStationQuery(clean)
    setStationSeed((s) => s + 1)
  }

  const handlePlayFromStation = (track: Track) => {
    if (stationPreferences) {
      const nextState = recordVibeFeedback(userId, track.id, 'played', stationPreferences.mood[0])
      setVibeState(nextState)
      recordVibeSession(userId, trimmedStationQuery, stationPreferences, stationTracks.map((t) => t.id))
    }
    onPlayTrack(track)
  }

  return (
    <section className="zv-page" aria-label="Zite Vibe">
      {/* Editorial Hero Stage */}
      <header className="zv-hero" style={{ '--zv-accent': activeMoodDef.accent } as React.CSSProperties}>
        {leadCover && <img className="zv-hero-bg" src={leadCover} onError={coverFallback} alt="" aria-hidden="true" />}
        <div className="zv-hero-scrim" aria-hidden="true" />

        <div className="zv-hero-body">
          <div className="zv-hero-collage" aria-hidden="true">
            {heroTracks.map((t) => (
              <img key={t.id} src={t.cover} onError={coverFallback} alt="" loading="lazy" />
            ))}
          </div>

          <div className="zv-hero-copy">
            <span className="zv-eyebrow">
              <AudioLines size={13} /> ZITE VIBE · {interpreting ? 'TUNING MIX…' : 'PERSONAL MIX'}
            </span>
            <h1>{prompt.trim() ? prompt.trim() : activeMoodDef.label}</h1>
            <p>
              {activeTags.length > 0 ? activeTags.join(' · ') : activeMoodDef.subtitle} — {tracksList.length} playable tracks.
            </p>

            <div className="zv-hero-actions">
              <button
                type="button"
                className="zv-play-btn"
                onClick={() => {
                  recordVibeSession(userId, prompt.trim() || activeMoodDef.label, activePreferences, tracksList.map((t) => t.id))
                  onPlayCollection(tracksList)
                }}
                disabled={tracksList.length === 0}
              >
                <Play size={16} fill="currentColor" /> Play Vibe
              </button>
              <button
                type="button"
                className="zv-ghost-btn"
                onClick={() => setSeed((s) => s + 5)}
              >
                <RefreshCw size={14} /> Refresh Mix
              </button>
            </div>
          </div>
        </div>

        {/* Natural-language Vibe Search Bar */}
        <div className="zv-prompt">
          <Search size={16} />
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='Describe your vibe — e.g. "Nigerian Afrobeats that make me feel motivated and energetic"'
            aria-label="Describe your vibe"
          />
          {prompt && (
            <button type="button" className="zv-prompt-clear" onClick={() => setPrompt('')} aria-label="Clear vibe search">
              <X size={15} />
            </button>
          )}
        </div>
      </header>

      {/* 12 Core Moods + Studio Filters */}
      <section className="zv-block">
        <div className="zv-block-head">
          <h2>Choose a Vibe</h2>
          <div className="zv-filters" role="group" aria-label="Tune mix">
            {ENERGY_FILTERS.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`zv-pill ${energy === item.id ? 'active' : ''}`}
                onClick={() => { setPrompt(''); setEnergy(item.id) }}
              >
                {item.label}
              </button>
            ))}
            <span className="zv-filter-sep" aria-hidden="true" />
            {REGION_FILTERS.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`zv-pill ${regionFilter === item.id ? 'active' : ''}`}
                onClick={() => { setPrompt(''); setRegionFilter(item.id) }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="zv-moments">
          {VIBE_MOODS.map((card) => {
            const active = !prompt.trim() && selectedMood === card.id
            return (
              <button
                type="button"
                key={card.id}
                className={`zv-moment-card ${active ? 'active' : ''}`}
                style={{ '--card-tint': card.accent } as React.CSSProperties}
                onClick={() => {
                  setPrompt('')
                  setSelectedMood(card.id)
                }}
              >
                <span className="zv-moment-art">
                  <img
                    src={MOOD_IMAGES[card.id] || moodCovers[card.id]}
                    onError={(e) => {
                      const fallback = moodCovers[card.id]
                      if (fallback && e.currentTarget.src !== fallback) {
                        e.currentTarget.src = fallback
                      } else {
                        coverFallback(e)
                      }
                    }}
                    alt={card.label}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <span className="zv-moment-copy">
                  <strong>{card.label}</strong>
                  <small>{card.subtitle}</small>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Live Ranked Soundtrack */}
      <section className="zv-block">
        <div className="zv-block-head">
          <h2>Your Vibe Queue</h2>
          <button type="button" className="zv-refresh-link" onClick={() => setSeed((s) => s + 5)}>
            <Shuffle size={13} /> Shuffle selection
          </button>
        </div>

        <div className="zv-list" role="list">
          {tracksList.map((track, idx) => {
            const isCurrent = current?.id === track.id
            const isLiked = liked.includes(track.id)
            return (
              <div key={track.id} role="listitem" className={`zv-track ${isCurrent ? 'is-current' : ''}`}>
                <button
                  type="button"
                  className="zv-track-main"
                  onClick={() => handlePlayFromVibe(track)}
                >
                  <span className="zv-track-idx">
                    {isCurrent && isPlaying ? <Pause size={14} fill="currentColor" /> : String(idx + 1).padStart(2, '0')}
                  </span>
                  <img className="zv-track-cover" src={track.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                  <span className="zv-track-info">
                    <strong>{track.title}</strong>
                    <small><span className="artist-link" role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onOpenArtist?.(track.artist) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onOpenArtist?.(track.artist) } }}>{track.artist}</span> · {track.genre || track.mood}</small>
                  </span>
                </button>
                <span className="zv-track-dur">{track.duration}</span>
                <div className="zv-track-actions">
                  <button
                    type="button"
                    className={`zv-icon-btn ${isLiked ? 'liked' : ''}`}
                    onClick={() => handleLike(track)}
                    aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                  >
                    <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    className="zv-icon-btn"
                    onClick={() => onAddToQueue(track)}
                    aria-label={`Add ${track.title} to queue`}
                  >
                    <ListPlus size={16} />
                  </button>
                  <button
                    type="button"
                    className="zv-icon-btn"
                    onClick={() => handleDismiss(track.id)}
                    aria-label={`Suggest less like ${track.title}`}
                    title="Not my vibe"
                  >
                    <ThumbsDown size={14} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Curated Editorial Stations */}
      <section className="zv-block">
        <div className="zv-block-head">
          <h2>Mood Stations</h2>
        </div>
        <div className="zv-stations">
          {moods.map((mood) => {
            const sample = tracksForMood(mood.id)[0]
            return (
              <button
                type="button"
                key={mood.id}
                className="zv-station"
                onClick={() => onOpenMoodDiscover(mood.id)}
              >
                <span className="zv-station-copy">
                  <strong>{mood.name}</strong>
                  <small>{mood.blurb}</small>
                </span>
                {sample && (
                  <img className="zv-station-art" src={sample.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                )}
              </button>
            )
          })}
        </div>

        {/* Luxury Mood Search Bar under Mood Stations (powered server-side by Gemini) */}
        <form className="zv-station-search" onSubmit={handleStationSearch} role="search" aria-label="Search music by mood">
          <Search size={17} className="zv-station-search-ico" />
          <input
            value={stationInput}
            onChange={(e) => setStationInput(e.target.value)}
            placeholder="Describe a mood station — e.g. slow midnight worship, joyful Nigerian praise, calm chill..."
            aria-label="Describe a mood station"
          />
          {(stationInput || stationQuery) && (
            <button
              type="button"
              className="zv-prompt-clear"
              onClick={() => {
                setStationInput('')
                setStationQuery('')
              }}
              aria-label="Clear mood station search"
            >
              <X size={15} />
            </button>
          )}
          <button type="submit" className="zv-station-search-btn" disabled={!stationInput.trim() || stationLoading}>
            {stationLoading ? 'Tuning…' : 'Search'}
          </button>
        </form>

        {/* Independent Mood Station Results (stays in place — never jumps back to Vibe) */}
        {trimmedStationQuery && (
          <div className="zv-station-results" aria-live="polite">
            <div className="zv-station-results-head">
              <div className="zv-station-results-copy">
                <span className="zv-station-results-eyebrow">
                  <AudioLines size={12} /> {stationLoading ? 'TUNING MOOD STATION…' : 'CUSTOM MOOD STATION'}
                </span>
                <h3>{trimmedStationQuery}</h3>
                <p>
                  {stationTags.length > 0 ? stationTags.join(' · ') : 'Matched by mood, tempo & lyrics'} · {stationTracks.length} tracks
                </p>
              </div>
              <div className="zv-station-results-actions">
                <button
                  type="button"
                  className="zv-station-play-btn"
                  disabled={stationTracks.length === 0}
                  onClick={() => {
                    if (stationPreferences) {
                      recordVibeSession(userId, trimmedStationQuery, stationPreferences, stationTracks.map((t) => t.id))
                    }
                    onPlayCollection(stationTracks)
                  }}
                >
                  <Play size={14} fill="currentColor" /> Play Station
                </button>
                <button
                  type="button"
                  className="zv-icon-btn"
                  onClick={() => setStationSeed((s) => s + 5)}
                  aria-label="Refresh mood station"
                  title="Refresh station"
                >
                  <RefreshCw size={15} />
                </button>
                <button
                  type="button"
                  className="zv-icon-btn"
                  onClick={() => {
                    setStationInput('')
                    setStationQuery('')
                  }}
                  aria-label="Close mood station results"
                  title="Close"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="zv-list" role="list">
              {stationTracks.map((track, idx) => {
                const isCurrent = current?.id === track.id
                const isLiked = liked.includes(track.id)
                return (
                  <div key={track.id} role="listitem" className={`zv-track ${isCurrent ? 'is-current' : ''}`}>
                    <button
                      type="button"
                      className="zv-track-main"
                      onClick={() => handlePlayFromStation(track)}
                    >
                      <span className="zv-track-idx">
                        {isCurrent && isPlaying ? <Pause size={14} fill="currentColor" /> : String(idx + 1).padStart(2, '0')}
                      </span>
                      <img className="zv-track-cover" src={track.cover} onError={coverFallback} alt="" loading="lazy" decoding="async" />
                      <span className="zv-track-info">
                        <strong>{track.title}</strong>
                        <small>
                          <span
                            className="artist-link"
                            role="button"
                            tabIndex={0}
                            onClick={(e) => { e.stopPropagation(); onOpenArtist?.(track.artist) }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                e.stopPropagation()
                                onOpenArtist?.(track.artist)
                              }
                            }}
                          >
                            {track.artist}
                          </span>{' '}
                          · {track.genre || track.mood}
                        </small>
                      </span>
                    </button>
                    <span className="zv-track-dur">{track.duration}</span>
                    <div className="zv-track-actions">
                      <button
                        type="button"
                        className={`zv-icon-btn ${isLiked ? 'liked' : ''}`}
                        onClick={() => handleLike(track)}
                        aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                      >
                        <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        className="zv-icon-btn"
                        onClick={() => onAddToQueue(track)}
                        aria-label={`Add ${track.title} to queue`}
                      >
                        <ListPlus size={16} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </section>
    </section>
  )
}
