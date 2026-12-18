import { readUserData, writeUserData } from '../auth'
import { supabase } from '../supabase'
import type { VibeFeedbackAction, VibeMoodId, VibePreferences } from './types'

export type LocalVibeState = {
  skippedIds: number[]
  replayedIds: number[]
  dismissedIds: number[]
  previousMoods: VibeMoodId[]
  previouslyRecommendedIds: number[]
}

const DEFAULT_LOCAL_STATE: LocalVibeState = {
  skippedIds: [],
  replayedIds: [],
  dismissedIds: [],
  previousMoods: [],
  previouslyRecommendedIds: [],
}

// Track whether Supabase vibe tables are reachable (avoids repeated 404s before SQL migration is run)
let supabaseVibeAvailable: boolean | null = null

export function readVibeState(userId: string): LocalVibeState {
  const saved = readUserData<Partial<LocalVibeState>>(userId, 'vibe-state', DEFAULT_LOCAL_STATE)
  return {
    skippedIds: Array.isArray(saved.skippedIds) ? saved.skippedIds : [],
    replayedIds: Array.isArray(saved.replayedIds) ? saved.replayedIds : [],
    dismissedIds: Array.isArray(saved.dismissedIds) ? saved.dismissedIds : [],
    previousMoods: Array.isArray(saved.previousMoods) ? saved.previousMoods : [],
    previouslyRecommendedIds: Array.isArray(saved.previouslyRecommendedIds) ? saved.previouslyRecommendedIds : [],
  }
}

export function saveVibeState(userId: string, state: LocalVibeState): void {
  writeUserData(userId, 'vibe-state', state)

  if (!supabase || supabaseVibeAvailable === false) return
  void supabase
    .from('vibe_profiles')
    .upsert(
      {
        user_id: userId,
        previous_moods: state.previousMoods.slice(0, 12),
        skipped_track_ids: state.skippedIds.slice(0, 60),
        replayed_track_ids: state.replayedIds.slice(0, 60),
        dismissed_track_ids: state.dismissedIds.slice(0, 60),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
    .then(({ error }) => {
      if (error && (error.code === '42P01' || error.message.includes('does not exist'))) {
        supabaseVibeAvailable = false
      } else if (!error) {
        supabaseVibeAvailable = true
      }
    })
}

export function recordVibeFeedback(
  userId: string,
  trackId: number,
  action: VibeFeedbackAction,
  mood?: VibeMoodId,
): LocalVibeState {
  const current = readVibeState(userId)
  const next: LocalVibeState = {
    ...current,
    skippedIds: [...current.skippedIds],
    replayedIds: [...current.replayedIds],
    dismissedIds: [...current.dismissedIds],
    previousMoods: mood ? [mood, ...current.previousMoods.filter((m) => m !== mood)].slice(0, 12) : current.previousMoods,
  }

  if (action === 'skipped') {
    next.skippedIds = [trackId, ...next.skippedIds.filter((id) => id !== trackId)].slice(0, 60)
  } else if (action === 'replayed' || action === 'liked') {
    next.replayedIds = [trackId, ...next.replayedIds.filter((id) => id !== trackId)].slice(0, 60)
    next.skippedIds = next.skippedIds.filter((id) => id !== trackId)
  } else if (action === 'dismissed') {
    next.dismissedIds = [trackId, ...next.dismissedIds.filter((id) => id !== trackId)].slice(0, 60)
  }

  saveVibeState(userId, next)

  if (supabase && supabaseVibeAvailable !== false) {
    void supabase
      .from('vibe_feedback')
      .insert({
        user_id: userId,
        track_id: trackId,
        action,
        mood: mood ?? null,
      })
      .then(({ error }) => {
        if (error && (error.code === '42P01' || error.message.includes('does not exist'))) {
          supabaseVibeAvailable = false
        }
      })
  }

  return next
}

export function recordVibeSession(
  userId: string,
  prompt: string,
  preferences: VibePreferences,
  recommendedTrackIds: number[],
): void {
  const current = readVibeState(userId)
  const mergedRecs = [...recommendedTrackIds, ...current.previouslyRecommendedIds.filter((id) => !recommendedTrackIds.includes(id))].slice(0, 48)
  const nextMoods = preferences.mood.length > 0
    ? [...preferences.mood, ...current.previousMoods.filter((m) => !preferences.mood.includes(m))].slice(0, 12)
    : current.previousMoods

  saveVibeState(userId, {
    ...current,
    previousMoods: nextMoods,
    previouslyRecommendedIds: mergedRecs,
  })

  if (supabase && supabaseVibeAvailable !== false) {
    void supabase
      .from('vibe_sessions')
      .insert({
        user_id: userId,
        prompt,
        preferences,
        recommended_track_ids: recommendedTrackIds,
      })
      .then(({ error }) => {
        if (error && (error.code === '42P01' || error.message.includes('does not exist'))) {
          supabaseVibeAvailable = false
        }
      })
  }
}
