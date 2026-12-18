import { useEffect, useState } from 'react'

export const AUTH_ROUTES = {
  login: '/login',
  signup: '/signup',
  resetPassword: '/reset-password',
  callback: '/auth/callback',
} as const

const PUBLIC_AUTH_SET = new Set<string>(Object.values(AUTH_ROUTES))

const PAGE_TO_PATH: Record<string, string> = {
  Home: '/',
  Discover: '/discover',
  'New Releases': '/new-releases',
  Trending: '/trending',
  Mood: '/vibe',
  Create: '/create',
  Playlists: '/playlists',
  Downloads: '/downloads',
  Collection: '/collection',
  'Liked songs': '/liked',
  'Recently played': '/recent',
  Profile: '/profile',
  Settings: '/settings',
}

const PATH_TO_PAGE: Record<string, string> = Object.fromEntries(
  Object.entries(PAGE_TO_PATH).map(([page, path]) => [path, page]),
)

const NAVIGATE_EVENT = 'zite:navigate'

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/'
  return pathname.replace(/\/+$/, '') || '/'
}

export function isPublicAuthPath(pathname: string): boolean {
  return PUBLIC_AUTH_SET.has(normalizePathname(pathname))
}

/**
 * Validate a post-login redirect target so open redirects and auth loops are blocked.
 */
export function sanitizeNextPath(raw: string | null): string {
  if (!raw) return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/'
  }
  const pathOnly = normalizePathname(trimmed.split(/[?#]/)[0] || '/')
  if (isPublicAuthPath(pathOnly)) return '/'
  return trimmed
}

export function getNextPathFromSearch(search: string): string {
  const params = new URLSearchParams(search)
  return sanitizeNextPath(params.get('next'))
}

export function buildLoginPath(returnTo: string): string {
  const safeNext = sanitizeNextPath(returnTo)
  if (safeNext === '/') return AUTH_ROUTES.login
  return `${AUTH_ROUTES.login}?next=${encodeURIComponent(safeNext)}`
}

export function pageToPath(page: string): string {
  const mapped = PAGE_TO_PATH[page]
  if (mapped) return mapped
  return `/playlists/${encodeURIComponent(page)}`
}

export function pathToPage(pathname: string): string {
  const normalized = normalizePathname(pathname)
  if (normalized === '/mood') return 'Mood'
  if (normalized === '/add-song') return 'Create'
  if (PATH_TO_PAGE[normalized]) return PATH_TO_PAGE[normalized]
  if (normalized.startsWith('/playlists/')) {
    const encoded = normalized.slice('/playlists/'.length)
    try {
      const decoded = decodeURIComponent(encoded).trim()
      if (decoded) return decoded
    } catch {
      return 'Playlists'
    }
  }
  return 'Home'
}

export function navigateTo(to: string, options?: { replace?: boolean }) {
  if (typeof window === 'undefined') return
  const current = window.location.pathname + window.location.search
  if (current === to) return
  if (options?.replace) {
    window.history.replaceState({}, '', to)
  } else {
    window.history.pushState({}, '', to)
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
}

export function useRouterLocation(): { pathname: string; search: string } {
  const read = () => ({
    pathname: typeof window === 'undefined' ? '/' : normalizePathname(window.location.pathname),
    search: typeof window === 'undefined' ? '' : window.location.search,
  })
  const [loc, setLoc] = useState(read)

  useEffect(() => {
    const sync = () => setLoc(read())
    window.addEventListener('popstate', sync)
    window.addEventListener(NAVIGATE_EVENT, sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener(NAVIGATE_EVENT, sync)
    }
  }, [])

  return loc
}
