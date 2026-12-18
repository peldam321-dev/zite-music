import { lazy, Suspense, useEffect, useState } from 'react'
import AuthScreen from './components/AuthScreen'
import LegalPage from './components/LegalPage'
import { AuthCallbackRoute, ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute'
import { ZiteSplash } from './components/ZiteBrand'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import type { AuthUser } from './auth'
import { AUTH_ROUTES, getNextPathFromSearch, navigateTo, useRouterLocation } from './routes'
import { hasStoredAuthSession } from './supabase'

// Lazy-load the main Workspace (and the 500KB+ music catalog) so /login and /signup
// render instantly for signed-out visitors even under heavy traffic or slow mobile connections.
const Workspace = lazy(() => import('./Workspace'))

function ProtectedWorkspace({ enteringHome }: { enteringHome: boolean }) {
  const { user, signOut } = useAuth()
  if (!user) return null
  if (enteringHome) return <ZiteSplash />
  return (
    <Suspense fallback={<ZiteSplash />}>
      <Workspace key={user.id} user={user} onSignOut={() => { void signOut() }} />
    </Suspense>
  )
}

function AppRoutes() {
  const { user, loading, setUser, finishRecovery, recovering } = useAuth()
  const { pathname, search } = useRouterLocation()
  const [enteringHome, setEnteringHome] = useState(() => hasStoredAuthSession())

  useEffect(() => {
    if (!enteringHome) return
    const timer = window.setTimeout(() => setEnteringHome(false), 1150)
    return () => window.clearTimeout(timer)
  }, [enteringHome])

  const handleAuthenticated = (authenticatedUser: AuthUser) => {
    setEnteringHome(true)
    setUser(authenticatedUser)
    navigateTo(getNextPathFromSearch(search), { replace: true })
  }

  const handleRecoveryDone = () => {
    finishRecovery()
    navigateTo(`${AUTH_ROUTES.login}?reset=done`, { replace: true })
  }

  if (pathname === '/privacy') {
    return <LegalPage kind="privacy" />
  }

  if (pathname === '/terms') {
    return <LegalPage kind="terms" />
  }

  if (pathname === AUTH_ROUTES.callback) {
    return <AuthCallbackRoute />
  }

  if (recovering || pathname === AUTH_ROUTES.resetPassword) {
    if (loading) return <div className="boot-blank" aria-hidden="true" />
    return (
      <AuthScreen
        initialMode="reset"
        hasRecoverySession={Boolean(user)}
        onAuthenticated={handleAuthenticated}
        onRecoveryDone={handleRecoveryDone}
      />
    )
  }

  if (pathname === AUTH_ROUTES.login || pathname === AUTH_ROUTES.signup) {
    const modeParam = new URLSearchParams(search).get('mode')
    const initialMode =
      pathname === AUTH_ROUTES.login || modeParam === 'signin'
        ? 'signin'
        : 'signup'
    return (
      <PublicOnlyRoute>
        <AuthScreen
          key={initialMode}
          initialMode={initialMode}
          onAuthenticated={handleAuthenticated}
          onRecoveryDone={handleRecoveryDone}
        />
      </PublicOnlyRoute>
    )
  }

  return (
    <ProtectedRoute>
      <ProtectedWorkspace enteringHome={enteringHome} />
    </ProtectedRoute>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}

export default App
