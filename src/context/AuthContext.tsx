import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getSessionUser, onAuthStateChange, signOut as authSignOut, type AuthUser } from '../auth'
import { initialAuthReturn, isSupabaseConfigured } from '../supabase'
import { AUTH_ROUTES, navigateTo } from '../routes'
import { AuthContext, type AuthContextValue } from './useAuth'

// Local-only preview user. The dev server opens with ?preview=1 without sign-in.
// A production build never creates it, because import.meta.env.DEV is false there.
const previewUser: AuthUser | null =
  import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1'
    ? { id: 'preview-guest', name: 'Preview Guest', email: 'preview@local' }
    : null

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(previewUser)
  const [loading, setLoading] = useState(!previewUser)
  // A password reset link signs the listener in for one job: choose a new password.
  const [recovering, setRecovering] = useState(() => initialAuthReturn.recovery)

  useEffect(() => {
    if (previewUser) return
    let active = true

    void getSessionUser()
      .then((sessionUser) => {
        if (!active) return
        setUser(sessionUser)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const unsubscribe = onAuthStateChange((nextUser, event) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY') {
        setRecovering(true)
        navigateTo(AUTH_ROUTES.resetPassword, { replace: true })
      }
      if (event === 'SIGNED_OUT') {
        setRecovering(false)
      }
      setUser(nextUser)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const finishRecovery = useCallback(() => {
    setRecovering(false)
  }, [])

  const signOut = useCallback(async () => {
    await authSignOut()
    setRecovering(false)
    setUser(null)
    navigateTo(AUTH_ROUTES.login, { replace: true })
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      recovering,
      isConfigured: isSupabaseConfigured,
      setUser,
      finishRecovery,
      signOut,
    }),
    [user, loading, recovering, finishRecovery, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
