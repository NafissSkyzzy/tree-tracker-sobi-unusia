import { useState, type FormEvent } from 'react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '@/app/providers/authContext'
import { BrandMark, GlobalPageLoader } from '@/components/ui'
import { BotanicalLeaf3D } from '@/components/ui/BotanicalLeaf3D'
import './AdminLoginPage.css'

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

  if (auth.status === 'loading' && !isSubmitting) {
    return <GlobalPageLoader />
  }

  const displayedError = formError ?? (auth.status === 'error' ? auth.errorMessage : null)
  const isUnconfigured = auth.status === 'unconfigured'
  const controlsDisabled = isSubmitting || isUnconfigured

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
    <div className="md3-login-canvas relative flex min-h-dvh flex-col overflow-x-clip">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      {/* Subtle decorative 3D botanical leaves pinned far off-center behind the card */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="md3-login-leaf-top absolute -left-20 -top-14 sm:-left-16 sm:-top-10 lg:-left-12 lg:top-2">
          <BotanicalLeaf3D
            width={220}
            height={220}
            className="h-[180px] w-[180px] sm:h-[230px] sm:w-[230px] lg:h-[270px] lg:w-[270px]"
          />
        </div>
        <div className="md3-login-leaf-bottom absolute -bottom-16 -right-16 sm:-bottom-12 sm:-right-10 lg:-bottom-10 lg:right-0">
          <BotanicalLeaf3D
            width={200}
            height={200}
            className="h-[160px] w-[160px] sm:h-[210px] sm:w-[210px] lg:h-[240px] lg:w-[240px]"
          />
        </div>
      </div>

      <header className="relative z-10 w-full">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-full px-2 no-underline transition-colors duration-150 hover:bg-[#164f20]/[0.06]"
            aria-label="Beranda Tree Tracker"
          >
            <BrandMark />
          </Link>

          <Link
            to="/participant"
            className="inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-bold text-[#164f20] no-underline transition-colors duration-150 hover:bg-[#164f20]/[0.08] active:bg-[#164f20]/[0.12]"
          >
            Halaman Peserta
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 pt-4 pb-12 focus:outline-none sm:px-0 sm:py-10"
      >
        <section
          aria-labelledby="admin-login-heading"
          className="md3-login-card px-6 py-8 sm:px-9 sm:py-10"
        >
          <div className="mb-7 space-y-2">
            <h1
              id="admin-login-heading"
              className="md3-login-heading text-[1.625rem] font-semibold leading-[1.24] tracking-[-0.015em] text-[#142618] sm:text-[1.75rem]"
            >
              Masuk Panel Admin
            </h1>
            <p className="text-[0.875rem] leading-[1.55] text-[#435847]">
              Masuk menggunakan akun admin terdaftar. Peserta tidak memerlukan akun.
            </p>
          </div>

          {isUnconfigured ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-[16px] border border-[#c7a35a] bg-[#fbf3e1] px-4 py-3 text-[0.8125rem] font-semibold leading-[1.45] text-[#6e4500]"
            >
              <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden="true" strokeWidth={2} />
              <p>
                Variabel environment Supabase belum diisi atau tidak valid. Atur .env.local
                sebelum masuk.
              </p>
            </div>
          ) : null}

          {displayedError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-[16px] border border-[#e3b2ad] bg-[#fbece8] px-4 py-3 text-[0.8125rem] font-semibold leading-[1.45] text-[#8c1d18]"
            >
              <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden="true" strokeWidth={2} />
              <p>{displayedError}</p>
            </div>
          ) : null}

          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
            <div className="space-y-1.5">
              <div className="md3-outlined-field">
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder=" "
                  value={email}
                  data-filled={email.length > 0 ? 'true' : 'false'}
                  disabled={controlsDisabled}
                  aria-invalid={Boolean(fieldErrors.email) || undefined}
                  aria-describedby={fieldErrors.email ? 'admin-email-error' : undefined}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }))
                    }
                  }}
                  className="md3-outlined-input"
                />
                <label htmlFor="admin-email" className="md3-outlined-label">
                  Email
                </label>
              </div>

              {fieldErrors.email ? (
                <p
                  id="admin-email-error"
                  role="alert"
                  className="flex items-center gap-1.5 px-3 text-[0.75rem] font-semibold leading-[1.4] text-[#ba1a1a]"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" strokeWidth={2} />
                  <span>{fieldErrors.email}</span>
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="md3-outlined-field">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder=" "
                  value={password}
                  data-filled={password.length > 0 ? 'true' : 'false'}
                  disabled={controlsDisabled}
                  aria-invalid={Boolean(fieldErrors.password) || undefined}
                  aria-describedby={fieldErrors.password ? 'admin-password-error' : undefined}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }))
                    }
                  }}
                  className="md3-outlined-input md3-outlined-input--with-trailing"
                />
                <label htmlFor="admin-password" className="md3-outlined-label">
                  Kata sandi
                </label>

                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={showPassword}
                  disabled={controlsDisabled}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 top-1/2 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-[#4a5e4f] transition-colors duration-150 hover:bg-[#164f20]/[0.08] hover:text-[#164f20] active:bg-[#164f20]/[0.14] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#164f20] disabled:text-[#7c8a7e] disabled:hover:bg-transparent"
                >
                  {showPassword ? (
                    <EyeOff className="h-[19px] w-[19px]" aria-hidden="true" strokeWidth={1.85} />
                  ) : (
                    <Eye className="h-[19px] w-[19px]" aria-hidden="true" strokeWidth={1.85} />
                  )}
                </button>
              </div>

              {fieldErrors.password ? (
                <p
                  id="admin-password-error"
                  role="alert"
                  className="flex items-center gap-1.5 px-3 text-[0.75rem] font-semibold leading-[1.4] text-[#ba1a1a]"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" strokeWidth={2} />
                  <span>{fieldErrors.password}</span>
                </p>
              ) : null}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={controlsDisabled}
                aria-busy={isSubmitting || undefined}
                className="md3-filled-btn"
              >
                {isSubmitting ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    focusable="false"
                    className="md3-btn-spinner"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="9.5"
                      stroke="currentColor"
                      strokeOpacity="0.28"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : null}
                <span>{isSubmitting ? 'Memproses...' : 'Masuk'}</span>
              </button>
            </div>
          </form>

          <p className="mt-7 border-t border-[#e6ede1] pt-5 text-[0.78125rem] leading-[1.5] text-[#4e6352]">
            Akun admin dibuat secara terpisah dan tidak dapat didaftarkan dari halaman ini.
          </p>
        </section>
      </main>
    </div>
  )
}
