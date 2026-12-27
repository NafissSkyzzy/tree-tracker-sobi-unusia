// Pure runtime-agnostic validation, CORS, payload, and response normalization helpers
// for the register-participant Edge Function. Uses standard Web APIs only so it runs
// identically in Deno and Node unit tests without extra dependencies.

export const STUDY_PROGRAM_OPTIONS: readonly string[] = [
  'Hukum Keluarga Islam',
  'Ilmu Hukum',
  'Ekonomi Syariah',
  'Akuntansi',
  'PAI',
  'Tadris',
  'PGMI',
  'PGPAUD',
  'Teknik Informatika',
  'Teknologi AgroIndustri',
  'Psikologi',
]

export const DEFAULT_ALLOWED_ORIGINS: readonly string[] = ['https://sobiunusia.my.id']

export const MAX_REQUEST_BODY_BYTES = 8 * 1024
export const MAX_UPSTREAM_RESPONSE_BYTES = 64 * 1024
export const UPSTREAM_TIMEOUT_MS = 45_000

// Domain-separated HMAC rate limits reusing public.submission_rate_limits without
// altering tables or colliding with submit-tree counters (10-minute rolling window).
export const RATE_LIMIT_WINDOW_SECONDS = 600
export const RATE_LIMIT_IP_MAX = 10
export const RATE_LIMIT_NIM_MAX = 3
export const MIN_HMAC_SECRET_LENGTH = 32

const MIN_NAME_LENGTH = 2
const MAX_NAME_LENGTH = 120
const MIN_NIM_LENGTH = 5
const MAX_NIM_LENGTH = 30
const MIN_WHATSAPP_RAW_LENGTH = 8
const MAX_WHATSAPP_RAW_LENGTH = 25
const MIN_WHATSAPP_DIGITS = 8
const MAX_WHATSAPP_DIGITS = 15
const MAX_EMAIL_LENGTH = 254
const MAX_EMAIL_LOCAL_LENGTH = 64
const MAX_FIELD_ERROR_MESSAGE_LENGTH = 200
const MAX_STATUS_VALUE_LENGTH = 64
const MAX_CERT_NUMBER_LENGTH = 100

const NIM_PATTERN = /^[A-Za-z0-9.-]+$/
const WHATSAPP_RAW_PATTERN = /^\+?[0-9\s()-]+$/
const WHATSAPP_DIGITS_PATTERN = /^[0-9]+$/
const CONTROL_CHAR_PATTERN = /\p{Cc}/u
const LOCAL_EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const LOCALHOST_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(?::(\d{1,5}))?$/i
const SAFE_SHORT_TEXT_PATTERN = /^[\p{L}\p{N}\s._:/-]+$/u
const UUID_V4_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/
const IPV4_PART_PATTERN = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
const IPV6_HEX_GROUP_PATTERN = /^[0-9a-f]{1,4}$/

export interface ValidatedRegistrationPayload {
  name: string
  nim: string
  studyProgram: string
  whatsapp: string
  email: string
  registrationId: string | null
}

export interface ValidationFailure {
  ok: false
  status: number
  code: string
  message: string
}

export type ValidationResult<T> = { ok: true; value: T } | ValidationFailure

export interface NormalizedAppsScriptResponse {
  success: boolean
  httpStatus: number
  echoedRegistrationId: string | null
  certificateNumber: string | null
  certificateStatus: string
  emailStatus: string
  processingState: string
  errorCode: string | null
  errorMessage: string | null
}

export function sanitizeLogAndErrorText(
  raw: string,
  sensitiveValues: readonly string[] = [],
): string {
  let sanitized = raw
  for (const secret of sensitiveValues) {
    if (secret && secret.length >= 6) {
      sanitized = sanitized.split(secret).join('[redacted]')
    }
  }
  return sanitized
    .replace(/https?:\/\/[^\s"'<>)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [token]')
    .replace(/secret[=:]\s*[^\s&,"}]+/gi, 'secret=[redacted]')
    .replace(/apikey[=:]\s*[^\s&,"}]+/gi, 'apikey=[redacted]')
}

function isValidIpv4(value: string): boolean {
  const parts = value.split('.')
  return parts.length === 4 && parts.every((part) => IPV4_PART_PATTERN.test(part))
}

function normalizeAndValidateIp(raw: string): string | null {
  const candidate = raw.trim().toLowerCase()
  if (!candidate || candidate.length > 64) return null
  if (isValidIpv4(candidate)) return candidate

  if (candidate.startsWith('::ffff:')) {
    const mapped = candidate.slice(7)
    if (isValidIpv4(mapped)) return mapped
  }

  if (!candidate.includes(':') || candidate.includes(':::')) return null
  const halves = candidate.split('::')
  if (halves.length > 2) return null

  const left = halves[0] ? halves[0].split(':') : []
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const allGroups = [...left, ...right]
  if (allGroups.length === 0 || allGroups.some((g) => !IPV6_HEX_GROUP_PATTERN.test(g))) {
    return null
  }
  if (halves.length === 1 && left.length !== 8) return null
  if (halves.length === 2 && left.length + right.length >= 8) return null
  return candidate
}

// Prefer Cloudflare's edge-injected cf-connecting-ip. When falling back to
// X-Forwarded-For, take the RIGHTMOST valid hop appended by the closest proxy
// rather than the client-spoofable leftmost entry.
export function extractClientIp(headers: Headers): string {
  const cfIp = normalizeAndValidateIp(headers.get('cf-connecting-ip') ?? '')
  if (cfIp) return cfIp

  const forwardedFor = headers.get('x-forwarded-for') ?? ''
  if (forwardedFor.length > 0) {
    const hops = forwardedFor.split(',')
    for (let i = hops.length - 1; i >= 0; i -= 1) {
      const hop = normalizeAndValidateIp(hops[i] ?? '')
      if (hop) return hop
    }
  }

  const realIp = normalizeAndValidateIp(headers.get('x-real-ip') ?? '')
  if (realIp) return realIp

  return 'unknown'
}

// Produces a bucket_key compatible with submission_rate_limits CHECK
// (^(ip|nim):YYYY-MM-DD:[0-9a-f]{64}$) while domain-separating the HMAC input
// ("register_ip:" / "register_nim:") so counters never collide with submit-tree.
export async function computeRegistrationRateLimitKey(
  secret: string,
  scope: 'ip' | 'nim',
  rawValue: string,
  now: Date = new Date(),
): Promise<string> {
  if (secret.length < MIN_HMAC_SECRET_LENGTH) {
    throw new Error('RATE_LIMIT_HMAC_SECRET must be at least 32 characters.')
  }

  const utcDate = now.toISOString().slice(0, 10)
  const normalized =
    scope === 'ip' ? rawValue.trim().toLowerCase() : rawValue.trim().toUpperCase()
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`register_${scope}:${utcDate}:${normalized}`),
  )
  const hex = Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
  return `${scope}:${utcDate}:${hex}`
}

export function parseCsvAllowlist(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0)
}

export function buildAllowedOrigins(envAllowlistRaw: string | undefined): string[] {
  const combined = new Set<string>(DEFAULT_ALLOWED_ORIGINS.map((origin) => origin.toLowerCase()))
  for (const entry of parseCsvAllowlist(envAllowlistRaw)) {
    combined.add(entry)
  }
  return Array.from(combined)
}

export function isLocalhostOrigin(origin: string): boolean {
  const match = LOCALHOST_ORIGIN_PATTERN.exec(origin.trim())
  if (!match) return false
  const portText = match[2]
  if (!portText) return true
  const port = Number(portText)
  return Number.isInteger(port) && port >= 1 && port <= 65535
}

export function resolveCorsOrigin(
  originHeader: string | null,
  allowedOrigins: readonly string[],
): string | null {
  if (!originHeader) return null
  const trimmed = originHeader.trim()
  if (!trimmed) return null
  if (isLocalhostOrigin(trimmed)) return trimmed
  const normalized = trimmed.toLowerCase()
  return allowedOrigins.includes(normalized) ? trimmed : null
}

export function isValidAppsScriptUrl(rawUrl: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:') return false
  if (parsed.hostname.toLowerCase() !== 'script.google.com') return false
  if (parsed.username || parsed.password) return false
  const path = parsed.pathname
  return path.startsWith('/macros/s/') || path.startsWith('/a/macros/')
}

function normalizeEmail(raw: string): string | null {
  const candidate = raw.trim().toLowerCase()
  if (
    candidate.length === 0 ||
    candidate.length > MAX_EMAIL_LENGTH ||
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
    localPart.length > MAX_EMAIL_LOCAL_LENGTH ||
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

function normalizeWhatsapp(raw: string): string | null {
  const trimmed = raw.trim()
  if (
    trimmed.length < MIN_WHATSAPP_RAW_LENGTH ||
    trimmed.length > MAX_WHATSAPP_RAW_LENGTH ||
    CONTROL_CHAR_PATTERN.test(trimmed) ||
    !WHATSAPP_RAW_PATTERN.test(trimmed)
  ) {
    return null
  }

  // Strip visual separators and any leading '+' so downstream Google Sheets never
  // interprets the cell as a formula while preserving prefix digits (08... / 628...).
  const digits = trimmed.replace(/[+\s()-]/g, '')
  if (
    !WHATSAPP_DIGITS_PATTERN.test(digits) ||
    digits.length < MIN_WHATSAPP_DIGITS ||
    digits.length > MAX_WHATSAPP_DIGITS
  ) {
    return null
  }

  return digits
}

export function validateRegistrationPayload(
  raw: unknown,
): ValidationResult<ValidatedRegistrationPayload> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_payload',
      message: 'Format data registrasi tidak valid.',
    }
  }

  const record = raw as Record<string, unknown>

  const nameRaw = typeof record.name === 'string' ? record.name.trim().replace(/\s+/g, ' ') : ''
  if (
    nameRaw.length < MIN_NAME_LENGTH ||
    nameRaw.length > MAX_NAME_LENGTH ||
    CONTROL_CHAR_PATTERN.test(nameRaw) ||
    /^[=+\-@]/.test(nameRaw)
  ) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_name',
      message: 'Nama lengkap harus antara 2 hingga 120 karakter yang valid.',
    }
  }

  const nim = typeof record.nim === 'string' ? record.nim.trim() : ''
  if (
    nim.length < MIN_NIM_LENGTH ||
    nim.length > MAX_NIM_LENGTH ||
    CONTROL_CHAR_PATTERN.test(nim) ||
    !NIM_PATTERN.test(nim)
  ) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_nim',
      message:
        'NIM harus antara 5 hingga 30 karakter dan hanya boleh berisi huruf, angka, titik, atau tanda hubung.',
    }
  }

  const studyProgram = typeof record.studyProgram === 'string' ? record.studyProgram.trim() : ''
  if (!STUDY_PROGRAM_OPTIONS.includes(studyProgram)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_study_program',
      message: 'Program studi tidak terdaftar.',
    }
  }

  const whatsappRaw = typeof record.whatsapp === 'string' ? record.whatsapp : ''
  const whatsapp = normalizeWhatsapp(whatsappRaw)
  if (!whatsapp) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_whatsapp',
      message: 'Nomor WhatsApp harus berisi 8 hingga 15 digit angka yang valid.',
    }
  }

  const emailRaw = typeof record.email === 'string' ? record.email : ''
  const email = normalizeEmail(emailRaw)
  if (!email) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_email',
      message: 'Format alamat email tidak valid.',
    }
  }

  let registrationId: string | null = null
  if (record.registrationId !== undefined && record.registrationId !== null) {
    if (typeof record.registrationId !== 'string') {
      return {
        ok: false,
        status: 400,
        code: 'invalid_registration_id',
        message: 'ID registrasi harus berupa UUID v4 yang valid.',
      }
    }
    const trimmedId = record.registrationId.trim()
    if (trimmedId.length > 0) {
      if (!UUID_V4_PATTERN.test(trimmedId)) {
        return {
          ok: false,
          status: 400,
          code: 'invalid_registration_id',
          message: 'ID registrasi harus berupa UUID v4 yang valid.',
        }
      }
      registrationId = trimmedId.toLowerCase()
    }
  }

  return {
    ok: true,
    value: {
      name: nameRaw,
      nim,
      studyProgram,
      whatsapp,
      email,
      registrationId,
    },
  }
}

function readSafeString(
  obj: Record<string, unknown>,
  keys: readonly string[],
  maxLength: number,
  restrictPattern?: RegExp,
): string | null {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (trimmed.length === 0 || trimmed.length > maxLength) continue
    if (CONTROL_CHAR_PATTERN.test(trimmed)) continue
    if (restrictPattern && !restrictPattern.test(trimmed)) continue
    return trimmed
  }
  return null
}

function readBooleanFlag(obj: Record<string, unknown>, keys: readonly string[]): boolean | null {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === 'boolean') return value
  }
  return null
}

export function normalizeAppsScriptResponse(
  raw: unknown,
  upstreamHttpStatus: number,
  sensitiveValues: readonly string[] = [],
): NormalizedAppsScriptResponse | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null
  }

  const obj = raw as Record<string, unknown>

  const echoedRegistrationId = readSafeString(
    obj,
    ['registrationId', 'registration_id'],
    64,
    UUID_V4_PATTERN,
  )

  const certificateNumber = readSafeString(
    obj,
    ['certificateNumber', 'certificate_number', 'nomorSertifikat', 'nomor_sertifikat'],
    MAX_CERT_NUMBER_LENGTH,
    SAFE_SHORT_TEXT_PATTERN,
  )

  // Read Apps Script primary contract field certificateStatus accurately without
  // fabricating a created/ready state when missing, pending, or failed.
  let certificateStatus = readSafeString(
    obj,
    ['certificateStatus', 'certificate_status', 'pdfStatus', 'pdf_status', 'statusPdf', 'status_pdf'],
    MAX_STATUS_VALUE_LENGTH,
    SAFE_SHORT_TEXT_PATTERN,
  )
  if (!certificateStatus) {
    const pdfCreated = readBooleanFlag(obj, ['pdfCreated', 'pdf_created'])
    certificateStatus = pdfCreated === true ? 'created' : pdfCreated === false ? 'failed' : 'unknown'
  }

  // Read Apps Script primary contract field emailStatus accurately without ever
  // treating missing, pending, queued, or failed statuses as sent.
  let emailStatus = readSafeString(
    obj,
    ['emailStatus', 'email_status', 'statusEmail', 'status_email'],
    MAX_STATUS_VALUE_LENGTH,
    SAFE_SHORT_TEXT_PATTERN,
  )
  if (!emailStatus) {
    const emailSent = readBooleanFlag(obj, ['emailSent', 'email_sent'])
    emailStatus = emailSent === true ? 'sent' : emailSent === false ? 'failed' : 'unknown'
  }

  // Read processingState directly from Apps Script; never invent "completed" if omitted.
  const processingStateRaw = readSafeString(
    obj,
    ['processingState', 'processing_state', 'registrationStatus', 'registration_status', 'status'],
    MAX_STATUS_VALUE_LENGTH,
    SAFE_SHORT_TEXT_PATTERN,
  )
  const explicitSuccess = readBooleanFlag(obj, ['success', 'ok'])
  const stateLower = processingStateRaw?.toLowerCase() ?? ''
  const stateIndicatesFailure =
    stateLower === 'error' ||
    stateLower === 'failed' ||
    stateLower === 'rejected' ||
    stateLower === 'unauthorized' ||
    stateLower === 'duplicate'

  const isUpstreamHttpOk = upstreamHttpStatus >= 200 && upstreamHttpStatus < 300
  const success = isUpstreamHttpOk && explicitSuccess !== false && !stateIndicatesFailure
  const processingState = processingStateRaw ?? 'unknown'

  if (success) {
    return {
      success: true,
      httpStatus: 200,
      echoedRegistrationId: echoedRegistrationId ? echoedRegistrationId.toLowerCase() : null,
      certificateNumber,
      certificateStatus,
      emailStatus,
      processingState,
      errorCode: null,
      errorMessage: null,
    }
  }

  const rawErrorCode = readSafeString(
    obj,
    ['code', 'errorCode', 'error_code'],
    MAX_STATUS_VALUE_LENGTH,
    SAFE_SHORT_TEXT_PATTERN,
  )
  const rawErrorMessage = readSafeString(obj, ['error', 'message'], MAX_FIELD_ERROR_MESSAGE_LENGTH)
  const safeErrorMessage = rawErrorMessage
    ? sanitizeLogAndErrorText(rawErrorMessage, sensitiveValues)
    : null

  const normalizedCode = (rawErrorCode?.toLowerCase() ?? stateLower) || 'registration_failed'
  let httpStatus = 502
  if (normalizedCode === 'duplicate' || stateLower === 'duplicate') {
    httpStatus = 409
  } else if (
    normalizedCode === 'validation_error' ||
    normalizedCode === 'invalid_payload' ||
    stateLower === 'rejected'
  ) {
    httpStatus = 400
  } else if (normalizedCode === 'unauthorized' || stateLower === 'unauthorized') {
    httpStatus = 502
  }

  return {
    success: false,
    httpStatus,
    echoedRegistrationId: echoedRegistrationId ? echoedRegistrationId.toLowerCase() : null,
    certificateNumber,
    certificateStatus,
    emailStatus,
    processingState,
    errorCode: normalizedCode === 'unauthorized' ? 'upstream_auth_failed' : normalizedCode,
    errorMessage:
      normalizedCode === 'unauthorized'
        ? 'Layanan registrasi gagal melakukan autentikasi ke server sertifikat.'
        : (safeErrorMessage ?? 'Registrasi peserta belum dapat diselesaikan.'),
  }
}
