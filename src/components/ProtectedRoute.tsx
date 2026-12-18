import { useEffect, type ReactNode } from 'react'
import { useAuth } from '../context/useAuth'
import { AUTH_ROUTES, buildLoginPath, getNextPathFromSearch, navigateTo, useRouterLocation } from '../routes'
import { hasStoredAuthSession, initialAuthReturn } from '../supabase'
import { ZiteSplash } from './ZiteBrand'

const SilentScreen = () => <div className="boot-blank" aria-hidden="true" />

/**
 * Guards private app routes. Redirects unauthenticated visitors to /login?next=...
 * and sends active password-recovery sessions to /reset-password.
 * Only shows the Zite logo splash when a signed-in user is entering the app directly.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading, recovering } = useAuth()
  const { pathname, search } = useRouterLocation()

  useEffect(() => {
    if (loading) return
    if (recovering) {
      navigateTo(AUTH_ROUTES.resetPassword, { replace: true })
      return
    }
    if (!user) {
      navigateTo(buildLoginPath(pathname + search), { replace: true })
    }
  }, [loading, recovering, user, pathname, search])

  if (loading && !recovering && hasStoredAuthSession()) {
    return <ZiteSplash />
  }

  if (loading || recovering || !user) {
    return <SilentScreen />
  }

  return <>{children}</>
}

/**
 * Guards public auth routes (/login, /signup). Redirects already signed-in users
 * back to their requested ?next= route (or /).
 */
export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading, recovering } = useAuth()
  const { search } = useRouterLocation()

  useEffect(() => {
    if (loading) return
    if (recovering) {
      navigateTo(AUTH_ROUTES.resetPassword, { replace: true })
      return
    }
    if (user) {
      navigateTo(getNextPathFromSearch(search), { replace: true })
    }
  }, [loading, recovering, user, search])

  if (user && !recovering) {
    return <ZiteSplash />
  }

  if (loading || recovering) {
    return <SilentScreen />
  }

  return <>{children}</>
}

/**
 * Handles /auth/callback returns from Supabase OAuth, magic links, and email verification.
 */
export function AuthCallbackRoute() {
  const { user, loading, recovering } = useAuth()
  const { search } = useRouterLocation()

  useEffect(() => {
    if (loading) return
    if (recovering) {
      navigateTo(AUTH_ROUTES.resetPassword, { replace: true })
      return
    }
    if (user) {
      navigateTo(getNextPathFromSearch(search), { replace: true })
      return
    }
    navigateTo(AUTH_ROUTES.login, { replace: true })
  }, [loading, recovering, user, search])

  if (!recovering && (user || initialAuthReturn.hasSession || hasStoredAuthSession())) {
    return <ZiteSplash />
  }

  return <SilentScreen />
}
