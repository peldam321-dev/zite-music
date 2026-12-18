import type { LyricsLookupQuery, LyricsPayload } from './types'

const SESSION_CACHE_KEY = 'zite:lyrics-cache:v6'
const MAX_CACHE_ITEMS = 80

// Cache TTLs (ephemeral browser session only — never permanently persists unlicensed lyrics in a DB)
const VERIFIED_TTL_MS = 12 * 60 * 60 * 1000 // 12 hours
const STALE_AFTER_MS = 4 * 60 * 60 * 1000 // Background refresh after 4 hours
const UNAVAILABLE_TTL_MS = 10 * 60 * 1000 // 10 minutes

export type CachedLyricsRecord = {
  key: string
  trackId: number
  title: string
  artist: string
  album?: string
  isrc?: string
  durationSeconds: number
  provider: LyricsPayload['provider']
  format: LyricsPayload['kind']
  verified: boolean
  retrievedAt: number
  expiresAt: number
  payload: LyricsPayload
}

const memoryCache = new Map<string, CachedLyricsRecord>()

export function cacheKeyFor(query: LyricsLookupQuery): string {
  const idPart = query.isrc ? `isrc:${query.isrc.toUpperCase()}` : String(query.audioUrl || query.trackId)
  return `${idPart}::${Math.round(query.durationSeconds)}`
}

function readSessionStore(): Record<string, CachedLyricsRecord> {
  if (typeof sessionStorage === 'undefined') return {}
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, CachedLyricsRecord>) : {}
  } catch {
    return {}
  }
}

function writeSessionStore(store: Record<string, CachedLyricsRecord>): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(store))
  } catch {
    // Ignore quota errors
  }
}

export function readLyricsCache(query: LyricsLookupQuery): { record: CachedLyricsRecord; isStale: boolean } | null {
  const key = cacheKeyFor(query)
  const now = Date.now()

  let record = memoryCache.get(key)
  if (!record) {
    const store = readSessionStore()
    record = store[key]
    if (record) memoryCache.set(key, record)
  }

  if (!record) return null
  if (now > record.expiresAt) {
    memoryCache.delete(key)
    return null
  }

  const isStale = now - record.retrievedAt > STALE_AFTER_MS
  return { record, isStale }
}

export function writeLyricsCache(query: LyricsLookupQuery, payload: LyricsPayload): void {
  // Never cache temporary network/provider errors
  if (payload.kind === 'temporary-error') return

  const key = cacheKeyFor(query)
  const now = Date.now()
  const ttl = payload.kind === 'unavailable' ? UNAVAILABLE_TTL_MS : VERIFIED_TTL_MS

  const record: CachedLyricsRecord = {
    key,
    trackId: query.trackId,
    title: query.title,
    artist: query.artist,
    album: query.album,
    isrc: query.isrc,
    durationSeconds: Math.round(query.durationSeconds),
    provider: payload.provider,
    format: payload.kind,
    verified: payload.completeness === 'verified' || payload.completeness === 'instrumental',
    retrievedAt: now,
    expiresAt: now + ttl,
    payload: { ...payload, retrievedAt: now },
  }

  memoryCache.set(key, record)

  const store = readSessionStore()
  const keys = Object.keys(store)
  if (keys.length >= MAX_CACHE_ITEMS) {
    // Evict oldest entry
    keys.sort((a, b) => (store[a]?.retrievedAt ?? 0) - (store[b]?.retrievedAt ?? 0))
    delete store[keys[0]]
  }
  store[key] = record
  writeSessionStore(store)
}

export function clearLyricsCacheStore(): void {
  memoryCache.clear()
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(SESSION_CACHE_KEY)
    } catch {
      // Ignore storage errors
    }
  }
}
