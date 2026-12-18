import { useEffect, useState } from 'react'

/**
 * Time-based rotation for charts, trending rows and editorial shelves.
 *
 * Every list rotates on a fixed, deterministic clock. The same time window gives every
 * visitor the same order, and a new window brings a fresh order without random flicker.
 */
export const ROTATION_PERIODS = {
  /** Trending Now, Top 10 Trending: a new chart every hour. */
  trending: 60 * 60 * 1000,
  /** Top 10 Most Played, Top 10 Gospel: a new ranking every hour. */
  charts: 60 * 60 * 1000,
  /** Rising Sounds topics and every mood page: every 6 hours. */
  topics: 6 * 60 * 60 * 1000,
  moods: 6 * 60 * 60 * 1000,
  /** Home editorial shelves, Straight from Africa, Popular Artists: every day. */
  editorial: 24 * 60 * 60 * 1000,
} as const

export function rotationBucket(periodMs: number, now = Date.now()): number {
  return Math.floor(now / periodMs)
}

function hashString(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function unit(seed: string): number {
  return hashString(seed) / 4294967296
}

/**
 * Re-rank an already popularity-sorted pool for one time window.
 * The popular end stays near the top, but ranks swap and a few lower songs climb in.
 */
export function rotateRanked<T>(pool: T[], limit: number, key: string, bucket: number): T[] {
  if (pool.length <= 1) return pool.slice(0, limit)
  const scored = pool.map((item, index) => {
    const base = 1 - index / pool.length
    const jitter = unit(`${key}:${bucket}:${index}`)
    return { item, score: base * 0.72 + jitter * 0.28 }
  })
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, Math.min(limit, pool.length)).map((entry) => entry.item)
}

/** Pick a different, evenly varied set from a larger pool for one time window. */
export function rotateSelection<T>(pool: T[], limit: number, key: string, bucket: number): T[] {
  if (pool.length <= 1) return pool.slice(0, limit)
  return pool
    .map((item, index) => ({ item, order: unit(`${key}:${bucket}:${index}`) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, Math.min(limit, pool.length))
    .map((entry) => entry.item)
}

/** Returns the current rotation window and updates automatically when the next window starts. */
export function useRotationBucket(periodMs: number): number {
  const [bucket, setBucket] = useState(() => rotationBucket(periodMs))
  useEffect(() => {
    let timer = 0
    const schedule = () => {
      const wait = Math.max(1000, periodMs - (Date.now() % periodMs) + 500)
      timer = window.setTimeout(() => {
        setBucket(rotationBucket(periodMs))
        schedule()
      }, wait)
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [periodMs])
  return bucket
}
