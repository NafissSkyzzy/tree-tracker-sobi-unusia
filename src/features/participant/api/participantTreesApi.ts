import { requireSupabaseClient, type TypedSupabaseClient } from '@/lib/supabase'
import type {
  SubmitTreeInput,
  SubmitTreeResult,
  TrackingCodeLookupResult,
} from '@/types'
import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_GPS_ACCURACY_METERS,
  MAX_PHOTO_SIZE_BYTES,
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

  constructor(kind: ParticipantApiErrorKind, message: string, code?: string) {
    super(message)
    this.name = 'ParticipantApiError'
    this.kind = kind
    if (code !== undefined) {
      this.code = code
    }
  }
}

const TREE_PHOTOS_BUCKET = 'tree-photos'
const PHOTO_PATH_PREFIX = 'submissions/'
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

const MIME_TO_EXTENSION: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const NIM_PATTERN = /^[A-Za-z0-9.-]+$/
const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
const SHA256_HEX_PATTERN = /^[0-9a-fA-F]{64}$/
const PHOTO_PATH_PATTERN =
  /^submissions\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$/
const TRACKING_CODE_PATTERN = /^[A-Z0-9-]+$/
const PLANTED_AT_MIN_TIMESTAMP_MS = Date.parse(PLANTED_AT_MIN_TIMESTAMP_ISO)

// Tracks already-uploaded paths, in-flight uploads, and photo SHA-256 digests so
// double-taps and RPC retries reuse the exact same object instead of uploading duplicates.
const uploadedPhotoPathsByFile = new WeakMap<File, string>()
const uploadedPhotoPathsByRequestId = new Map<string, string>()
const inFlightUploadsByKey = new Map<string, Promise<string>>()
const inFlightUploadsByFile = new WeakMap<File, Promise<string>>()
const photoSha256ByFile = new WeakMap<File, Promise<string>>()

export interface UploadTreePhotoOptions {
  clientRequestId?: string | null | undefined
}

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

  const photoStoragePath = input.photoStoragePath.trim()
  if (!PHOTO_PATH_PATTERN.test(photoStoragePath)) {
    throw new ParticipantApiError('validation', 'Path foto Storage tidak valid.')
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
      clientRequestId = trimmedReqId
    }
  }

  let photoSha256: string | null = null
  if (input.photoSha256 !== undefined && input.photoSha256 !== null) {
    const trimmedSha = input.photoSha256.trim().toLowerCase()
    if (trimmedSha.length > 0) {
      if (!SHA256_HEX_PATTERN.test(trimmedSha)) {
        throw new ParticipantApiError('validation', 'Hash foto tidak valid.')
      }
      photoSha256 = trimmedSha
    }
  }

  return {
    fullName,
    nim,
    studyProgram,
    speciesCommonName: input.speciesCommonName,
    latitude,
    longitude,
    accuracyMeters,
    gpsCapturedAt: new Date(gpsTimestampMs).toISOString(),
    plantedAt,
    photoStoragePath,
    notes: rawNotes.length > 0 ? rawNotes : null,
    clientRequestId,
    photoSha256,
  }
}

export function clearUploadedPhotoPath(
  file?: File | null,
  clientRequestId?: string | null,
): void {
  if (file) {
    uploadedPhotoPathsByFile.delete(file)
  }
  const normalizedReqId = clientRequestId?.trim()
  if (normalizedReqId) {
    uploadedPhotoPathsByRequestId.delete(normalizedReqId)
  }
}

// Uploads one image to private bucket `tree-photos` and returns its storage path.
// Deduplicates concurrent uploads with an in-flight lock and caches completed paths per
// clientRequestId (and File instance) so RPC retries reuse the same object.
export async function uploadTreePhoto(
  file: File,
  options: UploadTreePhotoOptions = {},
): Promise<string> {
  if (!(file instanceof File)) {
    throw new ParticipantApiError('validation', 'File foto tidak valid.')
  }

  if (!ALLOWED_PHOTO_MIME_TYPES.includes(file.type)) {
    throw new ParticipantApiError(
      'validation',
      'Format foto tidak didukung. Gunakan file JPEG, PNG, atau WebP.',
    )
  }

  const extension = MIME_TO_EXTENSION[file.type]
  if (!extension) {
    throw new ParticipantApiError(
      'validation',
      'Ekstensi foto tidak dapat ditentukan dari tipe MIME.',
    )
  }

  if (file.size <= 0) {
    throw new ParticipantApiError('validation', 'File foto kosong.')
  }

  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    throw new ParticipantApiError('validation', 'Ukuran foto melebihi batas maksimal 10 MB.')
  }

  const rawReqId = options.clientRequestId?.trim() ?? ''
  let normalizedReqId: string | null = null
  if (rawReqId.length > 0) {
    if (!UUID_PATTERN.test(rawReqId)) {
      throw new ParticipantApiError('validation', 'ID permintaan tidak valid.')
    }
    normalizedReqId = rawReqId
  }

  if (normalizedReqId) {
    const cachedByReq = uploadedPhotoPathsByRequestId.get(normalizedReqId)
    if (cachedByReq) {
      return cachedByReq
    }
    const inFlightByReq = inFlightUploadsByKey.get(normalizedReqId)
    if (inFlightByReq) {
      return inFlightByReq
    }
  }

  const cachedPath = uploadedPhotoPathsByFile.get(file)
  if (cachedPath) {
    if (normalizedReqId) {
      uploadedPhotoPathsByRequestId.set(normalizedReqId, cachedPath)
    }
    return cachedPath
  }

  const inFlightByFile = inFlightUploadsByFile.get(file)
  if (inFlightByFile) {
    const resolvedPath = await inFlightByFile
    if (normalizedReqId) {
      uploadedPhotoPathsByRequestId.set(normalizedReqId, resolvedPath)
    }
    return resolvedPath
  }

  if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
    throw new ParticipantApiError(
      'upload',
      'Browser tidak mendukung pembuatan ID foto acak yang aman (HTTPS diperlukan).',
    )
  }

  const uploadPromise = (async () => {
    const storagePath = `${PHOTO_PATH_PREFIX}${crypto.randomUUID()}.${extension}`
    const client = getClient('upload')

    const { data, error } = await client.storage
      .from(TREE_PHOTOS_BUCKET)
      .upload(storagePath, file, {
        upsert: false,
        contentType: file.type,
      })

    if (error || !data?.path) {
      throw new ParticipantApiError(
        'upload',
        formatFriendlyErrorMessage(
          error?.message || 'Path penyimpanan tidak dikembalikan.',
          'Gagal mengunggah foto ke penyimpanan',
        ),
      )
    }

    uploadedPhotoPathsByFile.set(file, data.path)
    if (normalizedReqId) {
      uploadedPhotoPathsByRequestId.set(normalizedReqId, data.path)
    }
    return data.path
  })()

  inFlightUploadsByFile.set(file, uploadPromise)
  if (normalizedReqId) {
    inFlightUploadsByKey.set(normalizedReqId, uploadPromise)
  }

  try {
    return await uploadPromise
  } finally {
    inFlightUploadsByFile.delete(file)
    if (normalizedReqId && inFlightUploadsByKey.get(normalizedReqId) === uploadPromise) {
      inFlightUploadsByKey.delete(normalizedReqId)
    }
  }
}

// Submits one tree record strictly through RPC `submit_tree` (no direct INSERT to public.trees).
export async function submitTree(input: SubmitTreeInput): Promise<SubmitTreeResult> {
  const payload = validateAndNormalizeSubmitInput(input)
  const client = getClient('rpc')

  const { data, error } = await client.rpc('submit_tree', {
    p_full_name: payload.fullName,
    p_nim: payload.nim,
    p_study_program: payload.studyProgram,
    p_species_common_name: payload.speciesCommonName,
    p_latitude: payload.latitude,
    p_longitude: payload.longitude,
    p_accuracy_meters: payload.accuracyMeters,
    p_gps_captured_at: payload.gpsCapturedAt,
    p_planted_at: payload.plantedAt,
    p_photo_storage_path: payload.photoStoragePath,
    p_notes: payload.notes,
    p_client_request_id: payload.clientRequestId,
    p_photo_sha256: payload.photoSha256,
  })

  if (error) {
    throw new ParticipantApiError(
      'rpc',
      formatFriendlyErrorMessage(error.message, 'Gagal menyimpan dokumentasi pohon'),
      error.code,
    )
  }

  const created = data?.[0]
  if (!created || !created.tracking_code || !created.status || !created.created_at) {
    throw new ParticipantApiError(
      'rpc',
      'Server tidak mengembalikan konfirmasi Kode Pelacakan. Silakan coba kirim ulang.',
    )
  }

  return {
    trackingCode: created.tracking_code,
    status: created.status,
    createdAt: created.created_at,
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
