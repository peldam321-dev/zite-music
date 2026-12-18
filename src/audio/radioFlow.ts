import type { Track } from '../data/tracks'

const isPodcast = (track: Track): boolean =>
  track.genre === 'Podcast' || track.mood === 'Podcast' || track.subgenre === 'Podcast Episode'

/**
 * Builds a Spotify/Audiomack-style continuous radio flow of tracks closely related
 * to `seed` (matching Gospel/Secular, genre, subgenre, mood, country/region, and artist
 * while keeping variety high and avoiding recently played repeats).
 */
export function buildRelatedFlow(
  seed: Track,
  catalog: Track[],
  excludeIds: ReadonlySet<number>,
  limit = 15,
): Track[] {
  const seedIsPodcast = isPodcast(seed)
  const seedArtist = seed.artist.trim().toLowerCase()
  const seedGenre = (seed.genre || '').trim().toLowerCase()
  const seedSubgenre = (seed.subgenre || '').trim().toLowerCase()
  const seedMood = (seed.mood || '').trim().toLowerCase()
  const seedCountry = (seed.country || '').trim().toLowerCase()
  const seedRegion = (seed.region || '').trim().toLowerCase()

  const scored: Array<{ track: Track; score: number }> = []

  for (const candidate of catalog) {
    if (candidate.id === seed.id || excludeIds.has(candidate.id)) continue
    if (!candidate.audio) continue

    const candIsPodcast = isPodcast(candidate)
    if (seedIsPodcast !== candIsPodcast) continue

    let score = 0

    if (seedIsPodcast) {
      if (candidate.artist.trim().toLowerCase() === seedArtist) score += 35
      if (seedCountry && (candidate.country || '').trim().toLowerCase() === seedCountry) score += 20
      if (seedRegion && (candidate.region || '').trim().toLowerCase() === seedRegion) score += 12
    } else {
      // Keep Gospel in Gospel flow and Secular in Secular flow
      if (candidate.category === seed.category) score += 52
      else score -= 40

      const candArtist = candidate.artist.trim().toLowerCase()
      const candGenre = (candidate.genre || '').trim().toLowerCase()
      const candSubgenre = (candidate.subgenre || '').trim().toLowerCase()
      const candMood = (candidate.mood || '').trim().toLowerCase()
      const candCountry = (candidate.country || '').trim().toLowerCase()
      const candRegion = (candidate.region || '').trim().toLowerCase()

      if (candArtist && candArtist === seedArtist) score += 24
      if (seedGenre && candGenre === seedGenre) score += 26
      if (seedSubgenre && candSubgenre === seedSubgenre) score += 16
      if (seedMood && candMood === seedMood) score += 20
      if (seedCountry && candCountry === seedCountry) score += 18
      else if (seedRegion && candRegion === seedRegion) score += 10
    }

    // Mild popularity lift + gentle jitter so flows feel fresh each session
    const plays = candidate.plays ?? 0
    score += Math.min(8, Math.log10(plays + 10) * 1.6)
    score += Math.random() * 6

    scored.push({ track: candidate, score })
  }

  scored.sort((a, b) => b.score - a.score)

  // Pick top matches while capping repeats of the same artist to keep the channel dynamic
  const flow: Track[] = []
  const artistCounts = new Map<string, number>()

  for (const { track } of scored) {
    if (flow.length >= limit) break
    const artistKey = track.artist.trim().toLowerCase()
    const count = artistCounts.get(artistKey) ?? 0
    const cap = artistKey === seedArtist ? 2 : 2
    if (count >= cap) continue
    artistCounts.set(artistKey, count + 1)
    flow.push(track)
  }

  // Fallback fill if catalog subset was small
  if (flow.length < limit) {
    const pickedIds = new Set(flow.map((t) => t.id))
    for (const { track } of scored) {
      if (flow.length >= limit) break
      if (pickedIds.has(track.id)) continue
      pickedIds.add(track.id)
      flow.push(track)
    }
  }

  return flow
}
