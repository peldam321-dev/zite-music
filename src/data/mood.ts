import { tracks, type Track } from './tracks'

/**
 * Mood studio engine.
 *
 * A local recommendation model built on the catalogue's own labels. It works in two directions:
 *
 * 1. An interview — four short questions (feeling, energy, place, taste). Each answer feeds the
 *    same ranking model, so the list sharpens as the conversation goes.
 * 2. Free text — "tired after work, warm but not sad" is read for moods and sounds and fed through
 *    the identical ranker.
 *
 * Nothing leaves the browser and no API key is involved, so it also works offline. Matching is
 * deterministic: the same answers always produce the same list, which is why the UI can offer a
 * stable "shuffle" instead of reshuffling on every render.
 */

const normalise = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ').trim()

/** A loose description of the sound the listener is after. */
type Vibe = {
  genres: string[]
  /** 0 = still, 2 = full throttle. */
  energy?: number
  spiritual?: boolean
  /** Push Nigerian records up the list. */
  nigeria?: number
  /** Push records from outside Nigeria up the list. */
  world?: number
  /** Gospel only, for listeners who asked for it explicitly. */
  gospelOnly?: boolean
}

export type MoodAnswers = {
  feeling?: string
  energy?: string
  setting?: string
  taste?: string
}

export type MoodOption = {
  value: string
  label: string
  note: string
}

export type MoodStep = {
  key: keyof MoodAnswers
  question: string
  helper: string
  options: MoodOption[]
}

type Feeling = {
  label: string
  tagline: string
  vibe: Vibe
}

const FEELINGS: Record<string, Feeling> = {
  calm: {
    label: 'Calm',
    tagline: 'slow, soft edges and room to breathe',
    vibe: { genres: ['ambient', 'acoustic', 'r&b', 'soul', 'lo-fi', 'jazz'], energy: 0.6 },
  },
  happy: {
    label: 'Happy',
    tagline: 'bright hooks and an easy bounce',
    vibe: { genres: ['pop', 'afropop', 'afrobeats', 'highlife', 'funk', 'disco'], energy: 1.5 },
  },
  low: {
    label: 'Low',
    tagline: 'quiet company, nothing loud',
    vibe: { genres: ['r&b', 'soul', 'acoustic', 'folk', 'blues', 'gospel', 'devotional'], energy: 0.7 },
  },
  driven: {
    label: 'Driven',
    tagline: 'momentum for the next hour',
    vibe: { genres: ['hip-hop', 'rap', 'afrobeats', 'afropop', 'electronic'], energy: 1.7 },
  },
  spiritual: {
    label: 'Spiritual',
    tagline: 'worship, praise and reflection',
    vibe: { genres: ['gospel', 'devotional', 'worship'], energy: 0.9, spiritual: true, nigeria: 1.8 },
  },
  romantic: {
    label: 'Romantic',
    tagline: 'close, warm and unhurried',
    vibe: { genres: ['r&b', 'soul', 'pop', 'jazz'], energy: 0.9 },
  },
  nostalgic: {
    label: 'Nostalgic',
    tagline: 'records that already earned their place',
    vibe: { genres: ['highlife', 'soul', 'funk', 'classical', 'country'], energy: 1 },
  },
  hyped: {
    label: 'Hyped',
    tagline: 'loud, fast and together',
    vibe: { genres: ['afrobeats', 'amapiano', 'dancehall', 'house', 'electronic', 'hip-hop'], energy: 2 },
  },
}

const ENERGIES: Record<string, { label: string; note: string; energy: number }> = {
  low: { label: 'Low', note: 'Running on empty', energy: 0.4 },
  medium: { label: 'Steady', note: 'Somewhere in the middle', energy: 1.2 },
  high: { label: 'High', note: 'Charged up', energy: 2 },
}

const SETTINGS: Record<string, { label: string; note: string; phrase: string; vibe: Vibe }> = {
  home: {
    label: 'At home',
    note: 'Winding down inside',
    phrase: 'a slow evening at home',
    vibe: { genres: ['r&b', 'soul', 'acoustic', 'lo-fi'], energy: 0.9 },
  },
  drive: {
    label: 'On the road',
    note: 'Driving or in transit',
    phrase: 'a drive with the windows down',
    vibe: { genres: ['afrobeats', 'afropop', 'r&b', 'soul'], energy: 1.4 },
  },
  work: {
    label: 'Working',
    note: 'Study, desk or deep focus',
    phrase: 'an hour of focus',
    vibe: { genres: ['instrumental', 'lo-fi', 'ambient', 'classical', 'electronic'], energy: 0.8 },
  },
  friends: {
    label: 'With friends',
    note: 'A room with people in it',
    phrase: 'a room full of people',
    vibe: { genres: ['afrobeats', 'amapiano', 'dancehall', 'pop', 'house'], energy: 2 },
  },
  church: {
    label: 'Church',
    note: 'Devotion and praise',
    phrase: 'a service or a quiet devotion',
    vibe: { genres: ['gospel', 'devotional', 'worship'], energy: 1, spiritual: true, nigeria: 1.2 },
  },
  gym: {
    label: 'Gym',
    note: 'Training or running',
    phrase: 'training with the volume up',
    vibe: { genres: ['hip-hop', 'rap', 'trap', 'electronic', 'afrobeats'], energy: 2 },
  },
}

const TASTES: Record<string, { label: string; note: string; vibe: Vibe }> = {
  gospel: { label: 'Keep it gospel', note: 'Faith-led only', vibe: { gospelOnly: true, spiritual: true, genres: ['gospel', 'devotional'], nigeria: 1.6 } },
  naija: { label: 'Nigerian only', note: 'Naija records first', vibe: { genres: [], nigeria: 2.2 } },
  mix: { label: 'A mix of both', note: 'Gospel and secular', vibe: { genres: [], nigeria: 1 } },
  world: { label: 'Open to the world', note: 'Anything that fits', vibe: { genres: [], world: 1.4 } },
}

export const MOOD_STEPS: MoodStep[] = [
  {
    key: 'feeling',
    question: 'How does the moment feel right now?',
    helper: 'Start here — the rest of the questions narrow it down.',
    options: [
      { value: 'calm', label: 'Calm', note: 'Soft, unhurried' },
      { value: 'happy', label: 'Happy', note: 'Light and bright' },
      { value: 'low', label: 'Low', note: 'Quiet company' },
      { value: 'driven', label: 'Driven', note: 'Need momentum' },
      { value: 'spiritual', label: 'Spiritual', note: 'Worship and praise' },
      { value: 'romantic', label: 'Romantic', note: 'Close and warm' },
      { value: 'nostalgic', label: 'Nostalgic', note: 'Take me back' },
      { value: 'hyped', label: 'Hyped', note: 'Turn it up' },
    ],
  },
  {
    key: 'energy',
    question: 'How much energy do you have?',
    helper: 'This decides how hard the drums hit.',
    options: [
      { value: 'low', label: 'Low', note: 'Running on empty' },
      { value: 'medium', label: 'Steady', note: 'Somewhere in the middle' },
      { value: 'high', label: 'High', note: 'Charged up' },
    ],
  },
  {
    key: 'setting',
    question: 'Where are you while this plays?',
    helper: 'A song for a church service is not a song for the gym.',
    options: [
      { value: 'home', label: 'At home', note: 'Winding down inside' },
      { value: 'drive', label: 'On the road', note: 'Driving or in transit' },
      { value: 'work', label: 'Working', note: 'Study, desk or deep focus' },
      { value: 'friends', label: 'With friends', note: 'A room with people in it' },
      { value: 'church', label: 'Church', note: 'Devotion and praise' },
      { value: 'gym', label: 'Gym', note: 'Training or running' },
    ],
  },
  {
    key: 'taste',
    question: 'Anything Zite should lean towards?',
    helper: 'Last one — then the list is ready.',
    options: [
      { value: 'gospel', label: 'Keep it gospel', note: 'Faith-led only' },
      { value: 'naija', label: 'Nigerian only', note: 'Naija records first' },
      { value: 'mix', label: 'A mix of both', note: 'Gospel and secular' },
      { value: 'world', label: 'Open to the world', note: 'Anything that fits' },
    ],
  },
]

export const nextMoodStep = (answers: MoodAnswers): MoodStep | null =>
  MOOD_STEPS.find((step) => !answers[step.key]) ?? null

export const optionLabel = (key: keyof MoodAnswers, value: string): string => {
  const step = MOOD_STEPS.find((entry) => entry.key === key)
  return step?.options.find((option) => option.value === value)?.label ?? value
}

/** Catalogue genres do not carry an energy field, so it is read from the sound label. */
const HIGH_ENERGY = /dancehall|amapiano|afrobeats|afrobeat|afropop|afro pop|hip-hop|hip hop|\brap\b|trap|house|techno|electronic|drum & bass|rock|disco|dance|punk|edm/
const LOW_ENERGY = /ambient|classical|lo-fi|lo fi|piano|acoustic|folk|devotional|gospel|soundtrack|cinematic|worship|blues|country/

const soundOf = (track: Track) => normalise(`${track.genre ?? ''} ${track.subgenre ?? ''} ${track.mood}`)

const energyOf = (track: Track) => {
  const sound = soundOf(track)
  if (HIGH_ENERGY.test(sound)) return 2
  if (LOW_ENERGY.test(sound)) return 0.7
  return 1.2
}

type Profile = {
  genreWeight: Map<string, number>
  energy: number
  spiritual: boolean
  nigeria: number
  world: number
  gospelOnly: boolean
  labels: string[]
  tagline: string
  phrase: string
}

const buildProfile = (answers: MoodAnswers): Profile => {
  const genreWeight = new Map<string, number>()
  let energyTotal = 0
  let energyWeight = 0
  let spiritual = false
  let nigeria = 0
  let world = 0
  let gospelOnly = false

  const add = (vibe: Vibe, weight: number) => {
    for (const genre of vibe.genres) genreWeight.set(genre, Math.max(genreWeight.get(genre) ?? 0, weight))
    if (vibe.energy !== undefined) {
      energyTotal += vibe.energy * weight
      energyWeight += weight
    }
    if (vibe.spiritual) spiritual = true
    if (vibe.nigeria) nigeria = Math.max(nigeria, vibe.nigeria)
    if (vibe.world) world = Math.max(world, vibe.world)
    if (vibe.gospelOnly) gospelOnly = true
  }

  const labels: string[] = []
  const feeling = answers.feeling ? FEELINGS[answers.feeling] : undefined
  if (feeling) {
    add(feeling.vibe, 2)
    labels.push(feeling.label)
  }
  const energy = answers.energy ? ENERGIES[answers.energy] : undefined
  if (energy) {
    add({ genres: [], energy: energy.energy }, 1)
    labels.push(`${energy.label.toLowerCase()} energy`)
  }
  const setting = answers.setting ? SETTINGS[answers.setting] : undefined
  if (setting) {
    add(setting.vibe, 1.3)
    labels.push(setting.label.toLowerCase())
  }
  const taste = answers.taste ? TASTES[answers.taste] : undefined
  if (taste) {
    add(taste.vibe, 1.5)
    labels.push(taste.label.toLowerCase())
  }

  return {
    genreWeight,
    energy: energyWeight ? energyTotal / energyWeight : 1.2,
    spiritual,
    nigeria,
    world,
    gospelOnly,
    labels,
    tagline: feeling?.tagline ?? 'records that fit the moment',
    phrase: setting?.phrase ?? 'right now',
  }
}

const scoreOf = (track: Track, profile: Profile, likedArtists: Set<string>) => {
  const sound = soundOf(track)
  let best = 0
  let hits = 0
  for (const [genre, weight] of profile.genreWeight) {
    if (sound.includes(genre)) {
      hits += 1
      best = Math.max(best, weight)
    }
  }

  let score = best * 1.8 + Math.min(hits, 3) * 0.5
  score += Math.max(0, 2 - Math.abs(energyOf(track) - profile.energy)) * 2.1

  if (profile.gospelOnly) score += track.category === 'Gospel' ? 2.4 : -5
  else if (profile.spiritual) score += track.category === 'Gospel' ? 2.2 : -1.4

  if (profile.nigeria) score += track.country === 'Nigeria' ? profile.nigeria : -0.6
  if (profile.world) score += track.country && track.country !== 'Nigeria' ? profile.world : -0.3

  score += Math.log10((track.plays ?? 0) + 10) * 0.45
  if (likedArtists.has(track.artist.toLowerCase())) score += 1.3
  return score
}

const rankTracks = (
  profile: Profile,
  likedIds: number[],
  limit: number,
  rotate: number,
): Track[] => {
  const likedArtists = new Set(
    tracks.filter((track) => likedIds.includes(track.id)).map((track) => track.artist.toLowerCase()),
  )
  const scored = tracks
    .map((track) => ({ track, score: scoreOf(track, profile, likedArtists) }))
    .sort((first, second) => second.score - first.score)

  const pool: Track[] = []
  const perArtist = new Map<string, number>()
  for (const entry of scored) {
    if (entry.score < 3.2) break
    const used = perArtist.get(entry.track.artist) ?? 0
    if (used >= 2) continue
    perArtist.set(entry.track.artist, used + 1)
    pool.push(entry.track)
    if (pool.length >= limit * 2) break
  }

  if (pool.length === 0) return scored.slice(0, limit).map((entry) => entry.track)
  if (!rotate) return pool.slice(0, limit)
  const offset = rotate % pool.length
  return [...pool.slice(offset), ...pool.slice(0, offset)].slice(0, limit)
}

export type MoodPlan = {
  tracks: Track[]
  /** One-line summary of the answers Zite acted on. */
  summary: string
  /** The sentence shown under the input. */
  readout: string
  labels: string[]
}

/** Build the plan from the interview answers. Returns null until at least one answer exists. */
export const recommendForMood = (
  answers: MoodAnswers,
  likedIds: number[] = [],
  limit = 15,
  rotate = 0,
): MoodPlan | null => {
  if (!MOOD_STEPS.some((step) => answers[step.key])) return null

  const profile = buildProfile(answers)
  const picks = rankTracks(profile, likedIds, limit, rotate)
  if (picks.length === 0) return null

  const genres = [...profile.genreWeight.entries()]
    .sort((first, second) => second[1] - first[1])
    .slice(0, 3)
    .map(([genre]) => genre)
    .join(', ')

  const summary = profile.labels.join(' · ')
  return {
    tracks: picks,
    summary,
    labels: profile.labels,
    readout: `Reading ${summary}. So: ${genreLabel(genres)} for ${profile.phrase} — ${picks.length} tracks ranked by sound, energy and what you already like.`,
  }
}

const genreLabel = (genres: string) => (genres ? genres.replace(/, ([^,]*)$/, ' and $1') : 'the catalogue')

/* ------------------------------------------------------------------ free text */

type TextSignal = { match: RegExp; vibe: Vibe; label: string }

const TEXT_SIGNALS: TextSignal[] = [
  { match: /gospel|worship|church|jesus|god|praise|prayer|sunday|hymn|faith/i, vibe: { genres: ['gospel', 'devotional'], energy: 1, spiritual: true, nigeria: 1.4 }, label: 'gospel' },
  { match: /afrobeats?|afro ?pop|naija pop|afro fusion/i, vibe: { genres: ['afrobeats', 'afropop'], energy: 1.8 }, label: 'afrobeats' },
  { match: /amapiano|log drums?/i, vibe: { genres: ['amapiano', 'house'], energy: 1.7 }, label: 'amapiano' },
  { match: /highlife|old school|throwback|classic|evergreen/i, vibe: { genres: ['highlife', 'soul', 'funk'], energy: 1.1 }, label: 'highlife' },
  { match: /dancehall|reggae|riddim/i, vibe: { genres: ['dancehall', 'reggae'], energy: 1.8 }, label: 'dancehall' },
  { match: /hip ?hop|\brap\b|trap|bars/i, vibe: { genres: ['hip-hop', 'rap', 'trap'], energy: 1.8 }, label: 'rap' },
  { match: /r ?& ?b|soul|slow jam|love song|ballad/i, vibe: { genres: ['r&b', 'soul'], energy: 0.9 }, label: 'r&b' },
  { match: /house|electronic|edm|techno|club/i, vibe: { genres: ['house', 'electronic', 'techno'], energy: 1.9 }, label: 'house' },
  { match: /acoustic|folk|piano|classical|guitar/i, vibe: { genres: ['acoustic', 'folk', 'classical'], energy: 0.6 }, label: 'acoustic' },
  { match: /lo ?fi|study|focus|work|code|deadline/i, vibe: { genres: ['lo-fi', 'instrumental', 'ambient'], energy: 0.7 }, label: 'focus' },
  { match: /jazz|blues|sax/i, vibe: { genres: ['jazz', 'blues'], energy: 0.8 }, label: 'jazz' },
  { match: /latin|salsa|afro ?cuban/i, vibe: { genres: ['latin'], energy: 1.5 }, label: 'latin' },
  { match: /happy|joy|celebrat|excited|good mood|glow/i, vibe: FEELINGS.happy.vibe, label: 'happy' },
  { match: /sad|heartbreak|heart ?broken|cry|lonely|down|blue|grief/i, vibe: FEELINGS.low.vibe, label: 'low' },
  { match: /tired|exhaust|stress|calm|relax|quiet|peace|burn ?out/i, vibe: FEELINGS.calm.vibe, label: 'calm' },
  { match: /romantic|romance|date|kiss|crush|valentine/i, vibe: FEELINGS.romantic.vibe, label: 'romantic' },
  { match: /motivat|grind|hustle|win|gym|workout|run|push/i, vibe: FEELINGS.driven.vibe, label: 'driven' },
  { match: /nostalg|memor|remember|childhood|back in the day/i, vibe: FEELINGS.nostalgic.vibe, label: 'nostalgic' },
  { match: /party|friends|loud|turn up|celebrat|vibe/i, vibe: FEELINGS.hyped.vibe, label: 'party' },
  { match: /night|midnight|drive|late|3am/i, vibe: { genres: ['r&b', 'soul', 'electronic'], energy: 1.1 }, label: 'late night' },
  { match: /nigerian|naija|lagos|abuja/i, vibe: { genres: [], nigeria: 2.4 }, label: 'Nigerian' },
]

export type MoodSuggestion = {
  tracks: Track[]
  moods: string[]
  genres: string[]
  spiritual: boolean
  readout: string
}

/** Free-text path — same ranker, with the sentence turned into a vibe first. */
export const suggestForMood = (text: string, likedIds: number[] = [], limit = 12): MoodSuggestion => {
  if (!text.trim()) {
    return {
      tracks: [],
      moods: [],
      genres: [],
      spiritual: false,
      readout: 'Answer the questions above, or describe the moment in your own words.',
    }
  }

  const matched = TEXT_SIGNALS.filter((signal) => signal.match.test(text))
  if (matched.length === 0) {
    const popular = [...tracks].sort((first, second) => (second.plays ?? 0) - (first.plays ?? 0)).slice(0, limit)
    return {
      tracks: popular,
      moods: [],
      genres: [],
      spiritual: false,
      readout: 'I could not read a mood there, so here is what the catalogue is playing most.',
    }
  }

  const profile: Profile = {
    genreWeight: new Map(),
    energy: 1.2,
    spiritual: false,
    nigeria: 0,
    world: 0,
    gospelOnly: false,
    labels: matched.map((signal) => signal.label),
    tagline: 'what you described',
    phrase: 'this moment',
  }
  let energyTotal = 0
  let energyWeight = 0
  for (const signal of matched) {
    for (const genre of signal.vibe.genres) {
      profile.genreWeight.set(genre, Math.max(profile.genreWeight.get(genre) ?? 0, 2))
    }
    if (signal.vibe.energy !== undefined) {
      energyTotal += signal.vibe.energy
      energyWeight += 1
    }
    if (signal.vibe.spiritual) profile.spiritual = true
    if (signal.vibe.nigeria) profile.nigeria = Math.max(profile.nigeria, signal.vibe.nigeria)
  }
  if (energyWeight) profile.energy = energyTotal / energyWeight

  const picks = rankTracks(profile, likedIds, limit, 0)
  const genres = [...profile.genreWeight.keys()].slice(0, 4)
  const spiritual = profile.spiritual || /gospel|church|worship|god|jesus|praise/i.test(text)
  return {
    tracks: picks,
    moods: [...new Set(profile.labels)].slice(0, 4),
    genres,
    spiritual,
    readout: `Heard ${profile.labels.join(', ')}. ${picks.length} tracks ranked for this moment.`,
  }
}
