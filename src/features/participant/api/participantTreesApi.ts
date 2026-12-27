import { env } from '@/config/env'
import { requireSupabaseClient, type TypedSupabaseClient } from '@/lib/supabase'
import type {
  SubmitTreeInput,
  SubmitTreeResult,
  TrackingCodeLookupResult,
  TreeStatus,
} from '@/types'
import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_GPS_ACCURACY_METERS,
  MAX_UPLOAD_PHOTO_SIZE_BYTES,
  PLANTED_AT_MAX_DATE,
  PLANTED_AT_MIN_DATE,
  PLANTED_AT_MIN_TIMESTAMP_ISO,
  STUDY_PROGRAM_OPTIONS,
  TREE_SPECIES_OPTIONS,
} from '../constants/formOptions'
import { isValidPlantedDateInRange } from '@/utils/date'

export type ParticipantApiErrorKind = 'validation' | 'upload' | 'rpc'

export class ParticipantApiError extends Error {
  readonly kind: ParticipantApiErrorKind
  readonly code?: string
  readonly status?: number

  constructor(kind: ParticipantApiErrorKind, message: string, code?: string, status?: number) {
    super(message)
    this.name = 'ParticipantApiError'
    this.kind = kind
    if (code !== undefined) {
      this.code = code
    }
    if (status !== undefined) {
      this.status = status
    }
  }
}

const SUBMIT_TREE_FUNCTION_PATH = '/functions/v1/submit-tree'
const SUBMIT_REQUEST_TIMEOUT_MS = 45_000
const MAX_NOTES_LENGTH = 1000
const MAX_GPS_FUTURE_SKEW_MS = 10 * 60 * 1000
export const MAX_GPS_AGE_MS = 15 * 60 * 1000

const NETWORK_ERROR_PATTERN =
  /failed to fetch|networkerror|load failed|err_internet_disconnected|network request failed/i

function formatFriendlyErrorMessage(raw: string, fallbackPrefix: string): string {
  if (
    NETWORK_ERROR_PATTERN.test(raw) ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return `${fallbackPrefix}: tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.`
  }
  return `${fallbackPrefix}: ${sanitizeErrorMessage(raw)}`
}

const VALID_TREE_STATUSES: ReadonlySet<TreeStatus> = new Set(['pending', 'verified', 'rejected'])
const NIM_PATTERN = /^[A-Za-z0-9.-]+$/
const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
const TRACKING_CODE_PATTERN = /^[A-Z0-9-]+$/
const PLANTED_AT_MIN_TIMESTAMP_MS = Date.parse(PLANTED_AT_MIN_TIMESTAMP_ISO)

// Caches photo SHA-256 digests so participant form signatures stay stable across retries.
const photoSha256ByFile = new WeakMap<File, Promise<string>>()

export function isRequestFingerprintMismatchError(error: unknown): boolean {
  return (
    error instanceof ParticipantApiError &&
    error.kind === 'rpc' &&
    error.code === '23505' &&
    /id permintaan sudah digunakan/i.test(error.message)
  )
}

export function generateClientRequestId(): string {
  if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
    throw new ParticipantApiError(
      'upload',
      'Browser tidak mendukung pembuatan ID permintaan acak yang aman (HTTPS diperlukan).',
    )
  }
  return crypto.randomUUID()
}

export async function computePhotoSha256(file: File): Promise<string> {
  if (!(file instanceof File)) {
    throw new ParticipantApiError('validation', 'File foto tidak valid.')
  }

  const cached = photoSha256ByFile.get(file)
  if (cached) return cached

  if (
    typeof crypto === 'undefined' ||
    !crypto.subtle ||
    typeof crypto.subtle.digest !== 'function'
  ) {
    throw new ParticipantApiError(
      'upload',
      'Browser tidak mendukung penghitungan hash foto yang aman (HTTPS diperlukan).',
    )
  }

  const digestPromise = (async () => {
    const buffer = await file.arrayBuffer()
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
    const bytes = new Uint8Array(hashBuffer)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  })()

  photoSha256ByFile.set(file, digestPromise)
  try {
    return await digestPromise
  } catch (error) {
    photoSha256ByFile.delete(file)
    throw new ParticipantApiError(
      'upload',
      formatFriendlyErrorMessage(
        error instanceof Error ? error.message : 'Gagal membaca file foto.',
        'Gagal memproses sidik jari foto',
      ),
    )
  }
}

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [token]')
    .replace(/apikey[=:]\s*[^\s&]+/gi, 'apikey=[redacted]')
}

function getClient(kind: Exclude<ParticipantApiErrorKind, 'validation'>): TypedSupabaseClient {
  try {
    return requireSupabaseClient()
  } catch (error) {
    const message =
      error instanceof Error ? sanitizeErrorMessage(error.message) : 'Client Supabase belum siap.'
    throw new ParticipantApiError(kind, message)
  }
}

function isValidPlantedDate(dateStr: string): boolean {
  return isValidPlantedDateInRange(dateStr, PLANTED_AT_MIN_DATE, PLANTED_AT_MAX_DATE)
}

function validateAndNormalizeSubmitInput(input: SubmitTreeInput) {
  const fullName = input.fullName.trim()
  if (fullName.length < 2 || fullName.length > 120) {
    throw new ParticipantApiError('validation', 'Nama lengkap harus antara 2 hingga 120 karakter.')
  }

  const nim = input.nim.trim()
  if (nim.length < 5 || nim.length > 30 || !NIM_PATTERN.test(nim)) {
    throw new ParticipantApiError(
      'validation',
      'NIM harus antara 5 hingga 30 karakter dan hanya boleh berisi huruf, angka, titik, atau tanda hubung.',
    )
  }

  const studyProgram = input.studyProgram.trim()
  if (!STUDY_PROGRAM_OPTIONS.includes(studyProgram)) {
    throw new ParticipantApiError('validation', 'Program studi tidak terdaftar.')
  }

  if (!TREE_SPECIES_OPTIONS.includes(input.speciesCommonName)) {
    throw new ParticipantApiError('validation', 'Jenis pohon harus Mahoni, Sengon, atau Nangka.')
  }

  const { latitude, longitude, accuracyMeters } = input.coordinates
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new ParticipantApiError('validation', 'Latitude GPS tidak valid.')
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new ParticipantApiError('validation', 'Longitude GPS tidak valid.')
  }
  if (
    !Number.isFinite(accuracyMeters) ||
    accuracyMeters < 0 ||
    accuracyMeters > MAX_GPS_ACCURACY_METERS
  ) {
    throw new ParticipantApiError(
      'validation',
      `Akurasi GPS harus antara 0 hingga ${MAX_GPS_ACCURACY_METERS} meter.`,
    )
  }

  const gpsCapturedAt = input.gpsCapturedAt.trim()
  const gpsTimestampMs = Date.parse(gpsCapturedAt)
  if (
    !Number.isFinite(gpsTimestampMs) ||
    gpsTimestampMs < PLANTED_AT_MIN_TIMESTAMP_MS ||
    gpsTimestampMs > Date.now() + MAX_GPS_FUTURE_SKEW_MS
  ) {
    throw new ParticipantApiError('validation', 'Waktu pengambilan GPS tidak valid.')
  }
  if (Date.now() - gpsTimestampMs > MAX_GPS_AGE_MS) {
    throw new ParticipantApiError(
      'validation',
      'Koordinat GPS sudah terlalu lama (lebih dari 15 menit). Ambil ulang koordinat GPS terbaru.',
    )
  }

  const plantedAt = input.plantedAt.trim()
  if (!isValidPlantedDate(plantedAt)) {
    throw new ParticipantApiError(
      'validation',
      `Tanggal penanaman harus antara ${PLANTED_AT_MIN_DATE} hingga ${PLANTED_AT_MAX_DATE} (WIB).`,
    )
  }

  const photoFile = input.photoFile
  if (!(photoFile instanceof File)) {
    throw new ParticipantApiError('validation', 'File foto pohon wajib dilampirkan.')
  }
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(photoFile.type)) {
    throw new ParticipantApiError(
      'validation',
      'Format foto tidak didukung. Gunakan file JPEG, PNG, atau WebP.',
    )
  }
  if (photoFile.size <= 0) {
    throw new ParticipantApiError('validation', 'File foto kosong.')
  }
  if (photoFile.size > MAX_UPLOAD_PHOTO_SIZE_BYTES) {
    throw new ParticipantApiError(
      'validation',
      'Ukuran foto melebihi batas maksimal 3 MB.',
    )
  }

  const rawNotes = input.notes?.trim() ?? ''
  if (rawNotes.length > MAX_NOTES_LENGTH) {
    throw new ParticipantApiError('validation', 'Catatan maksimal 1.000 karakter.')
  }

  let clientRequestId: string | null = null
  if (input.clientRequestId !== undefined && input.clientRequestId !== null) {
    const trimmedReqId = input.clientRequestId.trim()
    if (trimmedReqId.length > 0) {
      if (!UUID_PATTERN.test(trimmedReqId)) {
        throw new ParticipantApiError('validation', 'ID permintaan tidak valid.')
      }
      clientRequestId = trimmedReqId.toLowerCase()
    }
  }

  return {
    payload: {
      fullName,
      nim,
      studyProgram,
      speciesCommonName: input.speciesCommonName,
      latitude,
      longitude,
      accuracyMeters,
      gpsCapturedAt: new Date(gpsTimestampMs).toISOString(),
      plantedAt,
      notes: rawNotes.length > 0 ? rawNotes : null,
      clientRequestId,
    },
    photoFile,
  }
}

function getSubmitTreeEndpointConfig(): { endpoint: string; anonKey: string } {
  if (!env.isSupabaseConfigured || !env.supabaseUrl || !env.supabaseAnonKey) {
    throw new ParticipantApiError(
      'rpc',
      'Client Supabase belum dikonfigurasi. Atur VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY terlebih dahulu.',
    )
  }
  return {
    endpoint: `${env.supabaseUrl.replace(/\/+$/, '')}${SUBMIT_TREE_FUNCTION_PATH}`,
    anonKey: env.supabaseAnonKey,
  }
}

function buildEdgeFunctionHeaders(anonKey: string): Record<string, string> {
  if (anonKey.startsWith('sb_publishable_')) {
    return { apikey: anonKey }
  }
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  }
}

function formatRetryAfterHint(retryAfterHeader: string | null): string {
  const seconds = Number(retryAfterHeader)
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  if (seconds >= 120) {
    return ` Coba lagi sekitar ${Math.ceil(seconds / 60)} menit.`
  }
  return ` Coba lagi dalam ${Math.ceil(seconds)} detik.`
}

function classifyHttpErrorKind(status: number, code?: string): ParticipantApiErrorKind {
  if (code?.startsWith('photo_') || status === 413) {
    return 'upload'
  }
  if (status === 400 || status === 415) {
    return 'validation'
  }
  return 'rpc'
}

// Submits photo and metadata atomically through the submit-tree Edge Function
// (no direct Storage upload and no direct client RPC call to submit_tree).
export async function submitTree(input: SubmitTreeInput): Promise<SubmitTreeResult> {
  const { payload, photoFile } = validateAndNormalizeSubmitInput(input)
  const { endpoint, anonKey } = getSubmitTreeEndpointConfig()

  const formData = new FormData()
  formData.set('payload', JSON.stringify(payload))
  formData.set('photo', photoFile, photoFile.name)

  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => controller.abort(), SUBMIT_REQUEST_TIMEOUT_MS)

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildEdgeFunctionHeaders(anonKey),
      body: formData,
      signal: controller.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ParticipantApiError(
        'rpc',
        'Waktu pengiriman habis karena koneksi lambat. Kirim ulang untuk memeriksa status dokumentasi Anda.',
        'request_timeout',
      )
    }
    throw new ParticipantApiError(
      'rpc',
      formatFriendlyErrorMessage(
        error instanceof Error ? error.message : 'Network request failed',
        'Gagal mengirim dokumentasi pohon',
      ),
    )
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

  if (!response.ok) {
    const code = typeof body?.code === 'string' && body.code.length > 0 ? body.code : undefined
    const rawError =
      typeof body?.error === 'string' && body.error.trim().length > 0
        ? sanitizeErrorMessage(body.error.trim())
        : 'Server gagal memproses pengiriman dokumentasi.'
    const retryHint =
      response.status === 429 ? formatRetryAfterHint(response.headers.get('retry-after')) : ''
    throw new ParticipantApiError(
      classifyHttpErrorKind(response.status, code),
      `${rawError}${retryHint}`,
      code,
      response.status,
    )
  }

  const trackingCode = typeof body?.tracking_code === 'string' ? body.tracking_code : ''
  const rawStatus = typeof body?.status === 'string' ? body.status : ''
  const createdAt = typeof body?.created_at === 'string' ? body.created_at : ''

  if (
    !trackingCode ||
    !VALID_TREE_STATUSES.has(rawStatus as TreeStatus) ||
    !createdAt
  ) {
    throw new ParticipantApiError(
      'rpc',
      'Server tidak mengembalikan konfirmasi Kode Pelacakan. Silakan coba kirim ulang.',
    )
  }

  return {
    trackingCode,
    status: rawStatus as TreeStatus,
    createdAt,
  }
}

// Looks up non-PII status metadata strictly through RPC `lookup_tree_by_tracking_code`.
export async function lookupTreeByTrackingCode(
  code: string,
): Promise<TrackingCodeLookupResult | null> {
  const normalizedCode = code.trim().toUpperCase()
  if (
    normalizedCode.length < 4 ||
    normalizedCode.length > 40 ||
    !TRACKING_CODE_PATTERN.test(normalizedCode)
  ) {
    throw new ParticipantApiError(
      'validation',
      'Kode Pelacakan harus antara 4 hingga 40 karakter dan hanya boleh berisi huruf, angka, atau tanda hubung.',
    )
  }

  const client = getClient('rpc')
  const { data, error } = await client.rpc('lookup_tree_by_tracking_code', {
    p_code: normalizedCode,
  })

  if (error) {
    throw new ParticipantApiError(
      'rpc',
      formatFriendlyErrorMessage(error.message, 'Gagal mencari Kode Pelacakan'),
      error.code,
    )
  }

  const row = data?.[0]
  if (!row) {
    return null
  }

  return {
    trackingCode: row.tracking_code,
    speciesCommonName: row.species_common_name,
    coordinates: {
      latitude: row.latitude,
      longitude: row.longitude,
      accuracyMeters: row.accuracy_meters,
    },
    plantedAt: row.planted_at,
    status: row.status,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  }
}
