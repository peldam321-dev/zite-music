import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const publishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim()

/**
 * Read the auth details in the address bar before Supabase clears them.
 * An emailed confirmation or recovery link lands here with a token or an error.
 */
const readAuthReturn = () => {
  if (typeof window === 'undefined') {
    return {
      hasSession: false,
      recovery: false,
      linkError: '',
      linkErrorDescription: '',
      tokenHash: '',
      type: '',
    }
  }
  const searchParams = new URLSearchParams(window.location.search.replace(/^\?/, ''))
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const get = (key: string) => hashParams.get(key) || searchParams.get(key) || ''
  const type = get('type')
  const tokenHash = get('token_hash')
  const code = get('code')
  const accessToken = get('access_token')
  return {
    hasSession: Boolean(accessToken || code || tokenHash),
    recovery: type === 'recovery' || get('mode') === 'reset' || window.location.pathname === '/reset-password',
    linkError: get('error_code') || get('error'),
    linkErrorDescription: get('error_description'),
    tokenHash,
    type,
  }
}

export const initialAuthReturn = readAuthReturn()

/** True once VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) are present. */
export const isSupabaseConfigured = url.length > 0 && publishableKey.length > 0

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, publishableKey, {
      auth: {
        // Implicit flow is the Supabase default for client-only SPAs so email reset
        // and verification links work even when opened in a different browser or device.
        flowType: 'implicit',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not connected yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) to a .env.local file in the project root, then restart the dev server.',
    )
  }
  return supabase
}

/** True when a persisted Supabase auth session already exists on this device. */
export function hasStoredAuthSession(): boolean {
  if (typeof window === 'undefined') return false
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i)
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const val = window.localStorage.getItem(k)
        if (val && val.includes('access_token')) return true
      }
    }
  } catch {
    // ignore storage errors
  }
  return false
}
