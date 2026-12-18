import type { AuthUser } from './auth'

export type BannerTheme = 'emerald' | 'midnight' | 'sunset' | 'royal'

export type UserProfile = {
  displayName: string
  handle: string
  bio: string
  location: string
  role: 'creator' | 'listener'
  banner: BannerTheme
  avatar: string
}

export function defaultProfileForUser(user: AuthUser): UserProfile {
  const baseHandle = (user.name || user.email.split('@')[0] || 'ziteuser')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20) || 'ziteuser'
  return {
    displayName: user.name || 'Zite Listener',
    handle: baseHandle,
    bio: 'Streaming and discovering music on Zite.',
    location: 'Lagos, Nigeria',
    role: 'creator',
    banner: 'emerald',
    avatar: '',
  }
}
