import type { Track } from '../data/tracks'
import { buildTrackIntelligence } from './features'
import {
  DEFAULT_VIBE_WEIGHTS,
  VIBE_MOODS,
  type TrackIntelligence,
  type VibeEnergy,
  type VibePreferences,
  type VibeScoringWeights,
  type VibeUserSignals,
} from './types'

export type ScoredRecommendation = {
  track: Track
  score: number
  intelligence: TrackIntelligence
  breakdown: {
    mood: number
    userPreferences: number
    genreAndArtist: number
    tempoAndEnergy: number
    discoveryAndVariety: number
  }
}

function parseDurationSeconds(duration?: string): number {
  if (!duration) return 0
  const parts = duration.split(':').map((p) => Number(p.trim()))
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return parts[0] * 60 + parts[1]
  }
  return 0
}

/**
 * Ensures ZITE Vibe ONLY recommends real, full-length, playable songs:
 * - Valid audio stream URL
 * - Excludes 30-second previews (`itunes.apple.com`) and podcasts
 * - Excludes short snippets (< 75 seconds)
 * - Excludes legacy vintage `archive.org` sides so mixes stay modern and crisp
 */
export function isPlayableTrack(track: Track): boolean {
  if (!track || typeof track.audio !== 'string') return false
  const audio = track.audio.trim()
  if (audio.length <= 8) return false
  if (/audio-ssl\.itunes\.apple\.com/i.test(audio)) return false
  if (/archive\.org/i.test(audio)) return false
  if ((track.genre || '').toLowerCase() === 'podcast') return false
  const secs = parseDurationSeconds(track.duration)
  if (secs > 0 && secs < 75) return false
  return true
}

function energyTargetValue(energy: VibeEnergy): number | null {
  if (energy === 'low') return 0.25
  if (energy === 'medium') return 0.52
  if (energy === 'high') return 0.82
  return null
}

function deterministicJitter(trackId: number, seed: number): number {
  const x = Math.sin(trackId * 12.9898 + seed * 78.233) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Lightweight, configurable ZITE Vibe recommendation ranking engine.
 *
 * Default weights:
 * - Mood relevance: 30%
 * - User preferences (likes, replays, skips, past moods): 25%
 * - Genre & artist relevance: 20%
 * - Tempo & energy: 15%
 * - Discovery & variety (anti-repetition): 10%
 */
export function rankVibeRecommendations({
  catalog,
  preferences,
  signals,
  weights = DEFAULT_VIBE_WEIGHTS,
  limit = 16,
  seed = 0,
  cachedFeatures,
}: {
  catalog: Track[]
  preferences: VibePreferences
  signals: VibeUserSignals
  weights?: VibeScoringWeights
  limit?: number
  seed?: number
  cachedFeatures?: Map<number, TrackIntelligence>
}): ScoredRecommendation[] {
  const playable = catalog.filter(isPlayableTrack)
  if (playable.length === 0) return []

  const likedSet = new Set(signals.likedIds)
  const recentSet = new Set(signals.recentIds)
  const skippedSet = new Set(signals.skippedIds)
  const replayedSet = new Set(signals.replayedIds)
  const dismissedSet = new Set(signals.dismissedIds)
  const prevRecSet = new Set(signals.previouslyRecommendedIds)

  // Derive user's favourite artists and genres from liked & replayed tracks
  const favArtists = new Set<string>()
  const favGenres = new Set<string>()
  for (const track of playable) {
    if (likedSet.has(track.id) || replayedSet.has(track.id)) {
      favArtists.add(track.artist.toLowerCase())
      if (track.genre) favGenres.add(track.genre.toLowerCase())
    }
  }

  // Resolve target themes & energy from selected moods + preferences
  const targetThemes = new Set(preferences.lyricThemes)
  let targetEnergy = energyTargetValue(preferences.energy)
  for (const moodId of preferences.mood) {
    const def = VIBE_MOODS.find((m) => m.id === moodId)
    if (def) {
      def.themes.forEach((t) => targetThemes.add(t))
      if (targetEnergy === null) targetEnergy = energyTargetValue(def.defaultEnergy)
    }
  }

  const wantedGenres = preferences.genre.map((g) => g.toLowerCase())
  const wantedRegion = preferences.region !== 'unknown' ? preferences.region.toLowerCase() : null
  const wantedLanguage = preferences.language !== 'unknown' ? preferences.language.toLowerCase() : null

  const scored: ScoredRecommendation[] = []

  for (const track of playable) {
    // Never recommend tracks the listener explicitly dismissed
    if (dismissedSet.has(track.id)) continue

    // Respect explicit Gospel-only requests
    if (preferences.gospelOnly && track.category !== 'Gospel') continue

    const intel = buildTrackIntelligence(track, cachedFeatures?.get(track.id))

    // 1. Mood relevance (0..1) — combines emotional tone AND lyric themes (never lyrics alone)
    let moodScore = 0.25
    if (preferences.mood.length > 0) {
      let toneHits = 0
      if (intel.emotionalTone !== 'unknown') {
        for (const m of preferences.mood) {
          if (intel.emotionalTone.includes(m)) toneHits += 1
        }
      }
      let themeHits = 0
      if (intel.lyricThemes !== 'unknown' && targetThemes.size > 0) {
        for (const t of intel.lyricThemes) {
          if (targetThemes.has(t)) themeHits += 1
        }
      }
      const tonePart = Math.min(1, toneHits / Math.max(1, preferences.mood.length))
      const themePart = intel.lyricThemes !== 'unknown' ? Math.min(1, themeHits / Math.max(1, targetThemes.size)) : tonePart
      moodScore = tonePart * 0.72 + themePart * 0.28
    }

    // 2. User preferences (0..1) — rewards likes, replays, favourite artists; penalizes skips
    let prefScore = 0.45
    if (likedSet.has(track.id)) prefScore += 0.32
    if (replayedSet.has(track.id)) prefScore += 0.25
    if (favArtists.has(track.artist.toLowerCase())) prefScore += 0.18
    if (track.genre && favGenres.has(track.genre.toLowerCase())) prefScore += 0.1
    if (skippedSet.has(track.id)) prefScore -= 0.45
    prefScore = Math.max(0, Math.min(1, prefScore))

    // 3. Genre, artist, region & language relevance (0..1)
    let genreScore = 0.45
    const trackMeta = `${track.genre ?? ''} ${track.subgenre ?? ''} ${track.mood} ${track.category} ${track.title}`.toLowerCase()
    if (wantedGenres.length > 0) {
      const matchedGenre = wantedGenres.some((g) => trackMeta.includes(g))
      genreScore = matchedGenre ? 1.0 : 0.15
    }
    if (wantedRegion) {
      const country = (track.country || '').toLowerCase()
      const region = (track.region || '').toLowerCase()
      if (wantedRegion === 'nigeria') {
        genreScore = country === 'nigeria' ? Math.min(1, genreScore + 0.35) : genreScore * 0.55
      } else if (wantedRegion === 'africa') {
        genreScore = region === 'africa' ? Math.min(1, genreScore + 0.3) : genreScore * 0.6
      } else if (wantedRegion === 'global') {
        genreScore = region !== 'africa' ? Math.min(1, genreScore + 0.2) : genreScore * 0.85
      } else if (country.includes(wantedRegion) || region.includes(wantedRegion)) {
        genreScore = Math.min(1, genreScore + 0.3)
      }
    }
    if (wantedLanguage && intel.language !== 'unknown') {
      genreScore = intel.language.toLowerCase().includes(wantedLanguage)
        ? Math.min(1, genreScore + 0.25)
        : genreScore * 0.75
    }
    const suggestedArtists = (preferences.suggestedArtists || []).map((a) => a.toLowerCase())
    if (suggestedArtists.length > 0 && suggestedArtists.some((a) => track.artist.toLowerCase().includes(a))) {
      genreScore = Math.min(1, genreScore + 0.45)
    }
    const keywords = (preferences.keywords || []).map((k) => k.toLowerCase())
    if (keywords.length > 0 && keywords.some((k) => trackMeta.includes(k))) {
      genreScore = Math.min(1, genreScore + 0.2)
    }
    genreScore = Math.max(0, Math.min(1, genreScore))

    // 4. Tempo & energy relevance (0..1)
    let energyScore = 0.5
    if (targetEnergy !== null && intel.energy !== 'unknown') {
      energyScore = Math.max(0, 1 - Math.abs(intel.energy - targetEnergy) * 1.45)
    }

    // 5. Discovery & variety (0..1) — penalizes recently played & previously recommended tracks
    let varietyScore = 0.7 + deterministicJitter(track.id, seed) * 0.3
    if (prevRecSet.has(track.id)) varietyScore -= 0.45
    if (recentSet.has(track.id)) varietyScore -= 0.22
    varietyScore = Math.max(0, Math.min(1, varietyScore))

    const total =
      moodScore * weights.mood +
      prefScore * weights.userPreferences +
      genreScore * weights.genreAndArtist +
      energyScore * weights.tempoAndEnergy +
      varietyScore * weights.discoveryAndVariety

    scored.push({
      track,
      score: Number(total.toFixed(4)),
      intelligence: intel,
      breakdown: {
        mood: Number(moodScore.toFixed(2)),
        userPreferences: Number(prefScore.toFixed(2)),
        genreAndArtist: Number(genreScore.toFixed(2)),
        tempoAndEnergy: Number(energyScore.toFixed(2)),
        discoveryAndVariety: Number(varietyScore.toFixed(2)),
      },
    })
  }

  scored.sort((a, b) => b.score - a.score)

  // Diversity pass: cap at max 2 songs per artist in a single Vibe mix
  const artistCounts = new Map<string, number>()
  const finalPicks: ScoredRecommendation[] = []
  for (const item of scored) {
    const key = item.track.artist.toLowerCase()
    const count = artistCounts.get(key) ?? 0
    if (count >= 2) continue
    artistCounts.set(key, count + 1)
    finalPicks.push(item)
    if (finalPicks.length >= limit) break
  }

  return finalPicks
}
