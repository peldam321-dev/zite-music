import type { IncomingMessage, ServerResponse } from 'node:http'

type Platform = 'android' | 'windows' | 'macos' | 'ios'

const FILE_MAP: Record<Exclude<Platform, 'ios'>, string> = {
  android: 'Zite-Android.apk',
  windows: 'Zite-Windows-Setup.exe',
  macos: 'Zite-macOS.dmg',
}

async function resolveVerifiedUrl(platform: Platform): Promise<string> {
  const explicit: Record<Platform, string> = {
    android: (process.env.ANDROID_APK_URL || process.env.VITE_ANDROID_APK_URL || '').trim(),
    windows: (process.env.WINDOWS_EXE_URL || process.env.VITE_WINDOWS_EXE_URL || '').trim(),
    macos: (process.env.MACOS_DMG_URL || process.env.VITE_MACOS_DMG_URL || '').trim(),
    ios: (process.env.IOS_APP_URL || process.env.VITE_IOS_APP_URL || '').trim(),
  }
  if (explicit[platform]) return explicit[platform]

  const repo = (process.env.GITHUB_REPO || process.env.VITE_GITHUB_REPO || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '')

  if (!repo || platform === 'ios') return ''

  // Direct HEAD check on GitHub Releases CDN (never hits the 60/hr unauthenticated GitHub REST API rate limit)
  const directUrl = `https://github.com/${repo}/releases/latest/download/${FILE_MAP[platform]}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 5000)
  try {
    const res = await fetch(directUrl, { method: 'HEAD', redirect: 'manual', signal: ctrl.signal })
    clearTimeout(timer)
    if (res.status === 302 || res.status === 301 || res.status === 200) {
      return directUrl
    }
    return ''
  } catch {
    clearTimeout(timer)
    return ''
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const host = req.headers.host || 'zite-music.vercel.app'
  const url = new URL(req.url || '/api/download', `https://${host}`)
  const rawPlatform = (url.searchParams.get('platform') || '').toLowerCase()
  const platform: Platform | null =
    rawPlatform === 'android' || rawPlatform === 'windows' || rawPlatform === 'macos' || rawPlatform === 'ios'
      ? rawPlatform
      : null

  if (!platform) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Invalid platform' }))
    return
  }

  const target = await resolveVerifiedUrl(platform)

  if (url.searchParams.get('check') === '1') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300')
    res.end(JSON.stringify({ available: Boolean(target), url: target || null }))
    return
  }

  if (!target) {
    res.statusCode = 302
    res.setHeader('Location', '/')
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return
  }

  res.statusCode = 302
  res.setHeader('Location', target)
  res.setHeader('Cache-Control', 'no-store')
  res.end()
}
