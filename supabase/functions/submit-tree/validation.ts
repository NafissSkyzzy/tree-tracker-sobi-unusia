// Pure runtime-agnostic validation, magic-byte inspection, hashing, Turnstile,
// CORS, and error-classification helpers for the submit-tree Edge Function.
// Uses standard Web APIs only so it runs identically in Deno and Node unit tests.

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

export const TREE_SPECIES_OPTIONS = ['Mahoni', 'Sengon', 'Nangka'] as const
export type TreeSpecies = (typeof TREE_SPECIES_OPTIONS)[number]

export const MAX_GPS_ACCURACY_METERS = 30
export const PLANTED_AT_MIN_DATE = '2026-01-01'
export const PLANTED_AT_MAX_DATE = '2026-12-28'
export const PLANTED_AT_MIN_TIMESTAMP_MS = Date.parse('2026-01-01T00:00:00+07:00')
export const MAX_GPS_FUTURE_SKEW_MS = 10 * 60 * 1000
export const MAX_NOTES_LENGTH = 1000
export const MAX_PAYLOAD_JSON_BYTES = 16 * 1024
export const MAX_TURNSTILE_TOKEN_LENGTH = 4096

// Client compression targets 200-500 KB; 3 MB provides safe headroom for detailed
// canopy photos while cutting anonymous upload blast radius well below 10 MB.
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024
export const MAX_MULTIPART_CONTENT_LENGTH = MAX_PHOTO_BYTES + 64 * 1024

// Campus/cellular CGNAT-friendly defaults (10-minute rolling window).
export const RATE_LIMIT_WINDOW_SECONDS = 600
export const RATE_LIMIT_IP_MAX = 15
export const RATE_LIMIT_NIM_MAX = 5
export const MIN_HMAC_SECRET_LENGTH = 32

export const EXPECTED_TURNSTILE_ACTION = 'submit_tree'
const TURNSTILE_SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const TURNSTILE_TIMEOUT_MS = 5000

const NIM_PATTERN = /^[A-Za-z0-9.-]+$/
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
const IPV4_PART_PATTERN = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
const IPV6_HEX_GROUP_PATTERN = /^[0-9a-f]{1,4}$/

function isValidIpv4(value: string): boolean {
  const parts = value.split('.')
  return parts.length === 4 && parts.every((part) => IPV4_PART_PATTERN.test(part))
}

function normalizeAndValidateIp(raw: string): string | null {
  const candidate = raw.trim().toLowerCase()
  if (!candidate || candidate.length > 64) return null
  if (isValidIpv4(candidate)) return candidate

  // Unwrap IPv4-mapped IPv6 addresses (e.g. ::ffff:203.0.113.5) so both share one bucket.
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

export type DetectedImageMime = 'image/jpeg' | 'image/png' | 'image/webp'
export type DetectedImageExt = 'jpg' | 'png' | 'webp'

export interface DetectedImageType {
  mime: DetectedImageMime
  ext: DetectedImageExt
}

export interface ValidatedPhotoResult extends DetectedImageType {
  sizeBytes: number
  sha256Hex: string
}

export interface ValidatedSubmissionPayload {
  fullName: string
  nim: string
  studyProgram: string
  speciesCommonName: TreeSpecies
  latitude: number
  longitude: number
  accuracyMeters: number
  gpsCapturedAt: string
  plantedAt: string
  notes: string | null
  clientRequestId: string | null
}

export interface ValidationFailure {
  ok: false
  status: number
  code: string
  message: string
}

export type ValidationResult<T> = { ok: true; value: T } | ValidationFailure

export function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [token]')
    .replace(/apikey[=:]\s*[^\s&]+/gi, 'apikey=[redacted]')
}

export function isValidIsoDateInRange(dateStr: string, minDate: string, maxDate: string): boolean {
  const match = ISO_DATE_PATTERN.exec(dateStr)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  const isCalendarValid =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  if (!isCalendarValid) return false
  return dateStr >= minDate && dateStr <= maxDate
}

function normalizeDeclaredMime(raw: string): string {
  const lower = raw.trim().toLowerCase()
  if (lower === 'image/jpg') return 'image/jpeg'
  return lower
}

function extractNormalizedExtension(filename: string): string | null {
  const trimmed = filename.trim()
  const dotIndex = trimmed.lastIndexOf('.')
  if (dotIndex <= 0 || dotIndex === trimmed.length - 1) return null
  const ext = trimmed.slice(dotIndex + 1).toLowerCase()
  if (ext === 'jpeg') return 'jpg'
  return ext
}

// Inspects actual binary signatures instead of trusting Content-Type or filename extension.
export function detectImageFromMagicBytes(bytes: Uint8Array): DetectedImageType | null {
  if (bytes.length < 12) return null

  const b0 = bytes[0] ?? 0
  const b1 = bytes[1] ?? 0
  const b2 = bytes[2] ?? 0
  const b3 = bytes[3] ?? 0

  // JPEG: FF D8 FF followed by a standard JPEG marker prefix.
  if (b0 === 0xff && b1 === 0xd8 && b2 === 0xff) {
    const isJpegMarker =
      (b3 >= 0xe0 && b3 <= 0xef) ||
      b3 === 0xdb ||
      b3 === 0xc0 ||
      b3 === 0xc1 ||
      b3 === 0xc2 ||
      b3 === 0xc4 ||
      b3 === 0xee ||
      b3 === 0xfe
    if (isJpegMarker) {
      return { mime: 'image/jpeg', ext: 'jpg' }
    }
    return null
  }

  // PNG: 8-byte signature followed by IHDR chunk header.
  if (
    bytes.length >= 24 &&
    b0 === 0x89 &&
    b1 === 0x50 &&
    b2 === 0x4e &&
    b3 === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a &&
    bytes[12] === 0x49 &&
    bytes[13] === 0x48 &&
    bytes[14] === 0x44 &&
    bytes[15] === 0x52
  ) {
    return { mime: 'image/png', ext: 'png' }
  }

  // WebP: RIFF....WEBP followed by a valid VP8/VP8L/VP8X chunk header.
  if (
    bytes.length >= 16 &&
    b0 === 0x52 &&
    b1 === 0x49 &&
    b2 === 0x46 &&
    b3 === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50 &&
    bytes[12] === 0x56 &&
    bytes[13] === 0x50 &&
    bytes[14] === 0x38 &&
    (bytes[15] === 0x20 || bytes[15] === 0x4c || bytes[15] === 0x58)
  ) {
    return { mime: 'image/webp', ext: 'webp' }
  }

  return null
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function validateUploadedPhoto(
  declaredMimeRaw: string,
  filename: string,
  bytes: Uint8Array,
): Promise<ValidationResult<ValidatedPhotoResult>> {
  if (bytes.byteLength <= 0) {
    return {
      ok: false,
      status: 400,
      code: 'photo_empty',
      message: 'File foto kosong. Ambil atau pilih foto lain.',
    }
  }

  if (bytes.byteLength > MAX_PHOTO_BYTES) {
    return {
      ok: false,
      status: 413,
      code: 'photo_too_large',
      message: 'Ukuran foto melebihi batas maksimal 3 MB.',
    }
  }

  const detected = detectImageFromMagicBytes(bytes)
  if (!detected) {
    return {
      ok: false,
      status: 400,
      code: 'photo_invalid_signature',
      message: 'Isi file foto tidak valid atau bukan gambar JPEG, PNG, atau WebP.',
    }
  }

  const declaredMime = normalizeDeclaredMime(declaredMimeRaw)
  if (declaredMime.length > 0 && declaredMime !== detected.mime) {
    return {
      ok: false,
      status: 400,
      code: 'photo_mime_mismatch',
      message: 'Format MIME foto tidak sesuai dengan isi file sebenarnya.',
    }
  }

  const ext = extractNormalizedExtension(filename)
  if (ext !== null && ext !== detected.ext) {
    return {
      ok: false,
      status: 400,
      code: 'photo_extension_mismatch',
      message: 'Ekstensi file foto tidak sesuai dengan format gambar sebenarnya.',
    }
  }

  const digest = await sha256Hex(bytes)
  return {
    ok: true,
    value: {
      mime: detected.mime,
      ext: detected.ext,
      sizeBytes: bytes.byteLength,
      sha256Hex: digest,
    },
  }
}

export function validateSubmissionPayload(
  raw: unknown,
  nowMs: number = Date.now(),
): ValidationResult<ValidatedSubmissionPayload> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_payload',
      message: 'Format data dokumentasi tidak valid.',
    }
  }

  const record = raw as Record<string, unknown>

  const fullName = typeof record.fullName === 'string' ? record.fullName.trim() : ''
  if (fullName.length < 2 || fullName.length > 120) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_full_name',
      message: 'Nama lengkap harus antara 2 hingga 120 karakter.',
    }
  }

  const nim = typeof record.nim === 'string' ? record.nim.trim() : ''
  if (nim.length < 5 || nim.length > 30 || !NIM_PATTERN.test(nim)) {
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

  const speciesRaw =
    typeof record.speciesCommonName === 'string' ? record.speciesCommonName.trim() : ''
  if (!(TREE_SPECIES_OPTIONS as readonly string[]).includes(speciesRaw)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_species',
      message: 'Jenis pohon harus Mahoni, Sengon, atau Nangka.',
    }
  }
  const speciesCommonName = speciesRaw as TreeSpecies

  const latitude = typeof record.latitude === 'number' ? record.latitude : Number.NaN
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_latitude',
      message: 'Latitude GPS tidak valid.',
    }
  }

  const longitude = typeof record.longitude === 'number' ? record.longitude : Number.NaN
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_longitude',
      message: 'Longitude GPS tidak valid.',
    }
  }

  const accuracyMeters =
    typeof record.accuracyMeters === 'number' ? record.accuracyMeters : Number.NaN
  if (
    !Number.isFinite(accuracyMeters) ||
    accuracyMeters < 0 ||
    accuracyMeters > MAX_GPS_ACCURACY_METERS
  ) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_accuracy',
      message: `Akurasi GPS harus antara 0 hingga ${MAX_GPS_ACCURACY_METERS} meter.`,
    }
  }

  const gpsCapturedAtRaw =
    typeof record.gpsCapturedAt === 'string' ? record.gpsCapturedAt.trim() : ''
  const gpsTimestampMs = Date.parse(gpsCapturedAtRaw)
  if (
    !Number.isFinite(gpsTimestampMs) ||
    gpsTimestampMs < PLANTED_AT_MIN_TIMESTAMP_MS ||
    gpsTimestampMs > nowMs + MAX_GPS_FUTURE_SKEW_MS
  ) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_gps_timestamp',
      message: 'Waktu pengambilan GPS tidak valid.',
    }
  }

  const plantedAt = typeof record.plantedAt === 'string' ? record.plantedAt.trim() : ''
  if (!isValidIsoDateInRange(plantedAt, PLANTED_AT_MIN_DATE, PLANTED_AT_MAX_DATE)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_planted_at',
      message: `Tanggal penanaman harus antara ${PLANTED_AT_MIN_DATE} hingga ${PLANTED_AT_MAX_DATE} (WIB).`,
    }
  }

  let notes: string | null = null
  if (record.notes !== undefined && record.notes !== null) {
    if (typeof record.notes !== 'string') {
      return {
        ok: false,
        status: 400,
        code: 'invalid_notes',
        message: 'Format catatan tidak valid.',
      }
    }
    const trimmedNotes = record.notes.trim()
    if (trimmedNotes.length > MAX_NOTES_LENGTH) {
      return {
        ok: false,
        status: 400,
        code: 'notes_too_long',
        message: 'Catatan maksimal 1.000 karakter.',
      }
    }
    notes = trimmedNotes.length > 0 ? trimmedNotes : null
  }

  let clientRequestId: string | null = null
  if (record.clientRequestId !== undefined && record.clientRequestId !== null) {
    if (typeof record.clientRequestId !== 'string') {
      return {
        ok: false,
        status: 400,
        code: 'invalid_client_request_id',
        message: 'ID permintaan tidak valid.',
      }
    }
    const trimmedReqId = record.clientRequestId.trim()
    if (trimmedReqId.length > 0) {
      if (!UUID_PATTERN.test(trimmedReqId)) {
        return {
          ok: false,
          status: 400,
          code: 'invalid_client_request_id',
          message: 'ID permintaan tidak valid.',
        }
      }
      clientRequestId = trimmedReqId.toLowerCase()
    }
  }

  return {
    ok: true,
    value: {
      fullName,
      nim,
      studyProgram,
      speciesCommonName,
      latitude,
      longitude,
      accuracyMeters,
      gpsCapturedAt: new Date(gpsTimestampMs).toISOString(),
      plantedAt,
      notes,
      clientRequestId,
    },
  }
}

export async function computeDailyRateLimitKey(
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
    encoder.encode(`${scope}:${utcDate}:${normalized}`),
  )
  const hex = Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
  return `${scope}:${utcDate}:${hex}`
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

export function parseCsvAllowlist(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0)
}

export function resolveCorsOrigin(
  originHeader: string | null,
  allowedOrigins: readonly string[],
): string | null {
  if (!originHeader || allowedOrigins.length === 0) return null
  const normalized = originHeader.trim().toLowerCase()
  const matched = allowedOrigins.find((entry) => entry === normalized)
  return matched ? originHeader.trim() : null
}

export interface TurnstileVerifyResult {
  ok: boolean
  status: number
  code: string
  message: string
}

interface TurnstileSiteverifyResponse {
  success?: unknown
  hostname?: unknown
  action?: unknown
}

export async function verifyTurnstileToken(params: {
  secret: string
  token: string
  remoteIp: string
  allowedHostnames: readonly string[]
  expectedAction?: string
  fetchFn?: typeof fetch
}): Promise<TurnstileVerifyResult> {
  const {
    secret,
    token,
    remoteIp,
    allowedHostnames,
    expectedAction = EXPECTED_TURNSTILE_ACTION,
    fetchFn = fetch,
  } = params

  if (allowedHostnames.length === 0) {
    return {
      ok: false,
      status: 500,
      code: 'turnstile_misconfigured',
      message: 'Konfigurasi verifikasi keamanan belum lengkap.',
    }
  }

  const trimmedToken = token.trim()
  if (trimmedToken.length === 0 || trimmedToken.length > MAX_TURNSTILE_TOKEN_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: 'turnstile_missing',
      message: 'Verifikasi keamanan wajib diselesaikan sebelum mengirim dokumentasi.',
    }
  }

  const formBody = new URLSearchParams()
  formBody.set('secret', secret)
  formBody.set('response', trimmedToken)
  if (remoteIp !== 'unknown') {
    formBody.set('remoteip', remoteIp)
  }

  let response: Response
  try {
    response = await fetchFn(TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
      signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
    })
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'turnstile_unavailable',
      message: 'Layanan verifikasi keamanan sedang tidak dapat dihubungi. Coba lagi sebentar.',
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      status: 503,
      code: 'turnstile_unavailable',
      message: 'Layanan verifikasi keamanan sedang mengalami gangguan. Coba lagi sebentar.',
    }
  }

  let data: TurnstileSiteverifyResponse
  try {
    data = (await response.json()) as TurnstileSiteverifyResponse
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'turnstile_invalid_response',
      message: 'Respons verifikasi keamanan tidak valid. Coba muat ulang verifikasi.',
    }
  }

  if (data.success !== true) {
    return {
      ok: false,
      status: 403,
      code: 'turnstile_failed',
      message: 'Verifikasi keamanan tidak valid atau kedaluwarsa. Selesaikan ulang verifikasi.',
    }
  }

  const hostname = typeof data.hostname === 'string' ? data.hostname.trim().toLowerCase() : ''
  if (!hostname || !allowedHostnames.includes(hostname)) {
    return {
      ok: false,
      status: 403,
      code: 'turnstile_hostname_mismatch',
      message: 'Asal verifikasi keamanan tidak diizinkan.',
    }
  }

  const action = typeof data.action === 'string' ? data.action.trim() : ''
  if (action !== expectedAction) {
    return {
      ok: false,
      status: 403,
      code: 'turnstile_action_mismatch',
      message: 'Jenis verifikasi keamanan tidak sesuai.',
    }
  }

  return {
    ok: true,
    status: 200,
    code: 'ok',
    message: 'ok',
  }
}

export type RpcErrorDisposition = 'deterministic' | 'ambiguous'

const DETERMINISTIC_SQLSTATES = new Set([
  '22001',
  '22003',
  '22007',
  '22008',
  '22023',
  '22P02',
  '23502',
  '23503',
  '23505',
  '23514',
  '42501',
  'P0001',
  'P0002',
  'P0003',
  'PGRST202',
  'PGRST203',
  'PGRST204',
])

// Distinguishes confirmed rollback errors (safe to delete exclusive upload immediately)
// from ambiguous network/timeout/5xx errors where commit status is unknown.
export function classifyRpcError(error: { code?: string | undefined; message?: string | undefined }): RpcErrorDisposition {
  const code = error.code?.trim().toUpperCase() ?? ''
  if (DETERMINISTIC_SQLSTATES.has(code)) {
    return 'deterministic'
  }
  return 'ambiguous'
}

export function mapRpcErrorToHttpStatus(code?: string): number {
  switch (code?.toUpperCase()) {
    case '23505':
      return 409
    case '22001':
    case '22003':
    case '22007':
    case '22008':
    case '22023':
    case '22P02':
    case '23502':
    case '23503':
    case '23514':
    case 'P0001':
    case 'P0002':
    case 'P0003':
      return 400
    case '42501':
      return 403
    default:
      return 503
  }
}
