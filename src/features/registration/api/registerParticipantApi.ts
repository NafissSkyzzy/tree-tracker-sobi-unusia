import { env } from '@/config/env'
import { STUDY_PROGRAM_OPTIONS } from '@/features/participant/constants/formOptions'

const REGISTER_PARTICIPANT_FUNCTION_PATH = '/functions/v1/register-participant'
const REGISTER_REQUEST_TIMEOUT_MS = 50_000

const NIM_PATTERN = /^[A-Za-z0-9.-]+$/
const WHATSAPP_RAW_PATTERN = /^\+?[0-9\s()-]+$/
const WHATSAPP_DIGITS_PATTERN = /^[0-9]+$/
const CONTROL_CHAR_PATTERN = /\p{Cc}/u
const LOCAL_EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const UUID_V4_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/
const NETWORK_ERROR_PATTERN =
  /failed to fetch|networkerror|load failed|err_internet_disconnected|network request failed/i

export type RegisterErrorKind =
  | 'validation'
  | 'rate_limit'
  | 'duplicate'
  | 'timeout'
  | 'network'
  | 'server'

export type CertificateStatusTone = 'created' | 'pending' | 'failed' | 'unknown'
export type EmailStatusTone = 'sent' | 'pending' | 'failed' | 'unknown'

export interface RegisterParticipantInput {
  name: string
  nim: string
  studyProgram: string
  whatsapp: string
  email: string
  registrationId: string
}

export interface RegisterParticipantOutcome {
  success: boolean
  registrationId: string
  certificateNumber: string | null
  certificateStatus: string
  emailStatus: string
  processingState: string
  code?: string
  error?: string
  httpStatus: number
}

export class RegisterParticipantError extends Error {
  readonly kind: RegisterErrorKind
  readonly code?: string
  readonly status?: number
  readonly registrationId?: string
  readonly certificateNumber: string | null
  readonly certificateStatus: string
  readonly emailStatus: string
  readonly processingState: string

  constructor(
    kind: RegisterErrorKind,
    message: string,
    options?: {
      code?: string
      status?: number
      registrationId?: string
      certificateNumber?: string | null
      certificateStatus?: string
      emailStatus?: string
      processingState?: string
    },
  ) {
    super(message)
    this.name = 'RegisterParticipantError'
    this.kind = kind
    if (options?.code !== undefined) this.code = options.code
    if (options?.status !== undefined) this.status = options.status
    if (options?.registrationId !== undefined) this.registrationId = options.registrationId
    this.certificateNumber = options?.certificateNumber ?? null
    this.certificateStatus = options?.certificateStatus ?? 'unknown'
    this.emailStatus = options?.emailStatus ?? 'unknown'
    this.processingState = options?.processingState ?? 'unknown'
  }
}

export function generateRegistrationId(): string {
  if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
    throw new RegisterParticipantError(
      'server',
      'Browser tidak mendukung pembuatan ID registrasi yang aman (HTTPS diperlukan).',
    )
  }
  return crypto.randomUUID().toLowerCase()
}

export function normalizeWhatsappNumber(raw: string): string | null {
  const trimmed = raw.trim()
  if (
    trimmed.length < 8 ||
    trimmed.length > 25 ||
    CONTROL_CHAR_PATTERN.test(trimmed) ||
    !WHATSAPP_RAW_PATTERN.test(trimmed)
  ) {
    return null
  }
  const digits = trimmed.replace(/[+\s()-]/g, '')
  if (!WHATSAPP_DIGITS_PATTERN.test(digits) || digits.length < 8 || digits.length > 15) {
    return null
  }
  return digits
}

export function normalizeEmailAddress(raw: string): string | null {
  const candidate = raw.trim().toLowerCase()
  if (
    candidate.length === 0 ||
    candidate.length > 254 ||
    CONTROL_CHAR_PATTERN.test(candidate) ||
    /\s/.test(candidate)
  ) {
    return null
  }

  const atIndex = candidate.indexOf('@')
  if (atIndex <= 0 || atIndex !== candidate.lastIndexOf('@')) return null

  const localPart = candidate.slice(0, atIndex)
  const domainPart = candidate.slice(atIndex + 1)

  if (
    localPart.length === 0 ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !LOCAL_EMAIL_PATTERN.test(localPart)
  ) {
    return null
  }

  if (domainPart.length === 0 || domainPart.length > 253 || !domainPart.includes('.')) {
    return null
  }

  const labels = domainPart.split('.')
  if (labels.some((label) => label.length === 0 || !DOMAIN_LABEL_PATTERN.test(label))) {
    return null
  }

  const tld = labels[labels.length - 1] ?? ''
  if (tld.length < 2 || /^[0-9]+$/.test(tld)) return null

  return candidate
}

function sanitizeMessage(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s"'<>)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [token]')
    .replace(/secret[=:]\s*[^\s&,"}]+/gi, 'secret=[redacted]')
    .replace(/apikey[=:]\s*[^\s&,"}]+/gi, 'apikey=[redacted]')
}

function formatRetryAfterHint(retryAfterHeader: string | null): string {
  const seconds = Number(retryAfterHeader)
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  if (seconds >= 120) {
    return ` Coba lagi sekitar ${Math.ceil(seconds / 60)} menit.`
  }
  return ` Coba lagi dalam ${Math.ceil(seconds)} detik.`
}

function buildEdgeFunctionHeaders(anonKey: string): Record<string, string> {
  const base: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: anonKey,
  }
  if (!anonKey.startsWith('sb_publishable_')) {
    base.Authorization = `Bearer ${anonKey}`
  }
  return base
}

function validateAndNormalizeInput(input: RegisterParticipantInput): RegisterParticipantInput {
  const name = input.name.trim().replace(/\s+/g, ' ')
  if (
    name.length < 2 ||
    name.length > 120 ||
    CONTROL_CHAR_PATTERN.test(name) ||
    /^[=+\-@]/.test(name)
  ) {
    throw new RegisterParticipantError(
      'validation',
      'Nama lengkap harus antara 2 hingga 120 karakter yang valid.',
    )
  }

  const nim = input.nim.trim()
  if (
    nim.length < 5 ||
    nim.length > 30 ||
    CONTROL_CHAR_PATTERN.test(nim) ||
    !NIM_PATTERN.test(nim)
  ) {
    throw new RegisterParticipantError(
      'validation',
      'NIM harus antara 5 hingga 30 karakter dan hanya boleh berisi huruf, angka, titik, atau tanda hubung.',
    )
  }

  const studyProgram = input.studyProgram.trim()
  if (!STUDY_PROGRAM_OPTIONS.includes(studyProgram)) {
    throw new RegisterParticipantError('validation', 'Pilih program studi resmi yang tersedia.')
  }

  const whatsapp = normalizeWhatsappNumber(input.whatsapp)
  if (!whatsapp) {
    throw new RegisterParticipantError(
      'validation',
      'Nomor WhatsApp harus berisi 8 hingga 15 digit angka yang valid.',
    )
  }

  const email = normalizeEmailAddress(input.email)
  if (!email) {
    throw new RegisterParticipantError('validation', 'Masukkan alamat email yang valid.')
  }

  const registrationId = input.registrationId.trim().toLowerCase()
  if (!UUID_V4_PATTERN.test(registrationId)) {
    throw new RegisterParticipantError('validation', 'ID registrasi tidak valid.')
  }

  return {
    name,
    nim,
    studyProgram,
    whatsapp,
    email,
    registrationId,
  }
}

export function classifyCertificateStatus(rawStatus: string): {
  tone: CertificateStatusTone
  label: string
} {
  const normalized = rawStatus.trim().toUpperCase()
  if (normalized === 'TERKIRIM') {
    return { tone: 'created', label: 'Sertifikat terkirim' }
  }
  if (
    normalized === 'CREATED' ||
    normalized === 'READY' ||
    normalized === 'GENERATED' ||
    normalized === 'COMPLETED' ||
    normalized === 'PDF_READY' ||
    normalized === 'PDF BERHASIL DIBUAT' ||
    normalized === 'SELESAI' ||
    normalized === 'TERBUAT' ||
    normalized === 'SUCCESS'
  ) {
    return { tone: 'created', label: 'Sertifikat siap' }
  }
  if (
    normalized === 'PENDING' ||
    normalized === 'PROCESSING' ||
    normalized === 'WAITING' ||
    normalized === 'IN_PROGRESS' ||
    normalized === 'MENUNGGU' ||
    normalized === 'QUEUED'
  ) {
    return { tone: 'pending', label: 'Sedang diproses' }
  }
  if (
    normalized === 'FAILED' ||
    normalized === 'ERROR' ||
    normalized === 'GAGAL' ||
    normalized === 'GAGAL MEMBUAT PDF' ||
    normalized === 'PDF_FAILED'
  ) {
    return { tone: 'failed', label: 'Gagal dibuat' }
  }
  return { tone: 'unknown', label: 'Belum terkonfirmasi' }
}

export function classifyEmailStatus(rawStatus: string): {
  tone: EmailStatusTone
  label: string
} {
  const normalized = rawStatus.trim().toUpperCase()
  // Only treat explicit server confirmations as delivered.
  if (normalized === 'SENT' || normalized === 'TERKIRIM' || normalized === 'DELIVERED') {
    return { tone: 'sent', label: 'Terkirim' }
  }
  if (normalized === 'SEDANG DIKIRIM') {
    return { tone: 'pending', label: 'Sedang dikirim' }
  }
  if (
    normalized === 'PENDING' ||
    normalized === 'QUEUED' ||
    normalized === 'WAITING' ||
    normalized === 'PROCESSING' ||
    normalized === 'IN_PROGRESS' ||
    normalized === 'MENUNGGU'
  ) {
    return { tone: 'pending', label: 'Menunggu pengiriman' }
  }
  if (normalized === 'PERLU PEMERIKSAAN') {
    return { tone: 'unknown', label: 'Perlu pemeriksaan' }
  }
  if (
    normalized === 'FAILED' ||
    normalized === 'ERROR' ||
    normalized === 'BOUNCED' ||
    normalized === 'GAGAL' ||
    normalized === 'EMAIL_FAILED' ||
    normalized === 'SKIPPED'
  ) {
    return { tone: 'failed', label: 'Gagal dikirim' }
  }
  return { tone: 'unknown', label: 'Belum terkonfirmasi' }
}

export function formatProcessingStateLabel(rawState: string): string {
  const normalized = rawState.trim().toUpperCase()
  switch (normalized) {
    case 'COMPLETED':
    case 'SELESAI':
      return 'Selesai'
    case 'REGISTERED':
      return 'Terdaftar'
    case 'PDF_CREATED':
      return 'Sertifikat PDF dibuat'
    case 'PROCESSING':
      return 'Sedang diproses'
    case 'PENDING':
      return 'Menunggu proses'
    case 'EMAIL_SENDING':
      return 'Sedang mengirim email'
    case 'EMAIL_PENDING':
      return 'Menunggu pengiriman email'
    case 'EMAIL_UNKNOWN':
      return 'Pengiriman email perlu pemeriksaan'
    case 'EMAIL_FAILED':
      return 'Email gagal dikirim'
    case 'PDF_FAILED':
      return 'Pembuatan PDF gagal'
    case 'PARTIAL':
      return 'Sebagian selesai'
    case 'DUPLICATE':
      return 'Sudah terdaftar'
    case 'REJECTED':
      return 'Ditolak'
    case 'FAILED':
    case 'ERROR':
      return 'Gagal diproses'
    case 'UNKNOWN':
    case '':
      return 'Belum terkonfirmasi'
    default:
      return rawState.trim()
  }
}

export async function registerParticipant(
  input: RegisterParticipantInput,
): Promise<RegisterParticipantOutcome> {
  const payload = validateAndNormalizeInput(input)

  if (!env.isSupabaseConfigured || !env.supabaseUrl || !env.supabaseAnonKey) {
    throw new RegisterParticipantError(
      'server',
      'Layanan registrasi belum terhubung ke server Supabase.',
      { registrationId: payload.registrationId },
    )
  }

  const endpoint = `${env.supabaseUrl.replace(/\/+$/, '')}${REGISTER_PARTICIPANT_FUNCTION_PATH}`
  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REGISTER_REQUEST_TIMEOUT_MS)

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildEdgeFunctionHeaders(env.supabaseAnonKey),
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new RegisterParticipantError(
        'timeout',
        'Waktu tunggu server habis karena proses sertifikat membutuhkan waktu lebih lama atau koneksi melambat. Anda dapat mengirim ulang dengan ID registrasi yang sama.',
        { code: 'request_timeout', registrationId: payload.registrationId },
      )
    }
    const raw = error instanceof Error ? error.message : 'Network request failed'
    const message =
      NETWORK_ERROR_PATTERN.test(raw) ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
        ? 'Tidak dapat terhubung ke server registrasi. Periksa koneksi internet Anda lalu kirim ulang.'
        : `Gagal mengirim registrasi: ${sanitizeMessage(raw)}`
    throw new RegisterParticipantError('network', message, {
      registrationId: payload.registrationId,
    })
  } finally {
    globalThis.clearTimeout(timeoutId)
  }

  let body: Record<string, unknown> | null = null
  try {
    const parsed: unknown = await response.json()
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>
    }
  } catch {
    body = null
  }

  const registrationId =
    typeof body?.registrationId === 'string' && UUID_V4_PATTERN.test(body.registrationId)
      ? body.registrationId.toLowerCase()
      : payload.registrationId
  const certificateNumber =
    typeof body?.certificateNumber === 'string' && body.certificateNumber.trim().length > 0
      ? body.certificateNumber.trim()
      : null
  const certificateStatus =
    typeof body?.certificateStatus === 'string' && body.certificateStatus.trim().length > 0
      ? body.certificateStatus.trim()
      : 'unknown'
  const emailStatus =
    typeof body?.emailStatus === 'string' && body.emailStatus.trim().length > 0
      ? body.emailStatus.trim()
      : 'unknown'
  const processingState =
    typeof body?.processingState === 'string' && body.processingState.trim().length > 0
      ? body.processingState.trim()
      : 'unknown'

  if (!response.ok || body?.success === false) {
    const code = typeof body?.code === 'string' && body.code.length > 0 ? body.code : undefined
    const rawError =
      typeof body?.error === 'string' && body.error.trim().length > 0
        ? sanitizeMessage(body.error.trim())
        : 'Server belum dapat menyelesaikan registrasi peserta.'
    const retryHint =
      response.status === 429 ? formatRetryAfterHint(response.headers.get('retry-after')) : ''

    let kind: RegisterErrorKind = 'server'
    if (response.status === 504 || code === 'upstream_timeout') {
      kind = 'timeout'
    } else if (response.status === 429) {
      kind = 'rate_limit'
    } else if (response.status === 409 || code === 'duplicate') {
      kind = 'duplicate'
    } else if (response.status === 400 || response.status === 413 || response.status === 415) {
      kind = 'validation'
    }

    const errorOptions: {
      code?: string
      status?: number
      registrationId?: string
      certificateNumber?: string | null
      certificateStatus?: string
      emailStatus?: string
      processingState?: string
    } = {
      status: response.status,
      registrationId,
      certificateNumber,
      certificateStatus,
      emailStatus,
      processingState,
    }
    if (code !== undefined) errorOptions.code = code

    throw new RegisterParticipantError(kind, `${rawError}${retryHint}`, errorOptions)
  }

  if (body === null) {
    throw new RegisterParticipantError(
      'server',
      'Respons server tidak dalam format JSON yang valid. Periksa koneksi atau coba kirim ulang.',
      {
        code: 'invalid_response',
        status: response.status,
        registrationId: payload.registrationId,
      },
    )
  }

  return {
    success: body.success === true,
    registrationId,
    certificateNumber,
    certificateStatus,
    emailStatus,
    processingState,
    httpStatus: response.status,
  }
}
