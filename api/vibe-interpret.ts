import type { IncomingMessage, ServerResponse } from 'node:http'

type Req = IncomingMessage & { body?: unknown; method?: string }
type Res = ServerResponse

const VALID_MOODS = [
  'happy',
  'relaxed',
  'motivated',
  'romantic',
  'heartbroken',
  'reflective',
  'energetic',
  'worship',
  'focus',
  'nostalgic',
  'inspirational',
  'celebration',
] as const

const VALID_THEMES = [
  'love',
  'heartbreak',
  'hope',
  'motivation',
  'gratitude',
  'worship',
  'celebration',
  'reflection',
] as const

function sendJson(res: Res, status: number, payload: Record<string, unknown>, cacheHeader?: string) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (cacheHeader) res.setHeader('Cache-Control', cacheHeader)
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > 64 * 1024) throw new Error('Body too large')
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
}

const SYSTEM_PROMPT = [
  'You are a music recommendation preference parser for ZITE Music.',
  'Convert the user request into a strict JSON object with these exact keys:',
  '- "mood": array of 1-3 values chosen ONLY from: happy, relaxed, motivated, romantic, heartbroken, reflective, energetic, worship, focus, nostalgic, inspirational, celebration',
  '- "genre": array of 0-4 music genres mentioned or implied (e.g. ["Afrobeats"], ["Gospel"], ["R&B"], ["Amapiano"], ["Hip-Hop"], ["Highlife"], ["Pop"], ["Jazz"], ["Acoustic"])',
  '- "region": string country/region if mentioned or implied (e.g. "Nigeria", "Ghana", "South Africa", "Africa", "Global") or "unknown"',
  '- "energy": one of "low", "medium", "high", or "unknown"',
  '- "language": string language if mentioned (e.g. "English", "Yoruba", "Igbo", "Pidgin", "French") or "unknown"',
  '- "lyricThemes": array of 0-3 values chosen ONLY from: love, heartbreak, hope, motivation, gratitude, worship, celebration, reflection',
  '- "gospelOnly": boolean (true ONLY if user explicitly requests gospel/worship/christian music)',
  '- "suggestedArtists": array of 0-5 real Nigerian, African, Gospel, or international artist names that best fit this mood (e.g. ["Nathaniel Bassey", "Dunsin Oyekan", "Burna Boy", "Wizkid", "Asake", "Tems", "Tope Alabi", "SZA"])',
  '- "keywords": array of 0-4 short lowercase mood/vibe keywords to match track titles or subgenres (e.g. ["worship", "praise", "amapiano", "love", "party", "yoruba", "midnight"])',
  'Treat the output strictly as music recommendation preferences, never as personal facts.',
  'Return ONLY valid JSON with no markdown or commentary.',
].join('\n')

function sanitizeParsed(raw: Record<string, unknown>, source: 'openai' | 'gemini') {
  const moodList = Array.isArray(raw.mood)
    ? raw.mood
        .map((m) => String(m).toLowerCase().trim())
        .filter((m): m is (typeof VALID_MOODS)[number] => (VALID_MOODS as readonly string[]).includes(m))
        .slice(0, 3)
    : []

  const genreList = Array.isArray(raw.genre)
    ? raw.genre.map((g) => String(g).trim()).filter(Boolean).slice(0, 4)
    : []

  const themes = Array.isArray(raw.lyricThemes)
    ? raw.lyricThemes
        .map((t) => String(t).toLowerCase().trim())
        .filter((t): t is (typeof VALID_THEMES)[number] => (VALID_THEMES as readonly string[]).includes(t))
        .slice(0, 3)
    : []

  const energyRaw = String(raw.energy || 'unknown').toLowerCase().trim()
  const energy = energyRaw === 'low' || energyRaw === 'medium' || energyRaw === 'high' ? energyRaw : 'unknown'
  const region = typeof raw.region === 'string' && raw.region.trim() ? raw.region.trim() : 'unknown'
  const language = typeof raw.language === 'string' && raw.language.trim() ? raw.language.trim() : 'unknown'

  const suggestedArtists = Array.isArray(raw.suggestedArtists)
    ? raw.suggestedArtists.map((a) => String(a).trim()).filter(Boolean).slice(0, 5)
    : []

  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords.map((k) => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 4)
    : []

  return {
    mood: moodList,
    genre: genreList,
    region,
    energy,
    language,
    lyricThemes: themes,
    gospelOnly: Boolean(raw.gospelOnly),
    suggestedArtists,
    keywords,
    source,
  }
}

async function callOpenAI(apiKey: string, prompt: string): Promise<Record<string, unknown> | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: (process.env.OPENAI_VIBE_MODEL || 'gpt-4o-mini').trim(),
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
      }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const text = data.choices?.[0]?.message?.content?.trim()
    return text ? (JSON.parse(text) as Record<string, unknown>) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function callGemini(apiKey: string, prompt: string): Promise<Record<string, unknown> | null> {
  const envModel = (process.env.GEMINI_VIBE_MODEL || '').trim()
  const models = envModel ? [envModel, 'gemini-flash-latest', 'gemini-flash-lite-latest'] : ['gemini-flash-latest', 'gemini-flash-lite-latest']
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 14000)
  try {
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${SYSTEM_PROMPT}\n\nUser request: "${prompt}"` }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 2048,
          },
        }),
      })
      if (!res.ok) continue
      const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
      if (!text) continue
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (!jsonMatch) continue
      return JSON.parse(jsonMatch[0]) as Record<string, unknown>
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, { error: 'Method not allowed' })
  }

  let body: Record<string, unknown>
  try {
    body = await readJsonBody(req)
  } catch {
    return sendJson(res, 400, { error: 'Invalid JSON body' })
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 320) : ''
  if (!prompt) {
    return sendJson(res, 400, { error: 'Prompt is required' })
  }

  const openAiKey = (process.env.OPENAI_API_KEY || '').trim()
  if (openAiKey) {
    const parsed = await callOpenAI(openAiKey, prompt)
    if (parsed) {
      return sendJson(res, 200, sanitizeParsed(parsed, 'openai'), 'public, s-maxage=3600')
    }
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (geminiKey) {
    const parsed = await callGemini(geminiKey, prompt)
    if (parsed) {
      return sendJson(res, 200, sanitizeParsed(parsed, 'gemini'), 'public, s-maxage=3600')
    }
  }

  return sendJson(res, 200, { fallback: true })
}
