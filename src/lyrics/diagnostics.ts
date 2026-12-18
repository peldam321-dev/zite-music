import type { LyricsDiagnosticEntry } from './types'

const MAX_DIAGNOSTIC_ENTRIES = 120
const entries: LyricsDiagnosticEntry[] = []

declare global {
  interface Window {
    __ZITE_LYRICS_DIAGNOSTICS__?: {
      getAll: () => LyricsDiagnosticEntry[]
      getForTrack: (trackId: number) => LyricsDiagnosticEntry[]
      clear: () => void
    }
  }
}

/**
 * Record a developer diagnostic event (no credentials or private tokens are ever logged).
 */
export function recordLyricsDiagnostic(entry: Omit<LyricsDiagnosticEntry, 'timestamp'>): void {
  const full: LyricsDiagnosticEntry = {
    ...entry,
    timestamp: new Date().toISOString(),
  }
  entries.unshift(full)
  if (entries.length > MAX_DIAGNOSTIC_ENTRIES) {
    entries.length = MAX_DIAGNOSTIC_ENTRIES
  }
}

export function getLyricsDiagnostics(): LyricsDiagnosticEntry[] {
  return [...entries]
}

export function getLyricsDiagnosticsForTrack(trackId: number): LyricsDiagnosticEntry[] {
  return entries.filter((item) => item.trackId === trackId)
}

export function clearLyricsDiagnostics(): void {
  entries.length = 0
}

// Expose read-only inspection helper on window for developer debugging (never shown to end users).
if (typeof window !== 'undefined') {
  window.__ZITE_LYRICS_DIAGNOSTICS__ = {
    getAll: getLyricsDiagnostics,
    getForTrack: getLyricsDiagnosticsForTrack,
    clear: clearLyricsDiagnostics,
  }
}
