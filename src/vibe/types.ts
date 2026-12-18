export type VibeMoodId =
  | 'happy'
  | 'relaxed'
  | 'motivated'
  | 'romantic'
  | 'heartbroken'
  | 'reflective'
  | 'energetic'
  | 'worship'
  | 'focus'
  | 'nostalgic'
  | 'inspirational'
  | 'celebration'

export type VibeEnergy = 'low' | 'medium' | 'high' | 'unknown'

export type LyricTheme =
  | 'love'
  | 'heartbreak'
  | 'hope'
  | 'motivation'
  | 'gratitude'
  | 'worship'
  | 'celebration'
  | 'reflection'

export type VibePreferences = {
  mood: VibeMoodId[]
  genre: string[]
  region: string | 'unknown'
  energy: VibeEnergy
  language: string | 'unknown'
  lyricThemes: LyricTheme[]
  gospelOnly?: boolean
  suggestedArtists?: string[]
  keywords?: string[]
  source: 'openai' | 'gemini' | 'local'
  rawPrompt?: string
}

export type TrackIntelligence = {
  trackId: number
  genre: string
  subgenre: string | 'unknown'
  artist: string
  region: string | 'unknown'
  country: string | 'unknown'
  language: string | 'unknown'
  lyricThemes: LyricTheme[] | 'unknown'
  emotionalTone: VibeMoodId[] | 'unknown'
  tempoBpm: number | 'unknown'
  energy: number | 'unknown' // 0..1
  acousticness: number | 'unknown' // 0..1
  instrumentalness: number | 'unknown' // 0..1
  isrc: string | 'unknown'
  musicbrainzId: string | 'unknown'
  source: 'catalog' | 'enriched'
}

export type VibeScoringWeights = {
  mood: number // default 0.30
  userPreferences: number // default 0.25
  genreAndArtist: number // default 0.20
  tempoAndEnergy: number // default 0.15
  discoveryAndVariety: number // default 0.10
}

export const DEFAULT_VIBE_WEIGHTS: VibeScoringWeights = {
  mood: 0.3,
  userPreferences: 0.25,
  genreAndArtist: 0.2,
  tempoAndEnergy: 0.15,
  discoveryAndVariety: 0.1,
}

export type VibeFeedbackAction = 'played' | 'replayed' | 'skipped' | 'liked' | 'dismissed'

export type VibeFeedbackEvent = {
  id: string
  trackId: number
  action: VibeFeedbackAction
  mood?: VibeMoodId
  timestamp: number
}

export type VibeUserSignals = {
  likedIds: number[]
  recentIds: number[]
  skippedIds: number[]
  replayedIds: number[]
  dismissedIds: number[]
  previousMoods: VibeMoodId[]
  previouslyRecommendedIds: number[]
}

export type VibeSessionRecord = {
  id: string
  prompt: string
  preferences: VibePreferences
  recommendedTrackIds: number[]
  createdAt: number
}

export type VibeMoodDefinition = {
  id: VibeMoodId
  label: string
  subtitle: string
  accent: string
  defaultEnergy: VibeEnergy
  themes: LyricTheme[]
}

export const VIBE_MOODS: VibeMoodDefinition[] = [
  { id: 'relaxed', label: 'Relaxed', subtitle: 'Soft acoustic & mellow soul', accent: '#185c6b', defaultEnergy: 'low', themes: ['reflection', 'gratitude'] },
  { id: 'romantic', label: 'Romantic', subtitle: 'Warm R&B & smooth grooves', accent: '#6b2358', defaultEnergy: 'low', themes: ['love'] },
  { id: 'reflective', label: 'Reflective', subtitle: 'Quiet, thoughtful & deep', accent: '#2f3d56', defaultEnergy: 'low', themes: ['reflection', 'hope'] },
  { id: 'worship', label: 'Worship', subtitle: 'Praise, choir & devotion', accent: '#1a6b3c', defaultEnergy: 'medium', themes: ['worship', 'gratitude', 'hope'] },
  { id: 'energetic', label: 'Energetic', subtitle: 'Afrobeats, bounce & heat', accent: '#c95c16', defaultEnergy: 'high', themes: ['celebration', 'motivation'] },
  { id: 'motivated', label: 'Motivated', subtitle: 'Driven & unstoppable', accent: '#1c7c48', defaultEnergy: 'high', themes: ['motivation', 'hope'] },
  { id: 'happy', label: 'Happy', subtitle: 'Bright hooks & feel-good', accent: '#8c6b14', defaultEnergy: 'high', themes: ['celebration', 'gratitude'] },
  { id: 'heartbroken', label: 'Heartbroken', subtitle: 'Raw, honest & soulful', accent: '#3d2859', defaultEnergy: 'low', themes: ['heartbreak', 'reflection'] },
  { id: 'focus', label: 'Focus', subtitle: 'Steady flow for deep work', accent: '#234c3a', defaultEnergy: 'medium', themes: ['reflection'] },
  { id: 'nostalgic', label: 'Nostalgic', subtitle: 'Highlife, soul & classics', accent: '#6e2d2d', defaultEnergy: 'medium', themes: ['reflection', 'love'] },
  { id: 'inspirational', label: 'Inspirational', subtitle: 'Lifting spirits & faith', accent: '#166b5c', defaultEnergy: 'medium', themes: ['hope', 'motivation', 'gratitude'] },
  { id: 'celebration', label: 'Celebration', subtitle: 'Party, joy & victory', accent: '#b54a18', defaultEnergy: 'high', themes: ['celebration', 'gratitude'] },
]
