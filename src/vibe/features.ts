import type { Track } from '../data/tracks'
import type { LyricTheme, TrackIntelligence, VibeMoodId } from './types'

const featureCache = new Map<number, TrackIntelligence>()

const LYRIC_THEME_PATTERNS: Array<{ theme: LyricTheme; re: RegExp }> = [
  { theme: 'worship', re: /\b(hallelujah|jesus|lord|yahweh|praise|worship|omemma|ebenezer|hosanna|grace|alagbada|god)\b/i },
  { theme: 'gratitude', re: /\b(thank|grateful|blessed|goodness|faithful|mercy|favour)\b/i },
  { theme: 'love', re: /\b(love|heart|baby|romance|sweet|darling|kiss|forever|lover)\b/i },
  { theme: 'heartbreak', re: /\b(tears|broken|cry|lonely|pain|goodbye|unlove|hurt|alone)\b/i },
  { theme: 'motivation', re: /\b(ambition|rise|win|hustle|grind|champion|strong|focus|revolution|power)\b/i },
  { theme: 'hope', re: /\b(hope|light|shine|tomorrow|believe|faith|overcome|promise)\b/i },
  { theme: 'celebration', re: /\b(celebrate|dance|party|joy|smile|happy|victory|riddim|heat|bounce)\b/i },
  { theme: 'reflection', re: /\b(quiet|midnight|memory|yesterday|peace|calm|journey|soul|night)\b/i },
]

/**
 * Classifies themes ONLY from explicitly permitted/user-provided lyrics text.
 * Returns 'unknown' when no permitted lyrics are available.
 */
export function extractLyricThemes(permittedLyrics?: string): LyricTheme[] | 'unknown' {
  if (!permittedLyrics || !permittedLyrics.trim()) return 'unknown'
  const hits = LYRIC_THEME_PATTERNS.filter((p) => p.re.test(permittedLyrics)).map((p) => p.theme)
  return hits.length > 0 ? hits.slice(0, 3) : 'unknown'
}

/**
 * Infer conservative audio/emotional hints ONLY from verified catalog tags;
 * explicitly marks unmeasured audio features (like exact BPM, acousticness, language) as 'unknown'
 * until populated by Essentia / MusicBrainz background enrichment.
 */
export function buildTrackIntelligence(
  track: Track,
  cachedEnrichment?: Partial<TrackIntelligence> | null,
): TrackIntelligence {
  const existing = featureCache.get(track.id)
  if (existing && !cachedEnrichment) return existing

  const genreText = `${track.genre ?? ''} ${track.subgenre ?? ''} ${track.mood} ${track.category}`.toLowerCase()
  const tones: VibeMoodId[] = []

  if (track.category === 'Gospel' || /gospel|worship|praise|devotional|hymn|choir/i.test(genreText)) {
    tones.push('worship', 'inspirational')
    if (/praise|celebrate|joy|afrogospel|hallelujah/i.test(`${genreText} ${track.title}`)) {
      tones.push('celebration', 'happy')
    }
  }
  if (/afrobeats|amapiano|dancehall|club|house|electronic|drum & bass|trap/i.test(genreText)) {
    tones.push('energetic', 'celebration', 'motivated')
  }
  if (/hip-hop|rap|afro rap/i.test(genreText)) {
    tones.push('motivated', 'energetic', 'focus')
  }
  if (/r&b|soul|afro r&b/i.test(genreText)) {
    tones.push('romantic', 'relaxed', 'reflective')
  }
  if (/acoustic|ambient|lo-fi|jazz|folk|classical/i.test(genreText)) {
    tones.push('relaxed', 'focus', 'reflective')
  }
  if (/highlife|reggae|country|blues|funk/i.test(genreText)) {
    tones.push('nostalgic', 'happy', 'relaxed')
  }
  if (/pop|afropop|latin/i.test(genreText)) {
    tones.push('happy', 'celebration', 'energetic')
  }
  if (/sad|tears|unlove|blues|ballad/i.test(`${genreText} ${track.title}`)) {
    tones.push('heartbroken', 'reflective')
  }

  // Energy estimate ONLY when genre clearly indicates it; otherwise 'unknown'
  let energy: number | 'unknown' = 'unknown'
  if (/drum & bass|club|house|amapiano|dancehall|trap|afrobeats/i.test(genreText)) energy = 0.82
  else if (/pop|hip-hop|rap|funk|afrogospel|praise/i.test(genreText)) energy = 0.68
  else if (/highlife|r&b|soul|worship|reggae/i.test(genreText)) energy = 0.45
  else if (/ambient|acoustic|lo-fi|classical|jazz|folk/i.test(genreText)) energy = 0.25

  const lyricThemes =
    cachedEnrichment?.lyricThemes && cachedEnrichment.lyricThemes !== 'unknown'
      ? cachedEnrichment.lyricThemes
      : extractLyricThemes(track.lyrics)

  const intelligence: TrackIntelligence = {
    trackId: track.id,
    genre: track.genre || track.category || 'unknown',
    subgenre: track.subgenre || 'unknown',
    artist: track.artist,
    region: track.region || 'unknown',
    country: track.country || 'unknown',
    language: cachedEnrichment?.language ?? 'unknown',
    lyricThemes,
    emotionalTone:
      cachedEnrichment?.emotionalTone && cachedEnrichment.emotionalTone !== 'unknown'
        ? cachedEnrichment.emotionalTone
        : tones.length > 0
          ? [...new Set(tones)]
          : 'unknown',
    tempoBpm: cachedEnrichment?.tempoBpm ?? 'unknown',
    energy: cachedEnrichment?.energy ?? energy,
    acousticness: cachedEnrichment?.acousticness ?? 'unknown',
    instrumentalness: cachedEnrichment?.instrumentalness ?? 'unknown',
    isrc: cachedEnrichment?.isrc ?? 'unknown',
    musicbrainzId: cachedEnrichment?.musicbrainzId ?? 'unknown',
    source: cachedEnrichment ? 'enriched' : 'catalog',
  }

  featureCache.set(track.id, intelligence)
  return intelligence
}

export function hydrateTrackFeatures(records: TrackIntelligence[]): void {
  for (const record of records) {
    featureCache.set(record.trackId, record)
  }
}

export function clearFeatureCache(): void {
  featureCache.clear()
}
