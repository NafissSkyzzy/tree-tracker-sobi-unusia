import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '@/app/providers/authContext'
import { BrandMark, Button, Card, FormField, Input, LoadingState } from '@/components/ui'

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Masukkan email admin Anda.')
    .refine((value) => /^[^\s@]+@[^\s@]+$/.test(value), {
      message: 'Masukkan alamat email yang valid.',
    }),
  password: z.string().min(1, 'Masukkan kata sandi Anda.'),
})

interface FieldErrors {
  email?: string | undefined
  password?: string | undefined
}

function resolveRedirectPath(state: unknown): string {
  if (
    typeof state === 'object' &&
    state !== null &&
    'from' in state &&
    typeof state.from === 'string' &&
    state.from.startsWith('/admin') &&
    state.from !== '/admin/login'
  ) {
    return state.from
  }
  return '/admin'
}

export function AdminLoginPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const redirectTo = resolveRedirectPath(location.state)

  if (auth.status === 'authenticated' && auth.profile) {
    return <Navigate to={redirectTo} replace />
  }

  const displayedError = formError ?? (auth.status === 'error' ? auth.errorMessage : null)
  const isUnconfigured = auth.status === 'unconfigured'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    const trimmedEmail = email.trim()
    const parsed = loginSchema.safeParse({ email: trimmedEmail, password })
    if (!parsed.success) {
      const nextErrors: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]
        if (key === 'email' && !nextErrors.email) nextErrors.email = issue.message
        if (key === 'password' && !nextErrors.password) nextErrors.password = issue.message
      }
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})
    setIsSubmitting(true)

    try {
      const result = await auth.signIn(parsed.data.email.trim(), parsed.data.password)
      if (!result.ok) {
        setFormError(result.error ?? 'Gagal masuk ke panel admin.')
        return
      }
      navigate(redirectTo, { replace: true })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center no-underline"
            aria-label="Beranda Tree Tracker"
          >
            <BrandMark />
          </Link>
          <Link
            to="/participant"
            className="inline-flex min-h-[44px] items-center text-sm font-medium text-forest underline underline-offset-4 hover:text-forest-hover"
          >
            Halaman Peserta
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 focus:outline-none sm:px-6"
      >
        {auth.status === 'loading' && !isSubmitting ? (
          <LoadingState label="Memeriksa sesi admin..." />
        ) : (
          <Card className="space-y-6">
            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
                Masuk Panel Admin
              </h1>
              <p className="text-sm leading-6 text-ink-secondary">
                Masuk menggunakan akun yang terdaftar pada{' '}
                <code className="font-mono text-xs text-ink">public.admin_profiles</code>.
                Peserta tidak memerlukan akun.
              </p>
            </div>

            {isUnconfigured ? (
              <p
                role="alert"
                className="rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg p-3 text-sm text-status-warning"
              >
                Variabel environment Supabase belum diisi atau tidak valid. Atur .env.local
                sebelum masuk.
              </p>
            ) : null}

            {displayedError ? (
              <p
                role="alert"
                className="rounded-[var(--radius-control)] border border-status-error-border bg-status-error-bg p-3 text-sm text-status-error"
              >
                {displayedError}
              </p>
            ) : null}

            <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
              <FormField id="admin-email" label="Email" error={fieldErrors.email}>
                <Input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  disabled={isSubmitting || isUnconfigured}
                  hasError={Boolean(fieldErrors.email)}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }))
                    }
                  }}
                  placeholder="Masukkan email admin"
                  aria-describedby={fieldErrors.email ? 'admin-email-error' : undefined}
                />
              </FormField>

              <FormField id="admin-password" label="Kata sandi" error={fieldErrors.password}>
                <div className="relative">
                  <Input
                    id="admin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    disabled={isSubmitting || isUnconfigured}
                    hasError={Boolean(fieldErrors.password)}
                    onChange={(event) => {
                      setPassword(event.target.value)
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }))
                      }
                    }}
                    placeholder="Masukkan kata sandi"
                    className="pr-12"
                    aria-describedby={fieldErrors.password ? 'admin-password-error' : undefined}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-pressed={showPassword}
                    disabled={isSubmitting || isUnconfigured}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center rounded-r-[var(--radius-control)] text-ink-secondary hover:text-ink disabled:text-ink-muted"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </FormField>

              <Button
                type="submit"
                size="lg"
                variant="primary"
                isLoading={isSubmitting}
                disabled={isUnconfigured}
                className="w-full"
              >
                {isSubmitting ? 'Memproses...' : 'Masuk ke Panel Admin'}
              </Button>
            </form>

            <p className="border-t border-border pt-4 text-xs leading-5 text-ink-muted">
              Akun admin dibuat secara terpisah dan tidak dapat didaftarkan dari halaman ini.
            </p>
          </Card>
        )}
      </main>
    </div>
  )
}
