import type { LyricTheme, VibeEnergy, VibeMoodId, VibePreferences } from './types'

const promptCache = new Map<string, { value: VibePreferences; expiresAt: number }>()
const inFlight = new Map<string, Promise<VibePreferences>>()
const CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes

const MOOD_KEYWORDS: Array<{ mood: VibeMoodId; pattern: RegExp; themes: LyricTheme[] }> = [
  { mood: 'worship', pattern: /\b(worship|praise|gospel|church|jesus|god|prayer|devotion|spiritual|hallelujah|anointed|ministration)\b/i, themes: ['worship', 'gratitude'] },
  { mood: 'motivated', pattern: /\b(motivat\w*|hustle|grind|workout|gym|push|ambiti\w*|focus\w*|win|success|driven|determined)\b/i, themes: ['motivation', 'hope'] },
  { mood: 'energetic', pattern: /\b(energetic|energy|hype|turn up|party|dance|club|upbeat|fast|loud|vibe|bounce|lit)\b/i, themes: ['celebration'] },
  { mood: 'happy', pattern: /\b(happy|joy\w*|cheerful|bright|good mood|sunny|uplift\w*|smile|feel good)\b/i, themes: ['celebration', 'gratitude'] },
  { mood: 'relaxed', pattern: /\b(relax\w*|chill|calm|soft|peace\w*|quiet|slow|unwind|sleep|mellow|easy|cozy)\b/i, themes: ['reflection'] },
  { mood: 'romantic', pattern: /\b(romantic|love|date|sweet|intimate|lover|crush|cuddle|sensual|passion)\b/i, themes: ['love'] },
  { mood: 'heartbroken', pattern: /\b(heartbr\w*|sad|cry|lonely|miss\w*|hurt|pain|breakup|broken|tears|blue)\b/i, themes: ['heartbreak', 'reflection'] },
  { mood: 'reflective', pattern: /\b(reflect\w*|think\w*|deep|introspect\w*|midnight|late night|rain|alone|thoughtful)\b/i, themes: ['reflection'] },
  { mood: 'focus', pattern: /\b(focus|study|work|code|coding|read\w*|concentrat\w*|instrumental|ambient|lofi|lo-fi)\b/i, themes: ['reflection'] },
  { mood: 'nostalgic', pattern: /\b(nostalg\w*|throwback|old school|classic|retro|memories|90s|2000s|vintage|roots)\b/i, themes: ['reflection'] },
  { mood: 'inspirational', pattern: /\b(inspir\w*|hope|encourage\w*|faith|overcome|strength|blessed|grateful|thankful)\b/i, themes: ['hope', 'gratitude', 'motivation'] },
  { mood: 'celebration', pattern: /\b(celebrat\w*|victory|wedding|owambe|festiv\w*|weekend|friday|cheers|jubilee)\b/i, themes: ['celebration', 'gratitude'] },
]

const GENRE_KEYWORDS: Array<{ genre: string; pattern: RegExp }> = [
  { genre: 'Afrobeats', pattern: /\b(afrobeats?|afropop|naija pop|afro[\s-]?fusion)\b/i },
  { genre: 'Amapiano', pattern: /\b(amapiano|piano)\b/i },
  { genre: 'Gospel', pattern: /\b(gospel|worship|praise|christian|afrogospel)\b/i },
  { genre: 'Highlife', pattern: /\b(highlife)\b/i },
  { genre: 'R&B', pattern: /\b(r&b|rnb|soul|neo[\s-]?soul)\b/i },
  { genre: 'Hip-Hop', pattern: /\b(hip[\s-]?hop|rap|trap|drill)\b/i },
  { genre: 'Pop', pattern: /\b(pop)\b/i },
  { genre: 'Jazz', pattern: /\b(jazz|lo[\s-]?fi|lofi)\b/i },
  { genre: 'Acoustic', pattern: /\b(acoustic|folk|unplugged)\b/i },
  { genre: 'Electronic', pattern: /\b(electronic|house|edm|deep house|dancehall|reggae)\b/i },
]

const REGION_KEYWORDS: Array<{ region: string; pattern: RegExp }> = [
  { region: 'Nigeria', pattern: /\b(nigeria\w*|naija|lagos|abuja|yoruba|igbo|hausa|pidgin|owambe)\b/i },
  { region: 'Ghana', pattern: /\b(ghana\w*|accra)\b/i },
  { region: 'South Africa', pattern: /\b(south africa\w*|mzansi|joburg)\b/i },
  { region: 'Africa', pattern: /\b(africa\w*|afro)\b/i },
  { region: 'Global', pattern: /\b(foreign|international|american|uk|british|global|western)\b/i },
]

const LANGUAGE_KEYWORDS: Array<{ language: string; pattern: RegExp }> = [
  { language: 'Yoruba', pattern: /\b(yoruba)\b/i },
  { language: 'Igbo', pattern: /\b(igbo)\b/i },
  { language: 'Pidgin', pattern: /\b(pidgin)\b/i },
  { language: 'French', pattern: /\b(french|francophone)\b/i },
  { language: 'Spanish', pattern: /\b(spanish|latin)\b/i },
  { language: 'English', pattern: /\b(english)\b/i },
]

/**
 * Fast, deterministic local preference parser used both offline and as an instant fallback
 * whenever OpenAI/Gemini are unavailable or rate-limited.
 */
export function parseVibePromptLocally(prompt: string): VibePreferences {
  const clean = prompt.trim()
  const moods: VibeMoodId[] = []
  const themes: LyricTheme[] = []

  for (const entry of MOOD_KEYWORDS) {
    if (entry.pattern.test(clean)) {
      if (!moods.includes(entry.mood)) moods.push(entry.mood)
      for (const theme of entry.themes) {
        if (!themes.includes(theme)) themes.push(theme)
      }
    }
  }

  const genres = GENRE_KEYWORDS.filter((g) => g.pattern.test(clean)).map((g) => g.genre)
  const region = REGION_KEYWORDS.find((r) => r.pattern.test(clean))?.region ?? 'unknown'
  const language = LANGUAGE_KEYWORDS.find((l) => l.pattern.test(clean))?.language ?? 'unknown'

  let energy: VibeEnergy = 'unknown'
  if (/\b(high energy|energetic|hype|fast|party|workout|gym|club|dance|lit|motivated)\b/i.test(clean)) {
    energy = 'high'
  } else if (/\b(calm|chill|soft|slow|quiet|sleep|relaxed|heartbroken|sad|midnight|acoustic)\b/i.test(clean)) {
    energy = 'low'
  } else if (/\b(steady|focus|work|drive|groove|worship|medium)\b/i.test(clean)) {
    energy = 'medium'
  }

  const gospelOnly = /\b(gospel|worship|praise|christian|church|hymn)\b/i.test(clean) && !/\b(secular|afrobeats|club|party)\b/i.test(clean)

  return {
    mood: moods.slice(0, 3),
    genre: genres.slice(0, 4),
    region,
    energy,
    language,
    lyricThemes: themes.slice(0, 3),
    gospelOnly,
    source: 'local',
    rawPrompt: clean,
  }
}

/**
 * Calls `/api/vibe-interpret` (OpenAI primary -> Gemini fallback -> local parser)
 * with caching and concurrent request deduplication.
 */
export async function interpretVibePrompt(prompt: string, signal?: AbortSignal): Promise<VibePreferences> {
  const clean = prompt.trim()
  if (!clean) return parseVibePromptLocally('')

  const cacheKey = clean.toLowerCase()
  const cached = promptCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }

  const existing = inFlight.get(cacheKey)
  if (existing) return existing

  const job = (async (): Promise<VibePreferences> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8500)
    const onAbort = () => controller.abort()
    signal?.addEventListener('abort', onAbort, { once: true })

    try {
      const res = await fetch('/api/vibe-interpret', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: clean }),
      })

      if (res.ok) {
        const data = (await res.json()) as Partial<VibePreferences> & { fallback?: boolean }
        if (!data.fallback && (Array.isArray(data.mood) || Array.isArray(data.genre))) {
          const merged: VibePreferences = {
            mood: Array.isArray(data.mood) && data.mood.length > 0 ? data.mood : parseVibePromptLocally(clean).mood,
            genre: Array.isArray(data.genre) ? data.genre : [],
            region: data.region || 'unknown',
            energy: data.energy || 'unknown',
            language: data.language || 'unknown',
            lyricThemes: Array.isArray(data.lyricThemes) ? data.lyricThemes : [],
            gospelOnly: Boolean(data.gospelOnly),
            suggestedArtists: Array.isArray(data.suggestedArtists) ? data.suggestedArtists : [],
            keywords: Array.isArray(data.keywords) ? data.keywords : [],
            source: data.source === 'openai' || data.source === 'gemini' ? data.source : 'local',
            rawPrompt: clean,
          }
          promptCache.set(cacheKey, { value: merged, expiresAt: Date.now() + CACHE_TTL_MS })
          return merged
        }
      }
    } catch {
      // Graceful fallback to local parser
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }

    const local = parseVibePromptLocally(clean)
    promptCache.set(cacheKey, { value: local, expiresAt: Date.now() + 5 * 60 * 1000 })
    return local
  })().finally(() => {
    inFlight.delete(cacheKey)
  })

  inFlight.set(cacheKey, job)
  return job
}
