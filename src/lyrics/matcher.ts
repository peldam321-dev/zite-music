/**
 * Intelligent Song Metadata Matcher
 *
 * Never matches songs on title alone. Normalizes and scores:
 * - Track title (core title + version qualifiers like acoustic/live/remix)
 * - Primary artist + featured artists (ft./feat./x/&/,)
 * - Album name (ignoring internal catalogue tags like "Audius · ...")
 * - Track duration (seconds)
 * - ISRC when available (exact recording identity)
 */

export type NormalizedTrackIdentity = {
  coreTitle: string
  versionTag: string | null
  primaryArtist: string
  featuredArtists: string[]
  allArtists: string[]
  album: string | null
  durationSeconds: number
  isrc: string | null
}

export type CandidateMetadata = {
  title?: string | null
  artist?: string | null
  album?: string | null
  durationSeconds?: number | null
  isrc?: string | null
}

export type MatchResult = {
  accepted: boolean
  confidence: number
  reason: string
  durationDeltaSeconds: number | null
}

const CATALOG_ALBUM_NOISE = /^(audius|zite|community uploads|single|unknown album)\b/i
const VERSION_QUALIFIER_RE = /\(([^)]*(?:remix|live|acoustic|instrumental|unplugged|sped up|slowed|radio edit|deluxe|dub|version)[^)]*)\)/i

export function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractArtists(rawArtist: string, rawTitle?: string): { primary: string; featured: string[] } {
  const featured: string[] = []

  // Extract featured artists embedded in title: "(ft. Neon Adejo)" or "feat. Wizkid"
  if (rawTitle) {
    const parenFeat = rawTitle.match(/\((?:feat\.?|ft\.?|featuring)\s+([^)]+)\)/i)
    if (parenFeat?.[1]) {
      featured.push(...splitArtistNames(parenFeat[1]))
    }
    const inlineFeat = rawTitle.match(/\b(?:feat\.?|ft\.?|featuring)\s+([^()[\]-]+)/i)
    if (inlineFeat?.[1] && !parenFeat) {
      featured.push(...splitArtistNames(inlineFeat[1]))
    }
  }

  const artistParts = splitArtistNames(rawArtist)
  const primary = artistParts[0] || ''
  for (const extra of artistParts.slice(1)) {
    if (extra && !featured.includes(extra)) featured.push(extra)
  }

  return {
    primary,
    featured: [...new Set(featured.filter((name) => name && name !== primary))],
  }
}

function splitArtistNames(raw: string): string[] {
  return raw
    .split(/\s*(?:feat\.?|ft\.?|featuring|&|,|\bx\b|\bwith\b|\/)\s*/i)
    .map((part) => normalizeText(part))
    .filter(Boolean)
}

export function extractCoreTitle(rawTitle: string): { coreTitle: string; versionTag: string | null } {
  const versionMatch = rawTitle.match(VERSION_QUALIFIER_RE)
  const versionTag = versionMatch?.[1] ? normalizeText(versionMatch[1]) : null

  const cleaned = rawTitle
    .replace(/\((?:official|lyric|lyrics|audio|video|visualizer|music video|hq|hd|feat\.?|ft\.?|featuring)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\b(?:feat\.?|ft\.?|featuring)\s+[^()[\]-]+$/i, '')
    .replace(/\s*[-–|]\s*(?:official|lyric|audio|video|visualizer).*$/i, '')
    .replace(VERSION_QUALIFIER_RE, '')

  return {
    coreTitle: normalizeText(cleaned),
    versionTag,
  }
}

export function normalizeTrackIdentity(input: {
  title: string
  artist: string
  album?: string
  durationSeconds?: number
  isrc?: string
}): NormalizedTrackIdentity {
  const { coreTitle, versionTag } = extractCoreTitle(input.title || '')
  const { primary, featured } = extractArtists(input.artist || '', input.title || '')
  const rawAlbum = (input.album || '').trim()
  const album = rawAlbum && !CATALOG_ALBUM_NOISE.test(rawAlbum) ? normalizeText(rawAlbum) : null
  const isrc = input.isrc ? input.isrc.trim().toUpperCase() : null

  return {
    coreTitle,
    versionTag,
    primaryArtist: primary,
    featuredArtists: featured,
    allArtists: [primary, ...featured].filter(Boolean),
    album,
    durationSeconds: Math.max(0, Math.round(input.durationSeconds ?? 0)),
    isrc,
  }
}

function tokenOverlapScore(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  const tokensA = new Set(a.split(' ').filter(Boolean))
  const tokensB = new Set(b.split(' ').filter(Boolean))
  if (tokensA.size === 0 || tokensB.size === 0) return 0
  let overlap = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap += 1
  }
  return (2 * overlap) / (tokensA.size + tokensB.size)
}

/**
 * Score a candidate lyrics record against the target track identity.
 * Rejects conflicting artist/title identities and large duration mismatches.
 */
export function matchTrackMetadata(target: NormalizedTrackIdentity, candidate: CandidateMetadata): MatchResult {
  // 1. Exact ISRC match is authoritative
  if (target.isrc && candidate.isrc && target.isrc === candidate.isrc.trim().toUpperCase()) {
    const delta =
      target.durationSeconds > 0 && typeof candidate.durationSeconds === 'number'
        ? Math.abs(candidate.durationSeconds - target.durationSeconds)
        : null
    return {
      accepted: true,
      confidence: 1.0,
      reason: 'Exact ISRC match',
      durationDeltaSeconds: delta,
    }
  }

  const candTitle = extractCoreTitle(candidate.title || '')
  const candArtists = extractArtists(candidate.artist || '', candidate.title || '')
  const candAllArtists = [candArtists.primary, ...candArtists.featured].filter(Boolean)

  // 2. Hard title check
  const titleScore = tokenOverlapScore(target.coreTitle, candTitle.coreTitle)
  if (titleScore < 0.72) {
    return {
      accepted: false,
      confidence: titleScore * 0.4,
      reason: `Title mismatch ("${candTitle.coreTitle}" vs "${target.coreTitle}")`,
      durationDeltaSeconds: null,
    }
  }

  // 3. Hard artist check (primary artist must match strongly, or appear in candidate artists)
  let artistScore = 0
  if (target.primaryArtist && candArtists.primary) {
    artistScore = tokenOverlapScore(target.primaryArtist, candArtists.primary)
  }
  if (artistScore < 0.75) {
    // Check if primary artist appears among candidate artists (e.g. swapped duet billing)
    const crossBest = candAllArtists.reduce(
      (best, candName) => Math.max(best, tokenOverlapScore(target.primaryArtist, candName)),
      0,
    )
    artistScore = Math.max(artistScore, crossBest * 0.92)
  }

  if (artistScore < 0.72) {
    return {
      accepted: false,
      confidence: artistScore * 0.4,
      reason: `Artist conflict ("${candArtists.primary}" vs "${target.primaryArtist}")`,
      durationDeltaSeconds: null,
    }
  }

  // 4. Version conflict check (e.g., rejecting "acoustic" or "sped up" when target is studio original)
  if (target.versionTag !== candTitle.versionTag && (target.versionTag || candTitle.versionTag)) {
    const vTag = candTitle.versionTag || target.versionTag || ''
    if (/sped up|slowed|instrumental|remix|karaoke/i.test(vTag)) {
      return {
        accepted: false,
        confidence: 0.35,
        reason: `Version conflict (${candTitle.versionTag || 'original'} vs ${target.versionTag || 'original'})`,
        durationDeltaSeconds: null,
      }
    }
  }

  // 5. Duration check (crucial to prevent wrong-version/wrong-recording matches like Omemma 4:56 vs 7:05)
  let durationScore = 0.7
  let durationDelta: number | null = null
  if (target.durationSeconds > 0 && typeof candidate.durationSeconds === 'number' && candidate.durationSeconds > 0) {
    durationDelta = Math.abs(Math.round(candidate.durationSeconds) - target.durationSeconds)
    if (durationDelta > 8) {
      return {
        accepted: false,
        confidence: 0.42,
        reason: `Duration mismatch (${Math.round(candidate.durationSeconds)}s vs ${target.durationSeconds}s, Δ${durationDelta}s)`,
        durationDeltaSeconds: durationDelta,
      }
    }
    durationScore = durationDelta <= 2 ? 1.0 : durationDelta <= 4 ? 0.92 : 0.78
  }

  // 6. Featured artist & album bonus
  let featuredScore = 0.85
  if (target.featuredArtists.length > 0 && candArtists.featured.length > 0) {
    const matched = target.featuredArtists.filter((feat) =>
      candAllArtists.some((cand) => tokenOverlapScore(feat, cand) >= 0.75),
    ).length
    featuredScore = matched > 0 ? 1.0 : 0.75
  }

  let albumScore = 0.85
  if (target.album && candidate.album) {
    const normCandAlbum = normalizeText(candidate.album)
    albumScore = normCandAlbum ? Math.max(0.6, tokenOverlapScore(target.album, normCandAlbum)) : 0.85
  }

  // Weighted confidence score
  const confidence = Number(
    (
      titleScore * 0.34 +
      artistScore * 0.34 +
      durationScore * 0.2 +
      featuredScore * 0.06 +
      albumScore * 0.06
    ).toFixed(3),
  )

  return {
    accepted: confidence >= 0.78,
    confidence,
    reason: confidence >= 0.78 ? 'Verified metadata match' : `Low match confidence (${confidence})`,
    durationDeltaSeconds: durationDelta,
  }
}
