import { createContext, useContext } from 'react'
import type { AuthUser } from '../auth'

export type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  recovering: boolean
  isConfigured: boolean
  setUser: (user: AuthUser | null) => void
  finishRecovery: () => void
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside an <AuthProvider>.')
  }
  return ctx
}
