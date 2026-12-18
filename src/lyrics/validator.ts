import type { CompletenessStatus, LyricsPayload } from './types'

export type CompletenessReport = {
  isComplete: boolean
  status: CompletenessStatus
  reason: string
  coverageRatio: number | null
  shouldFallbackToPlain: boolean
}

const TRUNCATION_RE = /(\[\.\.\.\]|…\s*$|lyrics\s+truncated|this\s+lyrics\s+is\s+not\s+for\s+commercial\s+use|only\s+available\s+for\s+licensed)/i

/**
 * Dedicated Lyrics Completeness Validator.
 *
 * Checks:
 * - Empty lyrics
 * - Truncation markers / teaser snippets (e.g. commercial 30% previews)
 * - Final timestamp consistency vs track duration (without falsely rejecting legitimate long intros/outros)
 * - Divergence between synced and plain lyrics when both are returned
 * - Explicit instrumental flag
 */
export function validateLyricsCompleteness(
  payload: LyricsPayload,
  trackDurationSeconds: number,
  companionPlainLines?: string[],
): CompletenessReport {
  if (payload.kind === 'instrumental') {
    return {
      isComplete: true,
      status: 'instrumental',
      reason: 'Explicitly marked instrumental',
      coverageRatio: 1,
      shouldFallbackToPlain: false,
    }
  }

  if (payload.kind === 'unavailable' || payload.kind === 'temporary-error') {
    return {
      isComplete: false,
      status: 'unverified',
      reason: 'No lyrics content',
      coverageRatio: 0,
      shouldFallbackToPlain: false,
    }
  }

  const lines = payload.kind === 'synced' ? payload.syncedLines.map((l) => l.text) : payload.plainLines
  const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean)

  if (nonEmptyLines.length === 0) {
    return {
      isComplete: false,
      status: 'partial',
      reason: 'Empty lyric lines',
      coverageRatio: 0,
      shouldFallbackToPlain: false,
    }
  }

  const joined = nonEmptyLines.join('\n')
  if (TRUNCATION_RE.test(joined)) {
    return {
      isComplete: false,
      status: 'partial',
      reason: 'Contains truncation or commercial preview marker',
      coverageRatio: null,
      shouldFallbackToPlain: payload.kind === 'synced',
    }
  }

  // Suspiciously tiny lyrics on a full-length song (>= 90s)
  if (trackDurationSeconds >= 90 && nonEmptyLines.length < 4) {
    return {
      isComplete: false,
      status: 'partial',
      reason: `Too few lines (${nonEmptyLines.length}) for a ${Math.round(trackDurationSeconds)}s track`,
      coverageRatio: null,
      shouldFallbackToPlain: payload.kind === 'synced',
    }
  }

  if (payload.kind === 'synced') {
    const synced = payload.syncedLines
    const firstTime = synced[0]?.time ?? 0
    const lastTime = synced[synced.length - 1]?.time ?? 0

    // Check divergence against companion plain lyrics if provided:
    // If synced stops halfway while plain has significantly more lines, prefer complete plain lyrics.
    if (companionPlainLines && companionPlainLines.length >= 8) {
      const cleanPlain = companionPlainLines.map((l) => l.trim()).filter(Boolean)
      if (cleanPlain.length > 0 && synced.length < cleanPlain.length * 0.55) {
        return {
          isComplete: false,
          status: 'partial',
          reason: `Synced lyrics (${synced.length} lines) appear incomplete compared to plain lyrics (${cleanPlain.length} lines)`,
          coverageRatio: synced.length / cleanPlain.length,
          shouldFallbackToPlain: true,
        }
      }
    }

    // Check final timestamp consistency vs track duration.
    // Allow generous instrumental intros/outros (up to 65s outro or 45% coverage on long worship/EDM tracks).
    if (trackDurationSeconds >= 90) {
      const coverage = lastTime / trackDurationSeconds
      const trailingGap = trackDurationSeconds - lastTime

      // Reject if timestamps stop before the halfway mark AND leave > 75s of unexplained silence
      // (unless vocals started very late, e.g. long instrumental intro > 40% of track).
      const hasLongIntro = firstTime > trackDurationSeconds * 0.35
      if (!hasLongIntro && coverage < 0.48 && trailingGap > 75) {
        return {
          isComplete: false,
          status: 'partial',
          reason: `Synced timestamps stop early at ${Math.round(lastTime)}s of ${Math.round(trackDurationSeconds)}s (${Math.round(coverage * 100)}%)`,
          coverageRatio: Number(coverage.toFixed(2)),
          shouldFallbackToPlain: true,
        }
      }

      // Reject if timestamps exceed track duration by > 15s (wrong version/album cut)
      if (lastTime > trackDurationSeconds + 15) {
        return {
          isComplete: false,
          status: 'partial',
          reason: `Final timestamp (${Math.round(lastTime)}s) exceeds track duration (${Math.round(trackDurationSeconds)}s)`,
          coverageRatio: Number(coverage.toFixed(2)),
          shouldFallbackToPlain: true,
        }
      }

      return {
        isComplete: true,
        status: 'verified',
        reason: 'Verified complete synchronized lyrics',
        coverageRatio: Number(Math.min(1, coverage).toFixed(2)),
        shouldFallbackToPlain: false,
      }
    }
  }

  return {
    isComplete: true,
    status: 'verified',
    reason: payload.kind === 'synced' ? 'Verified synchronized lyrics' : 'Verified plain lyrics',
    coverageRatio: 1,
    shouldFallbackToPlain: false,
  }
}
