import type { User } from '@supabase/supabase-js'
import { initialAuthReturn, requireSupabase, supabase } from './supabase'

export type AuthUser = {
  id: string
  name: string
  email: string
}

/** An auth error with Supabase's own error code kept for the caller. */
export class AuthFailure extends Error {
  code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'AuthFailure'
    this.code = code
  }
}

const REMEMBER_KEY = 'zite:remember'
const TRANSIENT_KEY = 'zite:transient-session'

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

const toAuthUser = (user: User): AuthUser => {
  const metadata = (user.user_metadata || {}) as { full_name?: unknown; name?: unknown }
  const metaName = typeof metadata.full_name === 'string'
    ? metadata.full_name.trim()
    : typeof metadata.name === 'string'
      ? metadata.name.trim()
      : ''
  const fallbackName = (user.email || 'Listener').split('@')[0]
  return {
    id: user.id,
    name: metaName || fallbackName,
    email: user.email || '',
  }
}

/** Turn Supabase's terse auth messages into something friendlier. */
const friendlyAuthError = (message: string) => {
  const normalized = message.toLowerCase()
  if (normalized.includes('invalid login credentials')) return 'That email and password do not match an account.'
  if (normalized.includes('token has expired') || normalized.includes('expired')) {
    return 'That code has expired. Tap “Send a new code” to get a fresh one.'
  }
  if (normalized.includes('invalid token') || normalized.includes('invalid otp') || normalized.includes('token is invalid')) {
    return 'That code is not correct. Check the newest email from Zite and try again.'
  }
  if (normalized.includes('signups not allowed') || normalized.includes('signup is disabled')) {
    return 'New accounts are paused right now. Please try again later.'
  }
  if (normalized.includes('email address not authorized')) {
    return 'This email address cannot receive codes right now. Please try another email.'
  }
  if (normalized.includes('provider is not enabled') || normalized.includes('unsupported provider')) {
    return 'Google sign-in is not switched on yet. Please use your email and password instead.'
  }
  if (normalized.includes('email rate limit') || normalized.includes('over_email_send_rate_limit')) {
    return 'Too many emails went out just now. Please wait a few minutes and try again.'
  }
  if (normalized.includes('password should be at least') || normalized.includes('password is too short')) {
    return 'Use at least 8 characters for your password.'
  }
  if (normalized.includes('email not confirmed')) {
    return 'Verify your email first. Enter the 6-digit code we emailed you, or ask for a new code.'
  }
  if (normalized.includes('already registered') || normalized.includes('user already')) {
    return 'That email already has an account. Sign in instead.'
  }
  if (normalized.includes('same password') || normalized.includes('different from the old')) {
    return 'Choose a password you have not used before.'
  }
  if (normalized.includes('auth session missing') || normalized.includes('session missing')) {
    return 'That link has expired. Ask for a new password reset email.'
  }
  if (normalized.includes('email address') && normalized.includes('is invalid')) {
    return 'Enter a real email address. Some test domains, such as example.com, are blocked.'
  }
  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'Could not reach Supabase. Check your internet connection and your project URL.'
  }
  return message
}

const rememberDevice = (remember: boolean) => {
  if (remember) {
    localStorage.setItem(REMEMBER_KEY, '1')
    sessionStorage.removeItem(TRANSIENT_KEY)
  } else {
    localStorage.removeItem(REMEMBER_KEY)
    sessionStorage.setItem(TRANSIENT_KEY, '1')
  }
}

/**
 * Email a one-time 6-digit code. There is no password: a new account is made
 * the first time an email asks for a code, so sign-up and sign-in are one step.
 */
export async function sendEmailCode({ email, name }: { email: string; name?: string }): Promise<void> {
  const cleanEmail = email.trim().toLowerCase()
  const cleanName = (name ?? '').trim()
  if (!isValidEmail(cleanEmail)) throw new Error('Please enter a valid email address.')
  if (cleanName.length > 0 && cleanName.length < 2) throw new Error('Please enter your full name.')

  const client = requireSupabase()
  const { error } = await client.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      shouldCreateUser: true,
      data: cleanName ? { full_name: cleanName } : undefined,
      emailRedirectTo: typeof window === 'undefined' ? undefined : window.location.origin,
    },
  })

  if (error) throw new Error(friendlyAuthError(error.message))
}

/** Sign up or sign in with a Google account. The page leaves Zite for Google, then comes back. */
export async function continueWithGoogle(): Promise<void> {
  const client = requireSupabase()
  // Remember this browser now, so the session survives the trip through Google.
  rememberDevice(true)

  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window === 'undefined' ? undefined : window.location.origin,
      queryParams: { prompt: 'select_account' },
    },
  })

  if (error) throw new Error(friendlyAuthError(error.message))
}

/** Swap the emailed 6-digit code for a real session. */
export async function verifyEmailCode({
  email,
  token,
  remember = true,
}: {
  email: string
  token: string
  remember?: boolean
}): Promise<AuthUser> {
  const cleanEmail = email.trim().toLowerCase()
  const cleanToken = token.replace(/\D/g, '')
  if (!isValidEmail(cleanEmail)) throw new Error('Please enter a valid email address.')
  if (cleanToken.length !== 6) throw new Error('Enter the 6-digit code from your email.')

  const client = requireSupabase()
  const { data, error } = await client.auth.verifyOtp({ email: cleanEmail, token: cleanToken, type: 'email' })

  if (error) throw new Error(friendlyAuthError(error.message))
  if (!data.user) throw new Error('We could not sign you in. Please ask for a new code.')

  rememberDevice(remember)
  return toAuthUser(data.user)
}

const authOrigin = () => (typeof window === 'undefined' ? undefined : window.location.origin)

export type PasswordSignUp = {
  status: 'signed_in' | 'verify' | 'exists'
  user: AuthUser | null
}

/** Create a real Supabase account with an email and a password. */
export async function signUpWithPassword({
  name,
  email,
  password,
}: {
  name: string
  email: string
  password: string
}): Promise<PasswordSignUp> {
  const cleanName = name.trim().replace(/\s+/g, ' ')
  const cleanEmail = email.trim().toLowerCase()
  if (cleanName.length < 2) throw new Error('Enter your full name.')
  if (cleanName.length > 60) throw new Error('Use 60 characters or fewer for your name.')
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.')
  if (password.length < 8) throw new Error('Use at least 8 characters for your password.')

  const client = requireSupabase()
  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        full_name: cleanName,
        display_name: cleanName,
        terms_accepted: true,
        terms_accepted_at: new Date().toISOString(),
      },
      emailRedirectTo: authOrigin(),
    },
  })

  if (error) throw new AuthFailure(friendlyAuthError(error.message), error.code)

  // Supabase hides a repeated sign-up by returning a user with no identities.
  if (data.user && (data.user.identities?.length ?? 0) === 0) return { status: 'exists', user: null }

  // The account exists from here on, even if a new email cannot be sent.
  rememberDevice(true)
  if (data.session && data.user) return { status: 'signed_in', user: toAuthUser(data.user) }
  return { status: 'verify', user: null }
}

/** Sign in to an existing account with its email and password. */
export async function signInWithPassword({
  email,
  password,
  remember = true,
}: {
  email: string
  password: string
  remember?: boolean
}): Promise<AuthUser> {
  const cleanEmail = email.trim().toLowerCase()
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.')
  if (password.length === 0) throw new Error('Enter your password.')

  const client = requireSupabase()
  const { data, error } = await client.auth.signInWithPassword({ email: cleanEmail, password })
  if (error) throw new AuthFailure(friendlyAuthError(error.message), error.code)
  if (!data.user) throw new Error('We could not sign you in. Please try again.')

  rememberDevice(remember)
  return toAuthUser(data.user)
}

/** Swap the emailed 6-digit sign-up code for a real session. */
export async function verifySignUpCode({
  email,
  token,
  remember = true,
}: {
  email: string
  token: string
  remember?: boolean
}): Promise<AuthUser> {
  const cleanEmail = email.trim().toLowerCase()
  const cleanToken = token.replace(/\D/g, '')
  if (!isValidEmail(cleanEmail)) throw new Error('Please enter a valid email address.')
  if (cleanToken.length !== 6) throw new Error('Enter the 6-digit code from your email.')

  const client = requireSupabase()
  const { data, error } = await client.auth.verifyOtp({ email: cleanEmail, token: cleanToken, type: 'signup' })

  if (error) throw new Error(friendlyAuthError(error.message))
  if (!data.user) throw new Error('We could not verify your email. Please ask for a new code.')

  rememberDevice(remember)
  return toAuthUser(data.user)
}

/** Send a fresh sign-up code for an account that is not verified yet. */
export async function resendVerificationEmail(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase()
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.')

  const client = requireSupabase()
  const { error } = await client.auth.resend({
    type: 'signup',
    email: cleanEmail,
    options: { emailRedirectTo: authOrigin() },
  })
  if (error) throw new AuthFailure(friendlyAuthError(error.message), error.code)
}

/** Email a password reset link. The link opens Zite and asks for a new password. */
export async function requestPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase()
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.')

  const client = requireSupabase()
  const origin = authOrigin()
  const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo: origin ? `${origin}/reset-password` : undefined,
  })
  if (error) throw new AuthFailure(friendlyAuthError(error.message), error.code)
}

/** Save a new password for the signed-in (or recovery) user. */
export async function updatePassword(password: string): Promise<AuthUser> {
  if (password.length < 8) throw new Error('Use at least 8 characters for your password.')

  const client = requireSupabase()
  const { data, error } = await client.auth.updateUser({ password })
  if (error) throw new AuthFailure(friendlyAuthError(error.message), error.code)
  if (!data.user) throw new Error('We could not save the new password. Ask for a new reset link.')
  return toAuthUser(data.user)
}

export async function signOut() {
  if (!supabase) return
  try {
    await supabase.auth.signOut()
  } finally {
    localStorage.removeItem(REMEMBER_KEY)
    sessionStorage.removeItem(TRANSIENT_KEY)
  }
}

let tokenHashHandled = false

export async function getSessionUser(): Promise<AuthUser | null> {
  if (!supabase) return null
  // A confirmation link, recovery link, or Google OAuth return arrives without our remember flag.
  if (initialAuthReturn.hasSession) rememberDevice(true)

  // Support Supabase email templates that pass ?token_hash=...&type=recovery|signup|email|magiclink
  if (initialAuthReturn.tokenHash && !tokenHashHandled) {
    tokenHashHandled = true
    const otpType = (initialAuthReturn.type || (initialAuthReturn.recovery ? 'recovery' : 'email')) as
      | 'recovery'
      | 'signup'
      | 'email'
      | 'magiclink'
    const { error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: initialAuthReturn.tokenHash,
      type: otpType,
    })
    if (verifyError) return null
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
  if (sessionError || !sessionData.session) return null

  const remembered = localStorage.getItem(REMEMBER_KEY) === '1'
  const transient = sessionStorage.getItem(TRANSIENT_KEY) === '1'
  if (!remembered && !transient && !initialAuthReturn.hasSession) {
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch {
      // A failed cleanup still leaves us signed out for this page load.
    }
    return null
  }

  // Validate the session with Supabase Auth so revoked or deleted users cannot stay signed in,
  // with a 6s timeout so congested mobile networks never leave listeners stuck on the boot screen.
  const userCheck = await Promise.race([
    supabase.auth.getUser(),
    new Promise<{ data: { user: null }; error: { status: number } }>((resolve) => {
      window.setTimeout(() => resolve({ data: { user: null }, error: { status: 408 } }), 6000)
    }),
  ])
  if (userCheck.error) {
    const status = typeof userCheck.error.status === 'number' ? userCheck.error.status : 0
    if (status === 401 || status === 403) {
      try {
        await supabase.auth.signOut({ scope: 'local' })
      } catch {
        // Ignore cleanup failure
      }
      localStorage.removeItem(REMEMBER_KEY)
      sessionStorage.removeItem(TRANSIENT_KEY)
      return null
    }
    // Network/timeout/429 failure: fall back to the local session user so listening still works.
    hydrateUserDataFromCloud(sessionData.session.user)
    return toAuthUser(sessionData.session.user)
  }

  const verifiedUser = userCheck.data.user ?? sessionData.session.user
  hydrateUserDataFromCloud(verifiedUser)
  return toAuthUser(verifiedUser)
}

/** Keeps the app in sync when Supabase signs the user in or out in another tab. */
export function onAuthStateChange(callback: (user: AuthUser | null, event: string) => void): () => void {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      if (localStorage.getItem(REMEMBER_KEY) !== '1' && sessionStorage.getItem(TRANSIENT_KEY) !== '1') {
        rememberDevice(true)
      }
    }
    if (session?.user) hydrateUserDataFromCloud(session.user)
    callback(session?.user ? toAuthUser(session.user) : null, event)
  })
  return () => data.subscription.unsubscribe()
}

export const userStorageKey = (userId: string, key: string) => `zite:${userId}:${key}`

const SYNCED_KEYS = new Set(['liked', 'playlists', 'playlist-tracks', 'downloads', 'premium'])
const MAX_SYNC_LIST_ITEMS = 200
const MAX_METADATA_BYTES = 10_000
let cloudSyncTimer: number | null = null
const lastSyncedSnapshotByUser = new Map<string, string>()

const buildBoundedSnapshot = (userId: string): Record<string, unknown> => {
  const snapshot: Record<string, unknown> = {}
  for (const key of SYNCED_KEYS) {
    const raw = localStorage.getItem(userStorageKey(userId, key))
    if (raw === null) continue
    try {
      const parsed: unknown = JSON.parse(raw)
      if ((key === 'liked' || key === 'downloads') && Array.isArray(parsed)) {
        snapshot[key] = parsed.slice(0, MAX_SYNC_LIST_ITEMS)
      } else {
        snapshot[key] = parsed
      }
    } catch {
      // Ignore malformed local cache
    }
  }
  return snapshot
}

/** Hydrate local cache from the signed-in Supabase user's auth metadata when logging in on a new device. */
const hydrateUserDataFromCloud = (user: User) => {
  const cloud = (user.user_metadata as { zite_state?: Record<string, unknown> } | undefined)?.zite_state
  if (!cloud || typeof cloud !== 'object') return
  for (const [key, value] of Object.entries(cloud)) {
    if (!SYNCED_KEYS.has(key)) continue
    const storageKey = userStorageKey(user.id, key)
    if (localStorage.getItem(storageKey) === null) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(value))
      } catch {
        // Ignore storage quota errors
      }
    }
  }
  try {
    lastSyncedSnapshotByUser.set(user.id, JSON.stringify(buildBoundedSnapshot(user.id)))
  } catch {
    // Ignore serialization errors
  }
}

const scheduleCloudSync = (userId: string) => {
  if (!supabase || userId === 'preview-guest' || typeof window === 'undefined') return
  if (cloudSyncTimer !== null) window.clearTimeout(cloudSyncTimer)
  cloudSyncTimer = window.setTimeout(() => {
    cloudSyncTimer = null
    if (!supabase) return
    const snapshot = buildBoundedSnapshot(userId)
    let serialized = ''
    try {
      serialized = JSON.stringify(snapshot)
    } catch {
      return
    }
    // Skip redundant Auth writes and guard JWT size against header overflow.
    if (serialized.length > MAX_METADATA_BYTES) return
    if (lastSyncedSnapshotByUser.get(userId) === serialized) return
    lastSyncedSnapshotByUser.set(userId, serialized)
    void supabase.auth.updateUser({ data: { zite_state: snapshot } }).catch(() => {
      lastSyncedSnapshotByUser.delete(userId)
    })
  }, 5000)
}

export function readUserData<T>(userId: string, key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(userStorageKey(userId, key))
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeUserData(userId: string, key: string, value: unknown) {
  const storageKey = userStorageKey(userId, key)
  let serialized: string
  try {
    serialized = JSON.stringify(value)
  } catch {
    return
  }
  try {
    // Do not write or schedule a Supabase Auth sync if nothing actually changed.
    if (localStorage.getItem(storageKey) === serialized) return
    localStorage.setItem(storageKey, serialized)
  } catch {
    // Ignore storage quota errors
  }
  if (SYNCED_KEYS.has(key)) scheduleCloudSync(userId)
}
