import type { LyricLine, LyricWord } from './types'

/**
 * Small lookahead (in seconds) so lyric highlight transitions feel locked to the
 * vocal attack rather than visibly lagging behind the singer.
 */
const SYNC_LOOKAHEAD_SEC = 0.12

/**
 * Binary-search the active lyric line for a given audio playback position (`currentTime`).
 * Returns -1 when playback is before the first timestamped line.
 */
export function findActiveLineIndex(lines: readonly LyricLine[], currentTime: number): number {
  const len = lines.length
  if (len === 0 || !Number.isFinite(currentTime)) return -1

  const t = currentTime + SYNC_LOOKAHEAD_SEC
  if (t < lines[0].time) return -1
  if (t >= lines[len - 1].time) return len - 1

  let lo = 0
  let hi = len - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    if (lines[mid].time <= t) {
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return hi
}

/**
 * Binary-search the active word within a word-timestamped line.
 */
export function findActiveWordIndex(words: readonly LyricWord[] | undefined, currentTime: number): number {
  if (!words || words.length === 0 || !Number.isFinite(currentTime)) return -1

  const t = currentTime + SYNC_LOOKAHEAD_SEC
  if (t < words[0].time) return -1
  if (t >= words[words.length - 1].time) return words.length - 1

  let lo = 0
  let hi = words.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    if (words[mid].time <= t) {
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return hi
}
