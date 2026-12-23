import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import type { AdminAuthState, AdminProfile } from '@/types'
import { AuthContext, type AuthActionResult, type AuthContextValue } from './authContext'

const ACCESS_DENIED_MESSAGE =
  'Akses ditolak. Akun ini tidak terdaftar sebagai admin pada public.admin_profiles.'

const INITIAL_STATE: AdminAuthState = supabase
  ? { status: 'loading', userId: null, email: null, profile: null, errorMessage: null }
  : { status: 'unconfigured', userId: null, email: null, profile: null, errorMessage: null }

function sanitizeAuthError(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
}

async function fetchAdminProfile(userId: string): Promise<AdminProfile | null> {
  if (!supabase) return null

  // Admin authorization comes strictly from public.admin_profiles (protected by RLS), never user_metadata.
  const { data, error } = await supabase
    .from('admin_profiles')
    .select('id, display_name, organization, created_at')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }

  if (!data) return null

  return {
    id: data.id,
    displayName: data.display_name,
    organization: data.organization,
    createdAt: data.created_at,
  }
}

export interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [state, setState] = useState<AdminAuthState>(INITIAL_STATE)
  const requestIdRef = useRef(0)
  const activeHydrationUserRef = useRef<string | null>(null)
  // Preserve denial or profile-verification errors across the forced SIGNED_OUT event.
  const pendingErrorRef = useRef<string | null>(null)

  const failAndSignOut = useCallback(async (message: string): Promise<AuthActionResult> => {
    const safeMessage = sanitizeAuthError(message)
    pendingErrorRef.current = safeMessage
    setState({
      status: 'error',
      userId: null,
      email: null,
      profile: null,
      errorMessage: safeMessage,
    })

    if (supabase) {
      try {
        await supabase.auth.signOut()
      } catch {
        // Keep the denied state even if remote sign-out fails.
      }
    }

    return { ok: false, error: safeMessage }
  }, [])

  const hydrateSession = useCallback(
    async (userId: string, email: string | null): Promise<AuthActionResult> => {
      const requestId = ++requestIdRef.current
      activeHydrationUserRef.current = userId
      pendingErrorRef.current = null

      setState({
        status: 'loading',
        userId,
        email,
        profile: null,
        errorMessage: null,
      })

      try {
        const profile = await fetchAdminProfile(userId)
        if (requestIdRef.current !== requestId) {
          return { ok: false, error: null }
        }

        if (!profile) {
          return await failAndSignOut(ACCESS_DENIED_MESSAGE)
        }

        setState({
          status: 'authenticated',
          userId,
          email,
          profile,
          errorMessage: null,
        })
        return { ok: true, error: null }
      } catch (error) {
        if (requestIdRef.current !== requestId) {
          return { ok: false, error: null }
        }

        const reason =
          error instanceof Error
            ? `Gagal memverifikasi profil admin: ${error.message}`
            : 'Gagal memverifikasi profil admin.'
        return await failAndSignOut(reason)
      } finally {
        if (requestIdRef.current === requestId) {
          activeHydrationUserRef.current = null
        }
      }
    },
    [failAndSignOut],
  )

  useEffect(() => {
    if (!supabase) return

    let active = true

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setState({
            status: 'error',
            userId: null,
            email: null,
            profile: null,
            errorMessage: sanitizeAuthError(error.message),
          })
          return
        }

        const user = data.session?.user
        if (!user) {
          setState({
            status: 'unauthenticated',
            userId: null,
            email: null,
            profile: null,
            errorMessage: null,
          })
          return
        }

        void hydrateSession(user.id, user.email ?? null)
      })
      .catch((error: unknown) => {
        if (!active) return
        setState({
          status: 'error',
          userId: null,
          email: null,
          profile: null,
          errorMessage: sanitizeAuthError(
            error instanceof Error ? error.message : 'Gagal membaca sesi login.',
          ),
        })
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      const user = session?.user

      if (!user) {
        requestIdRef.current += 1
        activeHydrationUserRef.current = null
        const preservedError = pendingErrorRef.current
        pendingErrorRef.current = null

        if (preservedError) {
          setState({
            status: 'error',
            userId: null,
            email: null,
            profile: null,
            errorMessage: preservedError,
          })
          return
        }

        setState({
          status: 'unauthenticated',
          userId: null,
          email: null,
          profile: null,
          errorMessage: null,
        })
        return
      }

      if (event === 'TOKEN_REFRESHED') {
        return
      }

      if (activeHydrationUserRef.current === user.id) {
        return
      }

      void hydrateSession(user.id, user.email ?? null)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [hydrateSession])

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          error:
            'Supabase belum dikonfigurasi. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.',
        }
      }

      pendingErrorRef.current = null
      const normalizedEmail = email.trim()
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      })

      if (error || !data.user) {
        const message = sanitizeAuthError(
          error?.message || 'Gagal masuk. Periksa kembali email dan kata sandi Anda.',
        )
        setState({
          status: 'unauthenticated',
          userId: null,
          email: null,
          profile: null,
          errorMessage: message,
        })
        return { ok: false, error: message }
      }

      return await hydrateSession(data.user.id, data.user.email ?? null)
    },
    [hydrateSession],
  )

  const refreshProfile = useCallback(async () => {
    if (!supabase || !state.userId) return
    await hydrateSession(state.userId, state.email)
  }, [hydrateSession, state.email, state.userId])

  const signOut = useCallback(async (): Promise<{ error: string | null }> => {
    if (!supabase) return { error: 'Supabase belum dikonfigurasi.' }
    pendingErrorRef.current = null
    const { error } = await supabase.auth.signOut()
    if (error) {
      return { error: sanitizeAuthError(error.message) }
    }
    return { error: null }
  }, [])

  const clearError = useCallback(() => {
    pendingErrorRef.current = null
    setState((prev) => ({
      ...prev,
      status: prev.status === 'error' ? 'unauthenticated' : prev.status,
      errorMessage: null,
    }))
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      signIn,
      refreshProfile,
      signOut,
      clearError,
    }),
    [state, signIn, refreshProfile, signOut, clearError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
