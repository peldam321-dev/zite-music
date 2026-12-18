import { useEffect, useState, type RefObject } from 'react'
import type { Track } from '../data/tracks'
import { getLyricsForTrack } from './service'
import { findActiveLineIndex, findActiveWordIndex } from './syncEngine'
import type { LyricsPayload } from './types'

export type LyricsSyncState = {
  payload: LyricsPayload | null
  loading: boolean
  /** Exact live `<audio>.currentTime` in seconds. */
  currentTime: number
  /** Active line index in `payload.syncedLines`, or -1. */
  activeLineIndex: number
  /** Active word index inside the active line (when word-level LRC exists), or -1. */
  activeWordIndex: number
  /** Retry fetching lyrics after a temporary provider/network error. */
  retry: () => void
}

/**
 * Real-time lyrics synchronization hook bound directly to the `<audio>` element.
 * - Uses `requestAnimationFrame` ONLY while playing to read `audio.currentTime` at 60fps.
 * - Immediately updates on `seeked`, `timeupdate`, `play`, and `pause` DOM events.
 * - Never simulates progress with artificial timers.
 * - Cancels stale lookups cleanly when the listener skips tracks.
 */
export function useLyricsSync({
  track,
  audioRef,
  isPlaying,
  fallbackProgress,
  actualDuration,
  savedCustomLyrics,
  enabled = true,
}: {
  track: Track | null
  audioRef: RefObject<HTMLAudioElement | null>
  isPlaying: boolean
  fallbackProgress: number
  actualDuration?: number
  savedCustomLyrics?: string
  enabled?: boolean
}): LyricsSyncState {
  const [loadedKey, setLoadedKey] = useState<string>('')
  const [payload, setPayload] = useState<LyricsPayload | null>(null)
  const [liveTime, setLiveTime] = useState<number>(fallbackProgress)
  const [retryToken, setRetryToken] = useState(0)

  const requestKey = track ? `${track.id}:${track.audio}:${savedCustomLyrics ?? track.lyrics ?? ''}:${retryToken}` : ''

  // Fetch lyrics whenever the playing track or its saved lyrics change.
  useEffect(() => {
    if (!track || !enabled) return
    const controller = new AbortController()
    const key = `${track.id}:${track.audio}:${savedCustomLyrics ?? track.lyrics ?? ''}:${retryToken}`

    void getLyricsForTrack(track, {
      savedCustomLyrics,
      actualDuration,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return
        setPayload(res)
        setLoadedKey(key)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (controller.signal.aborted) return
        setPayload({
          kind: 'temporary-error',
          syncedLines: [],
          hasWordSync: false,
          plainLines: [],
          provider: 'none',
          errorReason: 'Lyrics provider temporarily unreachable.',
        })
        setLoadedKey(key)
      })

    return () => controller.abort()
  }, [track, savedCustomLyrics, actualDuration, enabled, retryToken])

  // Bind directly to the real `<audio>` element's clock (no artificial timers).
  useEffect(() => {
    if (!enabled || !track) return
    const audio = audioRef.current
    if (!audio) return

    let rafId = 0

    const syncFromAudio = () => {
      if (Number.isFinite(audio.currentTime)) {
        setLiveTime(audio.currentTime)
      }
    }

    const tick = () => {
      syncFromAudio()
      if (!audio.paused && !audio.ended) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
    }

    const startLoop = () => {
      syncFromAudio()
      if (!rafId && !audio.paused && !audio.ended) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      syncFromAudio()
    }

    audio.addEventListener('play', startLoop)
    audio.addEventListener('playing', startLoop)
    audio.addEventListener('pause', stopLoop)
    audio.addEventListener('ended', stopLoop)
    audio.addEventListener('seeked', syncFromAudio)
    audio.addEventListener('timeupdate', syncFromAudio)

    if (isPlaying && !audio.paused) {
      startLoop()
    } else {
      syncFromAudio()
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      audio.removeEventListener('play', startLoop)
      audio.removeEventListener('playing', startLoop)
      audio.removeEventListener('pause', stopLoop)
      audio.removeEventListener('ended', stopLoop)
      audio.removeEventListener('seeked', syncFromAudio)
      audio.removeEventListener('timeupdate', syncFromAudio)
    }
  }, [audioRef, isPlaying, track, enabled])

  const isCurrentPayload = Boolean(track && loadedKey === requestKey)
  const effectivePayload = isCurrentPayload ? payload : null
  const loading = Boolean(track && enabled && !isCurrentPayload)
  const currentTime = Number.isFinite(liveTime) ? liveTime : fallbackProgress

  const syncedLines = effectivePayload?.kind === 'synced' ? effectivePayload.syncedLines : []
  const activeLineIndex = syncedLines.length > 0 ? findActiveLineIndex(syncedLines, currentTime) : -1
  const activeWords = activeLineIndex >= 0 ? syncedLines[activeLineIndex]?.words : undefined
  const activeWordIndex = activeWords ? findActiveWordIndex(activeWords, currentTime) : -1

  return {
    payload: effectivePayload,
    loading,
    currentTime,
    activeLineIndex,
    activeWordIndex,
    retry: () => setRetryToken((count) => count + 1),
  }
}
