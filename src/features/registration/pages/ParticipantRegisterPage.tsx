import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Copy, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { FieldStepCard } from '@/features/participant/components/FieldStepCard'
import { STUDY_PROGRAM_OPTIONS } from '@/features/participant/constants/formOptions'
import '@/features/participant/styles/canopyField.css'
import {
  classifyCertificateStatus,
  classifyEmailStatus,
  formatProcessingStateLabel,
  generateRegistrationId,
  normalizeEmailAddress,
  normalizeWhatsappNumber,
  registerParticipant,
  RegisterParticipantError,
  type CertificateStatusTone,
  type EmailStatusTone,
} from '../api/registerParticipantApi'
import { RegisterCanopyHero } from '../components/RegisterCanopyHero'

const ATTEMPT_STORAGE_KEY = 'tree-tracker:participant-register-attempt:v1'
const NIM_PATTERN = /^[A-Za-z0-9.-]+$/
const CONTROL_CHAR_PATTERN = /\p{Cc}/u
const UUID_V4_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/

type FormFieldKey = 'name' | 'nim' | 'studyProgram' | 'whatsapp' | 'email'
type FieldErrors = Partial<Record<FormFieldKey, string>>

const FIELD_ORDER: readonly FormFieldKey[] = [
  'name',
  'nim',
  'studyProgram',
  'whatsapp',
  'email',
]

const FIELD_FOCUS_IDS: Readonly<Record<FormFieldKey, string>> = {
  name: 'register-name',
  nim: 'register-nim',
  studyProgram: 'register-study-program',
  whatsapp: 'register-whatsapp',
  email: 'register-email',
}

interface StoredAttempt {
  name: string
  nim: string
  studyProgram: string
  whatsapp: string
  email: string
  registrationId: string
  signature: string
  needsRetry: boolean
}

interface ResultViewState {
  success: boolean
  registrationId: string
  certificateNumber: string | null
  certificateStatus: string
  emailStatus: string
  processingState: string
  email: string
  message: string | null
}

const registrationFormSchema = z.object({
  name: z
    .string()
    .trim()
    .transform((val) => val.replace(/\s+/g, ' '))
    .refine((val) => val.length >= 2, 'Masukkan nama lengkap minimal 2 karakter.')
    .refine((val) => val.length <= 120, 'Nama lengkap maksimal 120 karakter.')
    .refine(
      (val) => !CONTROL_CHAR_PATTERN.test(val) && !/^[=+\-@]/.test(val),
      'Nama tidak boleh mengandung karakter kontrol atau diawali =, +, -, atau @.',
    ),
  nim: z
    .string()
    .trim()
    .min(5, 'Masukkan NIM minimal 5 karakter.')
    .max(30, 'NIM maksimal 30 karakter.')
    .regex(NIM_PATTERN, 'NIM hanya boleh berisi huruf, angka, titik, atau tanda hubung.'),
  studyProgram: z
    .string()
    .trim()
    .refine((val) => STUDY_PROGRAM_OPTIONS.includes(val), {
      message: 'Pilih program studi resmi yang tersedia.',
    }),
  whatsapp: z
    .string()
    .trim()
    .refine((val) => normalizeWhatsappNumber(val) !== null, {
      message: 'Nomor WhatsApp harus berisi 8 hingga 15 digit angka yang valid.',
    }),
  email: z
    .string()
    .trim()
    .refine((val) => normalizeEmailAddress(val) !== null, {
      message: 'Masukkan alamat email yang valid.',
    }),
})

function buildPayloadSignature(values: {
  name: string
  nim: string
  studyProgram: string
  whatsapp: string
  email: string
}): string {
  return JSON.stringify([
    values.name.trim().replace(/\s+/g, ' '),
    values.nim.trim(),
    values.studyProgram.trim(),
    normalizeWhatsappNumber(values.whatsapp) ?? values.whatsapp.trim(),
    normalizeEmailAddress(values.email) ?? values.email.trim().toLowerCase(),
  ])
}

function readStoredAttempt(): StoredAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(ATTEMPT_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const obj = parsed as Record<string, unknown>
    const registrationId =
      typeof obj.registrationId === 'string' && UUID_V4_PATTERN.test(obj.registrationId)
        ? obj.registrationId.toLowerCase()
        : null
    const signature = typeof obj.signature === 'string' ? obj.signature : null
    if (!registrationId || !signature) return null
    return {
      name: typeof obj.name === 'string' ? obj.name : '',
      nim: typeof obj.nim === 'string' ? obj.nim : '',
      studyProgram:
        typeof obj.studyProgram === 'string' && STUDY_PROGRAM_OPTIONS.includes(obj.studyProgram)
          ? obj.studyProgram
          : '',
      whatsapp: typeof obj.whatsapp === 'string' ? obj.whatsapp : '',
      email: typeof obj.email === 'string' ? obj.email : '',
      registrationId,
      signature,
      needsRetry: obj.needsRetry === true,
    }
  } catch {
    return null
  }
}

function saveStoredAttempt(attempt: StoredAttempt): void {
  try {
    window.sessionStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(attempt))
  } catch {
    // Ignore storage quota or private-browsing failures.
  }
}

function clearStoredAttempt(): void {
  try {
    window.sessionStorage.removeItem(ATTEMPT_STORAGE_KEY)
  } catch {
    // Ignore storage failures.
  }
}

function certificateBadgeClass(tone: CertificateStatusTone): string {
  switch (tone) {
    case 'created':
      return 'kv-badge-forest'
    case 'pending':
      return 'kv-badge-warning'
    case 'failed':
      return 'kv-badge-error'
    default:
      return 'kv-badge-neutral'
  }
}

function emailBadgeClass(tone: EmailStatusTone): string {
  switch (tone) {
    case 'sent':
      return 'kv-badge-forest'
    case 'pending':
      return 'kv-badge-warning'
    case 'failed':
      return 'kv-badge-error'
    default:
      return 'kv-badge-neutral'
  }
}

export function ParticipantRegisterPage() {
  const [initialDraft] = useState<StoredAttempt | null>(() =>
    typeof window !== 'undefined' ? readStoredAttempt() : null,
  )

  const [name, setName] = useState(initialDraft?.name ?? '')
  const [nim, setNim] = useState(initialDraft?.nim ?? '')
  const [studyProgram, setStudyProgram] = useState(initialDraft?.studyProgram ?? '')
  const [whatsapp, setWhatsapp] = useState(initialDraft?.whatsapp ?? '')
  const [email, setEmail] = useState(initialDraft?.email ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [canRetrySameAttempt, setCanRetrySameAttempt] = useState(
    initialDraft?.needsRetry === true,
  )
  const [activeAttempt, setActiveAttempt] = useState<{
    registrationId: string
    signature: string
  } | null>(() =>
    initialDraft
      ? {
          registrationId: initialDraft.registrationId,
          signature: initialDraft.signature,
        }
      : null,
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [result, setResult] = useState<ResultViewState | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle')

  const isSubmittingRef = useRef(false)
  const attemptRef = useRef<{ registrationId: string; signature: string } | null>(activeAttempt)

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Registrasi Peserta | Aksi Sobat Bumi UNUSIA 2026'
    return () => {
      document.title = previousTitle
    }
  }, [])

  function clearFieldError(field: FormFieldKey) {
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
    setSubmitError(null)
  }

  function resolveRegistrationId(signature: string): string {
    if (attemptRef.current && attemptRef.current.signature === signature) {
      return attemptRef.current.registrationId
    }
    // Keep the same registrationId until a completed attempt is reset or the user
    // explicitly registers a different person so timeout retries never change ID.
    if (attemptRef.current && canRetrySameAttempt) {
      return attemptRef.current.registrationId
    }
    const created = generateRegistrationId()
    const nextAttempt = { registrationId: created, signature }
    attemptRef.current = nextAttempt
    setActiveAttempt(nextAttempt)
    return created
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmittingRef.current) return

    setSubmitError(null)
    const parsed = registrationFormSchema.safeParse({
      name,
      nim,
      studyProgram,
      whatsapp,
      email,
    })

    if (!parsed.success) {
      const nextErrors: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]
        if (typeof key === 'string' && FIELD_ORDER.includes(key as FormFieldKey)) {
          const fieldKey = key as FormFieldKey
          if (!nextErrors[fieldKey]) {
            nextErrors[fieldKey] = issue.message
          }
        }
      }
      setErrors(nextErrors)
      const firstInvalid = FIELD_ORDER.find((key) => Boolean(nextErrors[key]))
      if (firstInvalid) {
        document.getElementById(FIELD_FOCUS_IDS[firstInvalid])?.focus()
      }
      return
    }

    const normalizedWhatsapp = normalizeWhatsappNumber(parsed.data.whatsapp)
    const normalizedEmail = normalizeEmailAddress(parsed.data.email)
    if (!normalizedWhatsapp || !normalizedEmail) {
      setSubmitError('Periksa kembali nomor WhatsApp dan alamat email Anda.')
      return
    }

    setErrors({})
    isSubmittingRef.current = true
    setIsSubmitting(true)

    const signature = buildPayloadSignature({
      name: parsed.data.name,
      nim: parsed.data.nim,
      studyProgram: parsed.data.studyProgram,
      whatsapp: normalizedWhatsapp,
      email: normalizedEmail,
    })

    let registrationId: string
    try {
      registrationId = resolveRegistrationId(signature)
    } catch (error) {
      isSubmittingRef.current = false
      setIsSubmitting(false)
      setSubmitError(
        error instanceof Error ? error.message : 'Gagal menyiapkan ID registrasi unik.',
      )
      return
    }

    saveStoredAttempt({
      name: parsed.data.name,
      nim: parsed.data.nim,
      studyProgram: parsed.data.studyProgram,
      whatsapp: parsed.data.whatsapp,
      email: normalizedEmail,
      registrationId,
      signature,
      needsRetry: true,
    })

    try {
      const outcome = await registerParticipant({
        name: parsed.data.name,
        nim: parsed.data.nim,
        studyProgram: parsed.data.studyProgram,
        whatsapp: normalizedWhatsapp,
        email: normalizedEmail,
        registrationId,
      })

      clearStoredAttempt()
      attemptRef.current = null
      setActiveAttempt(null)
      setCanRetrySameAttempt(false)
      setResult({
        success: outcome.success,
        registrationId: outcome.registrationId,
        certificateNumber: outcome.certificateNumber,
        certificateStatus: outcome.certificateStatus,
        emailStatus: outcome.emailStatus,
        processingState: outcome.processingState,
        email: normalizedEmail,
        message: null,
      })
    } catch (error) {
      if (error instanceof RegisterParticipantError) {
        const hasServerOutcome =
          Boolean(error.certificateNumber) ||
          error.certificateStatus !== 'unknown' ||
          error.emailStatus !== 'unknown' ||
          error.processingState !== 'unknown'

        if (hasServerOutcome) {
          clearStoredAttempt()
          attemptRef.current = null
          setActiveAttempt(null)
          setCanRetrySameAttempt(false)
          setResult({
            success: false,
            registrationId: error.registrationId ?? registrationId,
            certificateNumber: error.certificateNumber,
            certificateStatus: error.certificateStatus,
            emailStatus: error.emailStatus,
            processingState: error.processingState,
            email: normalizedEmail,
            message: error.message,
          })
          return
        }

        const shouldKeepIdForRetry =
          error.kind === 'timeout' ||
          error.kind === 'network' ||
          error.code === 'invalid_response' ||
          error.code === 'upstream_invalid_response'
        setCanRetrySameAttempt(shouldKeepIdForRetry)
        if (shouldKeepIdForRetry) {
          saveStoredAttempt({
            name: parsed.data.name,
            nim: parsed.data.nim,
            studyProgram: parsed.data.studyProgram,
            whatsapp: parsed.data.whatsapp,
            email: normalizedEmail,
            registrationId,
            signature,
            needsRetry: true,
          })
        } else {
          // Clear retry flag on definite rejection so a subsequent edit starts cleanly.
          saveStoredAttempt({
            name: parsed.data.name,
            nim: parsed.data.nim,
            studyProgram: parsed.data.studyProgram,
            whatsapp: parsed.data.whatsapp,
            email: normalizedEmail,
            registrationId,
            signature,
            needsRetry: false,
          })
        }
        setSubmitError(error.message)
      } else {
        setCanRetrySameAttempt(true)
        setSubmitError(
          'Terjadi gangguan saat memproses registrasi. Silakan kirim ulang dengan data yang sama.',
        )
      }
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  async function handleCopyCertificateNumber() {
    if (!result?.certificateNumber) return
    try {
      await navigator.clipboard.writeText(result.certificateNumber)
      setCopyFeedback('copied')
    } catch {
      setCopyFeedback('error')
    }
  }

  function handleStartNewRegistration() {
    clearStoredAttempt()
    attemptRef.current = null
    setActiveAttempt(null)
    setName('')
    setNim('')
    setStudyProgram('')
    setWhatsapp('')
    setEmail('')
    setErrors({})
    setSubmitError(null)
    setCanRetrySameAttempt(false)
    setResult(null)
    setCopyFeedback('idle')
  }

  if (result) {
    const certMeta = classifyCertificateStatus(result.certificateStatus)
    const emailMeta = classifyEmailStatus(result.emailStatus)
    const processingLabel = formatProcessingStateLabel(result.processingState)
    const heroTone =
      result.success && certMeta.tone === 'created' && emailMeta.tone === 'sent'
        ? 'complete'
        : emailMeta.tone === 'pending' || certMeta.tone === 'pending'
          ? 'pending'
          : 'partial'

    return (
      <div className="min-h-dvh bg-[#f4f7ee]">
        <a href="#main-content" className="skip-link">
          Lewati ke konten utama
        </a>
        <main
          id="main-content"
          tabIndex={-1}
          className="kv-field mx-auto max-w-2xl space-y-5 px-4 py-6 focus:outline-none sm:px-6 sm:py-8"
        >
          <RegisterCanopyHero mode="result" resultTone={heroTone} />

          <section className="kv-leaf-tile space-y-5 p-5 sm:p-6">
            <div className="space-y-1 border-b border-[var(--kv-border)] pb-4">
              <span className="kv-sticker-tab inline-flex px-2.5 py-0.5 text-[0.6875rem] font-black tracking-wide uppercase">
                Nomor Sertifikat
              </span>
              <p className="kv-mono break-all pt-1 text-xl font-medium tracking-tight text-[var(--kv-ink)] sm:text-2xl">
                {result.certificateNumber ?? 'Belum diterbitkan'}
              </p>
            </div>

            {result.message ? (
              <p
                role="alert"
                className="rounded-xl border border-[var(--kv-error-border)] bg-[var(--kv-error-bg)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--kv-error)]"
              >
                {result.message}
              </p>
            ) : null}

            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                  Status Sertifikat PDF
                </dt>
                <dd className="mt-1.5">
                  <span className={`kv-badge ${certificateBadgeClass(certMeta.tone)}`}>
                    {certMeta.label}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                  Status Pengiriman Email
                </dt>
                <dd className="mt-1.5">
                  <span className={`kv-badge ${emailBadgeClass(emailMeta.tone)}`}>
                    {emailMeta.label}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                  Status Proses
                </dt>
                <dd className="mt-1 font-extrabold text-[var(--kv-ink)]">{processingLabel}</dd>
              </div>
              <div>
                <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                  Email Tujuan
                </dt>
                <dd className="mt-1 break-all font-bold text-[var(--kv-ink)]">{result.email}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                  ID Registrasi
                </dt>
                <dd className="kv-mono mt-1 break-all text-xs font-medium text-[var(--kv-ink-secondary)]">
                  {result.registrationId}
                </dd>
              </div>
            </dl>

            {result.processingState.trim().toUpperCase() === 'DUPLICATE' ? null : emailMeta.tone === 'sent' ? (
              <p className="rounded-xl border border-[var(--kv-border)] bg-[var(--kv-lime-tint)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--kv-forest)]">
                Server mengonfirmasi email sertifikat telah dikirim ke {result.email}. Bila belum
                muncul di kotak masuk, periksa folder Spam atau Promosi.
              </p>
            ) : emailMeta.tone === 'pending' ? (
              <p className="rounded-xl border border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--kv-warning)]">
                Email sertifikat masih menunggu pengiriman oleh server. Jangan mengirim registrasi
                ulang agar tidak terjadi data ganda.
              </p>
            ) : emailMeta.tone === 'failed' ? (
              <p className="rounded-xl border border-[var(--kv-error-border)] bg-[var(--kv-error-bg)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--kv-error)]">
                Email sertifikat belum terkirim karena kendala di server. Simpan Nomor Sertifikat
                dan ID Registrasi di atas lalu hubungi panitia untuk pengiriman ulang.
              </p>
            ) : (
              <p className="rounded-xl border border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--kv-warning)]">
                Status pengiriman email belum terkonfirmasi oleh server. Simpan Nomor Sertifikat dan
                ID Registrasi di atas, lalu periksa email Anda sebelum menghubungi panitia.
              </p>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              {result.certificateNumber ? (
                <button
                  type="button"
                  onClick={() => void handleCopyCertificateNumber()}
                  className="kv-btn-lime w-full sm:w-auto"
                >
                  {copyFeedback === 'copied' ? (
                    <Check className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
                  )}
                  <span>
                    {copyFeedback === 'copied' ? 'Nomor disalin' : 'Salin Nomor Sertifikat'}
                  </span>
                </button>
              ) : null}
              <Link to="/participant/new" className="kv-btn-primary w-full sm:w-auto">
                Catat Pohon Baru
              </Link>
            </div>

            {copyFeedback === 'copied' ? (
              <p
                role="status"
                aria-live="polite"
                className="text-xs font-extrabold text-[var(--kv-forest)]"
              >
                Nomor sertifikat berhasil disalin ke papan klip.
              </p>
            ) : copyFeedback === 'error' ? (
              <p role="alert" className="text-xs font-extrabold text-[var(--kv-error)]">
                Tidak dapat menyalin otomatis. Salin nomor sertifikat secara manual dari atas.
              </p>
            ) : null}
          </section>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={handleStartNewRegistration}
              className="kv-btn-secondary w-full sm:w-auto"
            >
              Daftarkan Peserta Lain
            </button>
            <Link to="/" className="kv-btn-ghost w-full sm:w-auto">
              Kembali ke Beranda
            </Link>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-[#f4f7ee]">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <main
        id="main-content"
        tabIndex={-1}
        className="kv-field mx-auto max-w-2xl space-y-5 px-4 py-6 focus:outline-none sm:px-6 sm:py-8"
      >
        <RegisterCanopyHero mode="form" />

        <nav aria-label="Tautan cepat" className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/" className="kv-btn-ghost px-2">
            Kembali ke Beranda
          </Link>
          <Link to="/participant/new" className="kv-btn-secondary px-4 text-xs sm:text-sm">
            Catat Pohon
          </Link>
        </nav>

        <form noValidate onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <FieldStepCard
            stepNumber="01"
            title="Data peserta"
            description="Pastikan penulisan nama lengkap dan email sesuai untuk keperluan sertifikat."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="register-name"
                  className="block text-sm font-extrabold text-[var(--kv-ink)]"
                >
                  Nama Lengkap <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
                </label>
                <input
                  id="register-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={120}
                  required
                  aria-required="true"
                  disabled={isSubmitting}
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    clearFieldError('name')
                  }}
                  placeholder="Nama lengkap sesuai sertifikat"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'register-name-error' : undefined}
                  className={`kv-control px-3.5 py-2.5 ${errors.name ? 'kv-control-error' : ''}`}
                />
                {errors.name ? (
                  <p
                    id="register-name-error"
                    role="alert"
                    className="text-xs font-bold text-[var(--kv-error)]"
                  >
                    {errors.name}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="register-nim"
                  className="block text-sm font-extrabold text-[var(--kv-ink)]"
                >
                  NIM <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
                </label>
                <input
                  id="register-nim"
                  name="nim"
                  type="text"
                  maxLength={30}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  aria-required="true"
                  disabled={isSubmitting}
                  value={nim}
                  onChange={(event) => {
                    setNim(event.target.value)
                    clearFieldError('nim')
                  }}
                  placeholder="Masukkan NIM"
                  aria-invalid={Boolean(errors.nim)}
                  aria-describedby={errors.nim ? 'register-nim-error' : undefined}
                  className={`kv-control kv-mono px-3.5 py-2.5 ${errors.nim ? 'kv-control-error' : ''}`}
                />
                {errors.nim ? (
                  <p
                    id="register-nim-error"
                    role="alert"
                    className="text-xs font-bold text-[var(--kv-error)]"
                  >
                    {errors.nim}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="register-whatsapp"
                  className="block text-sm font-extrabold text-[var(--kv-ink)]"
                >
                  Nomor WhatsApp{' '}
                  <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
                </label>
                <input
                  id="register-whatsapp"
                  name="whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={25}
                  required
                  aria-required="true"
                  disabled={isSubmitting}
                  value={whatsapp}
                  onChange={(event) => {
                    setWhatsapp(event.target.value)
                    clearFieldError('whatsapp')
                  }}
                  placeholder="Contoh: 081234567890"
                  aria-invalid={Boolean(errors.whatsapp)}
                  aria-describedby={errors.whatsapp ? 'register-whatsapp-error' : undefined}
                  className={`kv-control kv-mono px-3.5 py-2.5 ${errors.whatsapp ? 'kv-control-error' : ''}`}
                />
                {errors.whatsapp ? (
                  <p
                    id="register-whatsapp-error"
                    role="alert"
                    className="text-xs font-bold text-[var(--kv-error)]"
                  >
                    {errors.whatsapp}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="register-study-program"
                  className="block text-sm font-extrabold text-[var(--kv-ink)]"
                >
                  Program Studi{' '}
                  <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <select
                    id="register-study-program"
                    name="studyProgram"
                    required
                    aria-required="true"
                    disabled={isSubmitting}
                    value={studyProgram}
                    onChange={(event) => {
                      setStudyProgram(event.target.value)
                      clearFieldError('studyProgram')
                    }}
                    aria-invalid={Boolean(errors.studyProgram)}
                    aria-describedby={
                      errors.studyProgram ? 'register-study-program-error' : undefined
                    }
                    className={`kv-control appearance-none py-2.5 pl-3.5 pr-10 ${errors.studyProgram ? 'kv-control-error' : ''}`}
                  >
                    <option value="">Pilih program studi</option>
                    {STUDY_PROGRAM_OPTIONS.map((program) => (
                      <option key={program} value={program}>
                        {program}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--kv-forest)]"
                    strokeWidth={2.5}
                  />
                </div>
                {errors.studyProgram ? (
                  <p
                    id="register-study-program-error"
                    role="alert"
                    className="text-xs font-bold text-[var(--kv-error)]"
                  >
                    {errors.studyProgram}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="register-email"
                  className="block text-sm font-extrabold text-[var(--kv-ink)]"
                >
                  Email <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
                </label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  aria-required="true"
                  disabled={isSubmitting}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    clearFieldError('email')
                  }}
                  placeholder="nama@email.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'register-email-error' : 'register-email-hint'}
                  className={`kv-control px-3.5 py-2.5 ${errors.email ? 'kv-control-error' : ''}`}
                />
                {errors.email ? (
                  <p
                    id="register-email-error"
                    role="alert"
                    className="text-xs font-bold text-[var(--kv-error)]"
                  >
                    {errors.email}
                  </p>
                ) : (
                  <p
                    id="register-email-hint"
                    className="text-xs font-semibold text-[var(--kv-ink-muted)]"
                  >
                    Sertifikat PDF akan dikirim ke alamat email ini setelah diproses server.
                  </p>
                )}
              </div>
            </div>
          </FieldStepCard>

          {canRetrySameAttempt && activeAttempt ? (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] px-4 py-3 text-xs font-bold leading-5 text-[var(--kv-warning)]"
            >
              Percobaan sebelumnya belum mendapat jawaban akhir dari server. Mengirim ulang akan
              tetap memakai ID registrasi{' '}
              <span className="kv-mono break-all">{activeAttempt.registrationId}</span> untuk
              mencegah data ganda.
            </p>
          ) : null}

          {submitError ? (
            <p
              role="alert"
              aria-live="assertive"
              className="rounded-xl border-2 border-[var(--kv-error-border)] bg-[var(--kv-error-bg)] px-4 py-3 text-sm font-bold text-[var(--kv-error)]"
            >
              {submitError}
            </p>
          ) : null}

          <div className="space-y-3 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="kv-btn-primary min-h-[54px] w-full text-base"
            >
              {isSubmitting ? (
                <Loader2
                  className="h-5 w-5 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                  strokeWidth={2.5}
                />
              ) : null}
              <span>
                {isSubmitting
                  ? 'Memproses registrasi...'
                  : canRetrySameAttempt
                    ? 'Kirim Ulang Registrasi'
                    : 'Daftar Sekarang'}
              </span>
            </button>
            <p className="text-center text-xs font-semibold leading-5 text-[var(--kv-ink-muted)]">
              Tombol akan dinonaktifkan sementara selama proses berjalan. Jangan tutup halaman
              hingga status sertifikat dan email ditampilkan.
            </p>
          </div>
        </form>
      </main>
    </div>
  )
}
