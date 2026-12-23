import { createContext, useContext } from 'react'
import type { AdminAuthState } from '@/types'

export interface AuthActionResult {
  ok: boolean
  error: string | null
}

export interface AuthContextValue extends AdminAuthState {
  signIn: (email: string, password: string) => Promise<AuthActionResult>
  refreshProfile: () => Promise<void>
  signOut: () => Promise<{ error: string | null }>
  clearError: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.')
  }
  return context
}
