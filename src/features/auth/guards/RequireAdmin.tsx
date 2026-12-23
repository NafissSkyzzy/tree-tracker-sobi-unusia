import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/app/providers/authContext'
import { ErrorState, LoadingState } from '@/components/ui'

export interface RequireAdminProps {
  children: ReactNode
}

// Client-side guard improves UX only; enforce real authorization via Supabase RLS on admin_profiles and trees.
export function RequireAdmin({ children }: RequireAdminProps) {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center px-4 py-12">
        <LoadingState label="Memeriksa sesi admin..." className="w-full" />
      </main>
    )
  }

  if (auth.status === 'unconfigured') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center px-4 py-12">
        <ErrorState
          title="Autentikasi admin belum dikonfigurasi"
          message="Atur nilai VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY yang valid di .env.local sebelum masuk."
          action={
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink no-underline hover:border-forest hover:bg-forest-tint"
            >
              Kembali ke beranda
            </Link>
          }
          className="w-full"
        />
      </main>
    )
  }

  if (auth.status === 'error') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center px-4 py-12">
        <ErrorState
          title="Akses ditolak"
          message={
            auth.errorMessage ??
            'Akun Anda tidak memiliki profil admin yang terdaftar.'
          }
          action={
            <div className="flex flex-wrap gap-3">
              <Link
                to="/admin/login"
                className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border border-forest bg-forest px-4 py-2 text-sm font-medium text-surface no-underline hover:bg-forest-hover"
              >
                Kembali ke login admin
              </Link>
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink no-underline hover:border-forest hover:bg-forest-tint"
              >
                Kembali ke beranda
              </Link>
            </div>
          }
          className="w-full"
        />
      </main>
    )
  }

  if (auth.status === 'unauthenticated' || !auth.profile) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />
  }

  return <>{children}</>
}
