import { tracks, type Track } from './tracks'

/**
 * Catalogue taxonomy.
 *
 * Every track in `tracks.ts` is described by a small set of open fields: `genre`, `mood`,
 * `category`, `region`, and optionally `subgenre`, `country` and `plays`. This module turns those
 * raw tags into the structure the product exposes — a fixed set of main genres, their subgenres,
 * mood categories and the curated collections — without duplicating track data.
 *
 * To expand the catalogue, add tracks to `tracks.ts` with the same tags (or a `subgenre` when the
 * source is known). A new genre or collection is one entry in the arrays below; every list, count,
 * search result and tile updates from it automatically.
 */

export type MoodId =
  | 'happy'
  | 'sad'
  | 'romantic'
  | 'chill'
  | 'energetic'
  | 'motivational'
  | 'peaceful'
  | 'spiritual'
  | 'focus'
  | 'party'
  | 'nostalgic'
  | 'late-night'

export type GenreId =
  | 'afrobeats'
  | 'gospel'
  | 'hiphop'
  | 'pop'
  | 'rnb'
  | 'electronic'
  | 'rock'
  | 'reggae'
  | 'jazz'
  | 'classical'
  | 'country'
  | 'latin'
  | 'instrumental'
  | 'traditional'

export type Mood = { id: MoodId; name: string; blurb: string }

export type Subgenre = { id: string; name: string; test: RegExp }

export type Genre = {
  id: GenreId
  name: string
  blurb: string
  colors: [string, string]
  test: RegExp
  subgenres: Subgenre[]
}

/** What a track is, once the raw tags are resolved against the taxonomy. */
export type Classified = {
  genre: Genre
  subgenre: Subgenre
  moods: Mood[]
}

const sub = (id: string, name: string, test: RegExp): Subgenre => ({ id, name, test })

export const genres: Genre[] = [
  {
    id: 'afrobeats',
    name: 'Afrobeats & African',
    blurb: 'The sound of modern Africa — Lagos to Accra to Johannesburg.',
    colors: ['#a8551f', '#f0a04b'],
    test: /afro ?beat|afro ?pop|afropop|afro ?fusion|afro ?soul|afro ?r&b|afro ?house|amapiano|afro ?dance|worldwide|\bworld\b/i,
    subgenres: [
      sub('afrobeats', 'Afrobeats', /afro ?beat|afrobeats/i),
      sub('afropop', 'Afropop', /afro ?pop|afropop/i),
      sub('afro-fusion', 'Afro-fusion', /afro ?fusion|afro ?soul|afro ?r&b/i),
      sub('afro-house', 'Afro house', /afro ?house|afro ?dance/i),
      sub('amapiano', 'Amapiano', /amapiano/i),
      sub('afro-gospel', 'Afro gospel', /gospel|worship|praise/i),
    ],
  },
  {
    id: 'gospel',
    name: 'Gospel & Christian',
    blurb: 'Worship, praise and the choir stands that carry a Sunday.',
    colors: ['#8a5a2b', '#e3c07b'],
    test: /gospel|worship|praise|devotional|christian|hymn|choir|church|spiritual|sacred/i,
    subgenres: [
      sub('worship', 'Worship', /worship|devotional|prayer|hymn/i),
      sub('praise', 'Praise', /praise|celebration|joy/i),
      sub('choir', 'Gospel choir', /choir|choral|ensemble/i),
      sub('gospel-soul', 'Gospel soul', /soul|r&b/i),
      sub('christian-rap', 'Christian rap', /rap|hip-hop|trap/i),
      sub('african-gospel', 'African gospel', /afro|african|highlife|amapiano/i),
      sub('contemporary', 'Contemporary gospel', /gospel|christian/i),
    ],
  },
  {
    id: 'hiphop',
    name: 'Hip-Hop & Rap',
    blurb: 'Bars, beats and everything between the kick and the snare.',
    colors: ['#332c2a', '#6f625c'],
    test: /hip-hop|hip hop|\brap\b|trap|drill|boom bap|grime/i,
    subgenres: [
      sub('trap', 'Trap', /trap/i),
      sub('drill', 'Drill', /drill/i),
      sub('boom-bap', 'Boom bap', /boom bap|boom-bap|oldschool|old school/i),
      sub('conscious', 'Conscious rap', /conscious|lyrical|spoken/i),
      sub('lofi-hiphop', 'Lo-fi hip-hop', /lo-fi|lofi|chill/i),
      sub('afro-rap', 'Afro rap', /afro|african/i),
    ],
  },
  {
    id: 'pop',
    name: 'Pop',
    blurb: 'Hooks built for the first listen and the hundredth.',
    colors: ['#a83a63', '#ff9ec4'],
    test: /\bpop\b|dance pop|synth ?pop|indie pop|dream pop|electro pop/i,
    subgenres: [
      sub('dance-pop', 'Dance pop', /dance/i),
      sub('synth-pop', 'Synth pop', /synth/i),
      sub('indie-pop', 'Indie pop', /indie/i),
      sub('afropop', 'Afropop', /afro/i),
      sub('dream-pop', 'Dream pop', /dream|ambient/i),
    ],
  },
  {
    id: 'rnb',
    name: 'R&B & Soul',
    blurb: 'Slow burners, quiet storms and voices that sit close.',
    colors: ['#6d2f4f', '#c77d9b'],
    test: /r&b|rnb|soul|funk|neo-soul|quiet storm/i,
    subgenres: [
      sub('contemporary-rnb', 'Contemporary R&B', /r&b|rnb/i),
      sub('neo-soul', 'Neo-soul', /neo-soul|neo soul/i),
      sub('soul', 'Soul', /soul/i),
      sub('funk', 'Funk', /funk/i),
      sub('quiet-storm', 'Quiet storm', /quiet storm|slow jam/i),
    ],
  },
  {
    id: 'electronic',
    name: 'Electronic & Dance',
    blurb: 'Four-on-the-floor, bass weight and late-night strobes.',
    colors: ['#1f4f8b', '#5ea9e8'],
    test: /electronic|house|techno|trance|dubstep|drum & bass|d&b|future bass|\bedm\b|moombahton|disco|glitch|deep house|progressive/i,
    subgenres: [
      sub('house', 'House', /house/i),
      sub('deep-house', 'Deep house', /deep house/i),
      sub('techno', 'Techno', /techno/i),
      sub('trance', 'Trance', /trance/i),
      sub('dnb', 'Drum & bass', /drum & bass|d&b|drum and bass/i),
      sub('dubstep', 'Dubstep', /dubstep|future bass/i),
      sub('disco', 'Disco', /disco/i),
    ],
  },
  {
    id: 'rock',
    name: 'Rock & Alternative',
    blurb: 'Guitars, distortion and the odd quiet verse that earns the chorus.',
    colors: ['#7a2b2b', '#e06a5f'],
    test: /rock|metal|punk|grunge|shoegaze|alternative|indie/i,
    subgenres: [
      sub('alternative', 'Alternative', /alternative|indie/i),
      sub('indie-rock', 'Indie rock', /indie/i),
      sub('punk', 'Punk', /punk/i),
      sub('metal', 'Metal', /metal/i),
      sub('shoegaze', 'Shoegaze', /shoegaze|dream/i),
      sub('grunge', 'Grunge', /grunge/i),
    ],
  },
  {
    id: 'reggae',
    name: 'Reggae & Dancehall',
    blurb: 'Island rhythm, dub space and dancehall heat.',
    colors: ['#2f6f3a', '#8ed26b'],
    test: /reggae|dancehall|\bdub\b|ska|ragga/i,
    subgenres: [
      sub('roots', 'Roots reggae', /roots|reggae/i),
      sub('dancehall', 'Dancehall', /dancehall/i),
      sub('dub', 'Dub', /\bdub\b/i),
      sub('ragga', 'Ragga', /ragga|riddim/i),
      sub('ska', 'Ska', /ska/i),
    ],
  },
  {
    id: 'jazz',
    name: 'Jazz & Blues',
    blurb: 'Standards, blue notes and players listening to each other.',
    colors: ['#4a3b2a', '#b58f5f'],
    test: /jazz|blues|bebop|swing|big band/i,
    subgenres: [
      sub('jazz', 'Jazz', /jazz/i),
      sub('smooth-jazz', 'Smooth jazz', /smooth/i),
      sub('bebop', 'Bebop', /bebop|bop/i),
      sub('jazz-funk', 'Jazz funk', /funk/i),
      sub('blues', 'Blues', /blues|blue note/i),
    ],
  },
  {
    id: 'classical',
    name: 'Classical',
    blurb: 'Orchestras, chamber rooms and piano at rest.',
    colors: ['#3d3f5c', '#9aa4d6'],
    test: /classical|orchestra|symphony|chamber|choral|opera|piano/i,
    subgenres: [
      sub('orchestral', 'Orchestral', /orchestra|symphony/i),
      sub('chamber', 'Chamber', /chamber|quartet|sonata/i),
      sub('piano', 'Piano', /piano|keyboard/i),
      sub('choral', 'Choral', /choral|choir/i),
      sub('opera', 'Opera', /opera|aria/i),
      sub('sacred-classical', 'Sacred classical', /sacred|requiem|mass|hymn/i),
    ],
  },
  {
    id: 'country',
    name: 'Country & Folk',
    blurb: 'Porch songs, open roads and stories told plainly.',
    colors: ['#6b4d27', '#cdae78'],
    test: /country|americana|bluegrass|folk|acoustic|singer-songwriter|roots/i,
    subgenres: [
      sub('country', 'Country', /country/i),
      sub('americana', 'Americana', /americana/i),
      sub('bluegrass', 'Bluegrass', /bluegrass/i),
      sub('folk', 'Folk', /folk/i),
      sub('acoustic', 'Acoustic', /acoustic|unplugged/i),
      sub('singer-songwriter', 'Singer-songwriter', /singer-songwriter|songwriter/i),
    ],
  },
  {
    id: 'latin',
    name: 'Latin',
    blurb: 'From reggaeton lows to salsa brass and bossa quiet.',
    colors: ['#a8412a', '#ffb36b'],
    test: /latin|reggaeton|salsa|cumbia|bachata|merengue|bossa|tango/i,
    subgenres: [
      sub('latin-pop', 'Latin pop', /latin|pop/i),
      sub('reggaeton', 'Reggaeton', /reggaeton/i),
      sub('salsa', 'Salsa', /salsa/i),
      sub('cumbia', 'Cumbia', /cumbia/i),
      sub('bachata', 'Bachata', /bachata/i),
      sub('bossa', 'Bossa nova', /bossa/i),
    ],
  },
  {
    id: 'instrumental',
    name: 'Instrumental',
    blurb: 'Music that leaves the room for you to fill.',
    colors: ['#2d3b4a', '#7f9bb3'],
    test: /instrumental|lo-fi|lofi|ambient|downtempo|cinematic|soundtrack|score|\bbeats?\b/i,
    subgenres: [
      sub('lofi', 'Lo-fi beats', /lo-fi|lofi/i),
      sub('ambient', 'Ambient', /ambient|drone/i),
      sub('piano-instrumental', 'Piano instrumental', /piano/i),
      sub('cinematic', 'Cinematic', /cinematic|score|soundtrack/i),
      sub('study', 'Study beats', /study|focus|chill/i),
    ],
  },
  {
    id: 'traditional',
    name: 'Traditional African',
    blurb: 'Highlife, soukous, mbalax and the rhythms underneath them all.',
    colors: ['#7a4a22', '#d9a45b'],
    test: /traditional|tribal|highlife|soukous|mbalax|bongo flava|bongo|gengetone|gqom|kwaito|juju|fuji|chimurenga|palmwine|talking drum|kora|mbira|isicathamiya|palm-wine/i,
    subgenres: [
      sub('highlife', 'Highlife', /highlife/i),
      sub('soukous', 'Soukous', /soukous|rumba/i),
      sub('mbalax', 'Mbalax', /mbalax/i),
      sub('bongo-flava', 'Bongo flava', /bongo/i),
      sub('gengetone', 'Gengetone', /gengetone/i),
      sub('gqom', 'Gqom', /gqom/i),
      sub('kwaito', 'Kwaito', /kwaito/i),
      sub('traditional-drums', 'Traditional drums', /traditional|tribal|drum|percussion/i),
    ],
  },
]

export const moods: Mood[] = [
  { id: 'happy', name: 'Happy', blurb: 'Bright, easy and up' },
  { id: 'sad', name: 'Sad', blurb: 'For the quiet parts' },
  { id: 'romantic', name: 'Romantic', blurb: 'Close, warm and slow' },
  { id: 'chill', name: 'Chill', blurb: 'Unhurried and soft-edged' },
  { id: 'energetic', name: 'Energetic', blurb: 'Move or be moved' },
  { id: 'motivational', name: 'Motivational', blurb: 'For the work and the win' },
  { id: 'peaceful', name: 'Peaceful', blurb: 'Room to breathe' },
  { id: 'spiritual', name: 'Spiritual', blurb: 'Worship and reflection' },
  { id: 'focus', name: 'Focus', blurb: 'Background that stays out of the way' },
  { id: 'party', name: 'Party', blurb: 'Loud, late and together' },
  { id: 'nostalgic', name: 'Nostalgic', blurb: 'Songs that remember for you' },
  { id: 'late-night', name: 'Late Night', blurb: 'After midnight, lights low' },
]

const moodById = new Map(moods.map((mood) => [mood.id, mood]))

const genreById = new Map(genres.map((genre) => [genre.id, genre]))

const tagText = (track: Track) =>
  `${track.genre ?? ''} ${track.mood} ${track.title} ${track.album} ${track.subgenre ?? ''}`.toLowerCase()

/** Mood keywords read the title and tags, so a love song is Romantic whatever its genre. */
const MOOD_RULES: [MoodId, RegExp][] = [
  ['spiritual', /gospel|worship|praise|hymn|devotional|prayer|church|spiritual|sacred|bless|faith|grace|amen|lord|jesus|god\b/],
  ['romantic', /\blove\b|lover|baby|kiss|romance|darling|honey|beautiful|mine\b|heart|adore|touch|cuddle|tonight|girl|boy\b/],
  ['sad', /\bsad\b|lonely|tears|cry|broken|miss you|heartbreak|goodbye|hurt|pain|blue\b|empty|without you|gone\b/],
  ['motivational', /rise\b|win\b|winner|strong|grind|hustle|believe|dream|better days|champion|survive|never stop|carry on|focus|work/],
  ['party', /party|club|dance|turn up|shaku|jaiye|groove|celebrate|banger|vibe|lit\b|tonight/],
  ['happy', /sunshine|sunny|\bhappy\b|smile|joy|good time|feel good|bright|summer|holiday|sweet/],
  ['nostalgic', /old school|classic|memories|remember|nostalgia|retro|throwback|back in the day|remaster/],
  ['late-night', /night|midnight|late\b|moon|after hours|3am|insomnia|city lights/],
  ['chill', /chill|relax|easy|slow|smooth|calm|soft|mellow|coffee|lounge/],
  ['peaceful', /peace|quiet|still|gentle|sleep|dream|lullaby|ambient|acoustic/],
  ['focus', /focus|study|instrumental|beats|loop|concentrate/],
  ['energetic', /energy|run|jump|fire|wild|fast|loud|power|workout|hype|adrenaline/],
]

/** Genre-level defaults so every track lands in at least two moods. */
const MOOD_DEFAULTS: Record<GenreId, MoodId[]> = {
  afrobeats: ['happy', 'party'],
  gospel: ['spiritual', 'peaceful'],
  hiphop: ['energetic', 'motivational'],
  pop: ['happy', 'energetic'],
  rnb: ['romantic', 'late-night'],
  electronic: ['party', 'energetic'],
  rock: ['energetic', 'motivational'],
  reggae: ['happy', 'chill'],
  jazz: ['chill', 'late-night'],
  classical: ['peaceful', 'focus'],
  country: ['nostalgic', 'peaceful'],
  latin: ['party', 'happy'],
  instrumental: ['focus', 'chill'],
  traditional: ['spiritual', 'peaceful'],
}

const pickSubgenre = (genre: Genre, track: Track): Subgenre => {
  // An explicit source subgenre wins, then the tags, then the genre's first subgenre.
  if (track.subgenre) {
    const exact = genre.subgenres.find((entry) => entry.name.toLowerCase() === track.subgenre?.toLowerCase())
    if (exact) return exact
    const fuzzy = genre.subgenres.find((entry) => entry.test.test(track.subgenre ?? ''))
    if (fuzzy) return fuzzy
  }
  const text = tagText(track)
  return genre.subgenres.find((entry) => entry.test.test(text)) ?? genre.subgenres[0]
}

const classifyTrack = (track: Track): Classified => {
  const text = tagText(track)
  const genre =
    (track.category === 'Gospel' ? genreById.get('gospel') : undefined) ??
    genres.find((entry) => entry.test.test(text)) ??
    (track.region === 'africa' ? genreById.get('afrobeats') : genreById.get('pop'))!

  const found: MoodId[] = []
  for (const [id, pattern] of MOOD_RULES) {
    if (found.length >= 4) break
    if (pattern.test(text)) found.push(id)
  }
  for (const id of MOOD_DEFAULTS[genre.id]) {
    if (found.length >= 4) break
    if (!found.includes(id)) found.push(id)
  }
  const moodList = found.map((id) => moodById.get(id)!).filter(Boolean)
  return { genre, subgenre: pickSubgenre(genre, track), moods: moodList }
}

const classified = new Map<number, Classified>()

export const classify = (track: Track): Classified => {
  const cached = classified.get(track.id)
  if (cached) return cached
  const info = classifyTrack(track)
  classified.set(track.id, info)
  return info
}

export const genreByIdOrNull = (id: string) => genreById.get(id as GenreId) ?? null
export const moodByIdOrNull = (id: string) => moodById.get(id as MoodId) ?? null

/** Plain text search across the fields a listener can name, including genre and mood labels. */
export const matchesSearch = (track: Track, query: string) => {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  const info = classify(track)
  const haystack = [
    track.title,
    track.artist,
    track.album,
    track.genre ?? '',
    track.mood,
    track.region ?? '',
    track.country ?? '',
    info.genre.name,
    info.subgenre.name,
    ...info.moods.map((mood) => mood.name),
  ].join(' ').toLowerCase()
  return haystack.includes(needle)
}

const sortByPlays = (list: Track[]) => [...list].sort((first, second) => (second.plays ?? 0) - (first.plays ?? 0))

const byGenre = new Map<string, Track[]>()
export const tracksForGenre = (genreId: string) => {
  const cached = byGenre.get(genreId)
  if (cached) return cached
  const list = sortByPlays(tracks.filter((track) => classify(track).genre.id === genreId))
  byGenre.set(genreId, list)
  return list
}

const bySubgenre = new Map<string, Track[]>()
export const tracksForSubgenre = (genreId: string, subgenreId: string) => {
  const key = `${genreId}:${subgenreId}`
  const cached = bySubgenre.get(key)
  if (cached) return cached
  const list = tracksForGenre(genreId).filter((track) => classify(track).subgenre.id === subgenreId)
  bySubgenre.set(key, list)
  return list
}

const byMood = new Map<string, Track[]>()
export const tracksForMood = (moodId: string) => {
  const cached = byMood.get(moodId)
  if (cached) return cached
  const list = sortByPlays(tracks.filter((track) => classify(track).moods.some((mood) => mood.id === moodId)))
  byMood.set(moodId, list)
  return list
}

// Only real African countries belong in the African collections. A US, UK or Canadian
// uploader with a country tag must never slip into "Straight from Africa".
const AFRICAN_COUNTRIES = new Set([
  'nigeria', 'ghana', 'south africa', 'kenya', 'tanzania', 'uganda', 'ethiopia', 'cameroon',
  'ivory coast', 'cote d ivoire', "côte d'ivoire", 'senegal', 'mali', 'morocco', 'algeria',
  'tunisia', 'zambia', 'zimbabwe', 'togo', 'benin', 'rwanda', 'dr congo', 'democratic republic of the congo',
  'congo', 'egypt', 'gambia', 'the gambia', 'sierra leone', 'liberia', 'botswana', 'namibia',
  'mozambique', 'angola', 'malawi', 'sudan', 'somalia', 'niger', 'burkina faso', 'guinea',
  'gabon', 'madagascar', 'mauritius', 'cape verde', 'eritrea', 'libya', 'mauritania', 'chad',
])
const isAfricanTrack = (track: Track) =>
  track.country ? AFRICAN_COUNTRIES.has(track.country.trim().toLowerCase()) : track.region === 'africa'
const africanIds = new Set(tracks.filter(isAfricanTrack).map((track) => track.id))
const african = () => africanIds.size
const inGospel = (track: Track) => classify(track).genre.id === 'gospel'
const hasMood = (track: Track, moodId: MoodId) => classify(track).moods.some((mood) => mood.id === moodId)
const isInstrumental = (track: Track) => classify(track).genre.id === 'instrumental'
const notInstrumental = (track: Track) => !isInstrumental(track)
const isAcoustic = (track: Track) => /acoustic|unplugged|folk|singer-songwriter|country/i.test(tagText(track))

export type Collection = {
  id: string
  name: string
  blurb: string
  colors: [string, string]
  match: (track: Track) => boolean
  sort?: (first: Track, second: Track) => number
  limit?: number
}

export const collections: Collection[] = [
  {
    id: 'nigerian-top-hits',
    name: 'Nigerian Top Hits',
    blurb: 'Lagos, Abuja and Port Harcourt — the country’s loudest right now.',
    colors: ['#1f7a4d', '#8fd6a6'],
    match: (track) => track.country === 'Nigeria' && notInstrumental(track),
    sort: (first, second) => (second.plays ?? 0) - (first.plays ?? 0),
    limit: 50,
  },
  {
    id: 'african-heat',
    name: 'African Heat',
    blurb: 'Afrobeats, amapiano and afro house from across the continent.',
    colors: ['#b8452f', '#f0a04b'],
    match: (track) => africanIds.has(track.id) && notInstrumental(track),
    // Tracks with a verified country first, then the most played.
    sort: (first, second) => Number(Boolean(second.country)) - Number(Boolean(first.country)) || (second.plays ?? 0) - (first.plays ?? 0),
    limit: 60,
  },
  {
    id: 'global-top-50',
    name: 'Global Top 50',
    blurb: 'The fifty most-played records in the catalogue this week.',
    colors: ['#4a2f6d', '#b39ddb'],
    match: notInstrumental,
    sort: (first, second) => (second.plays ?? 0) - (first.plays ?? 0),
    limit: 50,
  },
  {
    id: 'gospel-essentials',
    name: 'Gospel Essentials',
    blurb: 'The songs every Sunday needs in reach.',
    colors: ['#8a5a2b', '#e3c07b'],
    match: (track) => inGospel(track) && notInstrumental(track),
    limit: 80,
  },
  {
    id: 'deep-worship',
    name: 'Deep Worship',
    blurb: 'Slow, prayerful and made for the quiet after the service.',
    colors: ['#4b3b63', '#a793c9'],
    match: (track) => inGospel(track) && notInstrumental(track) && (hasMood(track, 'spiritual') || classify(track).subgenre.id === 'worship'),
    limit: 60,
  },
  {
    id: 'praise-collection',
    name: 'Praise Collection',
    blurb: 'Hands up, tempo high, choir at full voice.',
    colors: ['#a05a1c', '#f2c46a'],
    match: (track) => inGospel(track) && notInstrumental(track) && (hasMood(track, 'party') || hasMood(track, 'happy') || classify(track).subgenre.id === 'praise'),
    limit: 60,
  },
  {
    id: 'amapiano-vibes',
    name: 'Amapiano Vibes',
    blurb: 'Log drums, deep pads and the long groove.',
    colors: ['#1f6b63', '#79cdbd'],
    match: (track) => notInstrumental(track) && /amapiano/i.test(`${track.genre ?? ''} ${track.subgenre ?? ''} ${track.title} ${track.mood}`),
    limit: 50,
  },
  {
    id: 'hip-hop-central',
    name: 'Hip-Hop Central',
    blurb: 'Trap, drill and bars from every scene in the catalogue.',
    colors: ['#332c2a', '#8c7b72'],
    match: (track) => classify(track).genre.id === 'hiphop' && notInstrumental(track),
    limit: 70,
  },
  {
    id: 'rnb-nights',
    name: 'R&B Nights',
    blurb: 'Slow jams, close harmonies and the small hours.',
    colors: ['#4f2440', '#b0708f'],
    match: (track) => classify(track).genre.id === 'rnb' && notInstrumental(track) && (hasMood(track, 'late-night') || hasMood(track, 'romantic')),
    limit: 60,
  },
  {
    id: 'old-school-classics',
    name: 'Old School Classics',
    blurb: 'Recordings that predate the playlist era — and still carry it.',
    colors: ['#5b4426', '#c9a468'],
    match: (track) => notInstrumental(track) && ((track.year ?? 2100) <= 2005 || /old school|old-school|classic\b|remaster|78 rpm/i.test(`${track.title} ${track.album} ${track.genre ?? ''}`)),
    limit: 60,
  },
  {
    id: 'love-songs',
    name: 'Love Songs',
    blurb: 'Everything you would put on for one person.',
    colors: ['#8f2f52', '#e59ab4'],
    match: (track) => notInstrumental(track) && hasMood(track, 'romantic'),
    limit: 60,
  },
  {
    id: 'chill-relax',
    name: 'Chill & Relax',
    blurb: 'Low tempo, soft edges, no rush.',
    colors: ['#2d4a5a', '#88b6c9'],
    match: (track) => notInstrumental(track) && (hasMood(track, 'chill') || hasMood(track, 'peaceful')),
    limit: 60,
  },
  {
    id: 'workout-energy',
    name: 'Workout Energy',
    blurb: 'High tempo for the last set and the last kilometre.',
    colors: ['#8f2f24', '#f08a6a'],
    match: (track) => notInstrumental(track) && (hasMood(track, 'energetic') || hasMood(track, 'party')),
    sort: (first, second) => (second.plays ?? 0) - (first.plays ?? 0),
    limit: 50,
  },
  {
    id: 'acoustic-sessions',
    name: 'Acoustic Sessions',
    blurb: 'Voice, strings and room tone.',
    colors: ['#5b4a30', '#c2a97c'],
    match: (track) => notInstrumental(track) && isAcoustic(track),
    limit: 50,
  },
  {
    id: 'instrumental-focus',
    name: 'Instrumental Focus',
    blurb: 'The top instrumentals for deep work and quiet focus.',
    colors: ['#2d3b4a', '#7f9bb3'],
    match: isInstrumental,
    sort: (first, second) => (second.plays ?? 0) - (first.plays ?? 0),
    limit: 60,
  },
]

export const collectionById = (id: string) => collections.find((collection) => collection.id === id) ?? null

const collectionTracksCache = new Map<string, Track[]>()
export const tracksForCollection = (id: string) => {
  const cached = collectionTracksCache.get(id)
  if (cached) return cached
  const collection = collectionById(id)
  if (!collection) {
    collectionTracksCache.set(id, [])
    return []
  }
  const list = tracks.filter(collection.match)
  const ordered = collection.sort ? [...list].sort(collection.sort) : list
  const limited = collection.limit ? ordered.slice(0, collection.limit) : ordered
  collectionTracksCache.set(id, limited)
  return limited
}

export const genreCount = (genreId: string) => tracksForGenre(genreId).length
export const moodCount = (moodId: string) => tracksForMood(moodId).length
export const subgenreCount = (genreId: string, subgenreId: string) => tracksForSubgenre(genreId, subgenreId).length

export const catalogueStats = () => ({
  tracks: tracks.length,
  artists: new Set(tracks.map((track) => track.artist.toLowerCase())).size,
  genres: genres.length,
  subgenres: genres.reduce((total, genre) => total + genre.subgenres.length, 0),
  moods: moods.length,
  collections: collections.length,
  african: african(),
})
