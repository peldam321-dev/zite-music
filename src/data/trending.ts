import { tracks, type Track } from './tracks'
import { rotateRanked } from './rotation'

/**
 * Hashtag trends.
 *
 * Twitter-style topics built entirely from the catalogue: each one is a tag people already look
 * for (a scene, a sound, a moment), and its heat is the listening weight of every track that
 * matches. Nothing is hand-ordered, so adding tracks moves the list on its own.
 */

export type TrendingTopic = {
  id: string
  tag: string
  label: string
  blurb: string
  heat: number
  count: number
  plays: number
  rising: boolean
  rank: number
  top: Track | null
  tracks: Track[]
}

type TopicRule = {
  id: string
  tag: string
  label: string
  blurb: string
  match: (track: Track) => boolean
}

const isGospel = (track: Track) => track.category === 'Gospel'
const isNigeria = (track: Track) => track.country === 'Nigeria'
const isRecent = (track: Track) => (track.year ?? 0) >= new Date().getFullYear() - 1
const byPlays = (first: Track, second: Track) => (second.plays ?? 0) - (first.plays ?? 0)

const rules: TopicRule[] = [
  {
    id: 'naija-gospel',
    tag: 'NaijaGospel',
    label: 'Nigerian gospel',
    blurb: 'Worship, praise and Afro-gospel from Nigeria',
    match: (track) => isNigeria(track) && isGospel(track),
  },
  {
    id: 'afrobeats',
    tag: 'Afrobeats',
    label: 'Afrobeats',
    blurb: 'The Lagos-to-Accra sound taking over playlists',
    match: (track) => /afro ?beat|afropop|afro ?fusion/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''}`),
  },
  {
    id: 'naija-heat',
    tag: 'NaijaHeat',
    label: 'Made in Nigeria',
    blurb: 'Secular Naija records climbing right now',
    match: (track) => isNigeria(track) && !isGospel(track),
  },
  {
    id: 'amapiano',
    tag: 'Amapiano',
    label: 'Amapiano',
    blurb: 'Log drums, deep bass, slow burn',
    match: (track) => /amapiano/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''} ${track.mood}`),
  },
  {
    id: 'worship',
    tag: 'WorshipNight',
    label: 'Worship',
    blurb: 'Long, quiet songs for a room full of people',
    match: (track) => isGospel(track) && /gospel|devotional|worship/i.test(`${track.genre ?? ''} ${track.mood}`),
  },
  {
    id: 'gospel-rap',
    tag: 'GospelRap',
    label: 'Gospel rap',
    blurb: 'Faith bars over Naija drums',
    match: (track) => isGospel(track) && /rap|hip-hop/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''}`),
  },
  {
    id: 'afro-house',
    tag: 'AfroHouse',
    label: 'Afro house',
    blurb: 'Percussion-first house built for the floor',
    match: (track) => /afro ?house|afro ?dance/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''}`),
  },
  {
    id: 'highlife',
    tag: 'Highlife',
    label: 'Highlife',
    blurb: 'Guitar-led West African classics and revivals',
    match: (track) => /highlife/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''} ${track.mood}`),
  },
  {
    id: 'afro-soul',
    tag: 'AfroSoul',
    label: 'Afro soul',
    blurb: 'Slow, warm vocals over African rhythm',
    match: (track) => /afro ?soul|afro ?r&b/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''}`),
  },
  {
    id: 'late-night',
    tag: 'LateNight',
    label: 'Late night',
    blurb: 'After midnight, lights low',
    match: (track) => /late night|chill/i.test(track.mood),
  },
  {
    id: 'praise-party',
    tag: 'PraiseParty',
    label: 'Praise party',
    blurb: 'Church energy with a dance floor',
    match: (track) => isGospel(track) && /afro|dance|party|pop/i.test(`${track.genre ?? ''} ${track.mood}`),
  },
  {
    id: 'dancehall',
    tag: 'Dancehall',
    label: 'Dancehall',
    blurb: 'Riddims with a Caribbean pulse',
    match: (track) => /dancehall|reggae/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''}`),
  },
  {
    id: 'naija-pop',
    tag: 'NaijaPop',
    label: 'Naija pop',
    blurb: 'Hooks, R&B and pop records out of Nigeria',
    match: (track) => isNigeria(track) && !isGospel(track) && /pop|r&b|soul|acoustic|electronic/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''}`),
  },
  {
    id: 'throwback',
    tag: 'Throwback',
    label: 'Throwback',
    blurb: 'Records that already earned their place',
    match: (track) => (track.year ?? 0) > 0 && (track.year ?? 0) <= 2015,
  },
]

// One giant upload should not decide a whole trend, so each track contributes the log of its plays,
// and records from the last two years count for more so the list moves with the moment.
const freshYear = new Date().getFullYear() - 2
const heatOf = (list: Track[]) =>
  list.reduce((total, track) => {
    const weight = (track.year ?? 0) >= freshYear ? 1.8 : 1
    return total + Math.log10((track.plays ?? 0) + 10) * weight
  }, 0)

const built = rules
  .map((rule) => {
    const list = tracks.filter(rule.match).sort(byPlays)
    const plays = list.reduce((total, track) => total + (track.plays ?? 0), 0)
    const rising = list.length > 0 && list.filter(isRecent).length / list.length >= 0.25
    return {
      id: rule.id,
      tag: rule.tag,
      label: rule.label,
      blurb: rule.blurb,
      heat: heatOf(list),
      count: list.length,
      plays,
      rising,
      rank: 0,
      top: list[0] ?? null,
      tracks: list,
    }
  })
  .filter((topic) => topic.count > 0)
  .sort((first, second) => second.heat - first.heat || second.plays - first.plays)
  .slice(0, 12)
  .map((topic, index) => ({ ...topic, rank: index + 1 }))

export const trendingTopics: TrendingTopic[] = built

export const trendingTopicById = (id: string) => trendingTopics.find((topic) => topic.id === id) ?? null

/**
 * Song charts.
 *
 * The hashtags describe scenes; these are the records themselves, ranked by how much the
 * catalogue is playing each one. Recent releases carry extra weight so the chart keeps moving
 * instead of becoming an all-time list, and no artist takes more than two slots.
 */
const chartWeight = (track: Track) =>
  Math.log10((track.plays ?? 0) + 10) * ((track.year ?? 0) >= freshYear ? 1.3 : 1)

const uniqueArtists = (list: Track[], limit: number, perArtist = 2) => {
  const used = new Map<string, number>()
  const picked: Track[] = []
  for (const track of list) {
    const count = used.get(track.artist) ?? 0
    if (count >= perArtist) continue
    used.set(track.artist, count + 1)
    picked.push(track)
    if (picked.length >= limit) break
  }
  return picked
}

/** Every Nigerian record in the catalogue, gospel and secular together, hottest first. */
const naijaSongPool: Track[] = uniqueArtists(
  tracks.filter(isNigeria).sort((first, second) => chartWeight(second) - chartWeight(first)),
  60,
)

/** Gospel releases with Nigerian worship first, then the strongest gospel from elsewhere. */
const naijaGospelPool: Track[] = uniqueArtists(
  [
    ...tracks.filter((track) => isGospel(track) && isNigeria(track)).sort((a, b) => chartWeight(b) - chartWeight(a)),
    ...tracks.filter((track) => isGospel(track) && !isNigeria(track)).sort((a, b) => chartWeight(b) - chartWeight(a)),
  ],
  60,
)

/** The hourly chart window picks its own order and top 25 from the 60-song pool. */
export const naijaSongChartFor = (bucket: number, limit = 25) =>
  rotateRanked(naijaSongPool, limit, 'naija-songs', bucket)

export const naijaGospelChartFor = (bucket: number, limit = 25) =>
  rotateRanked(naijaGospelPool, limit, 'naija-gospel', bucket)

/** Base order kept for static lists that do not rotate. */
export const naijaSongChart: Track[] = naijaSongPool.slice(0, 25)
export const naijaGospelChart: Track[] = naijaGospelPool.slice(0, 25)

export type TrendChart = {
  id: string
  title: string
  blurb: string
  tracks: Track[]
}

export const trendCharts: TrendChart[] = [
  {
    id: 'naija-top',
    title: "Nigeria's top songs",
    blurb: 'Gospel and secular records, ranked by what the catalogue plays most',
    tracks: naijaSongChart,
  },
  {
    id: 'gospel-top',
    title: 'Gospel on repeat',
    blurb: 'Worship, praise and Afro-gospel — Nigerian releases first',
    tracks: naijaGospelChart,
  },
]

/** 17_246 -> "17.2k", 1_300_000 -> "1.3M". */
export const compactPlays = (value: number) => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`
  return String(value)
}
