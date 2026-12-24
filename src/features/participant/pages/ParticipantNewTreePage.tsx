import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  Camera,
  Check,
  ChevronDown,
  Copy,
  Crosshair,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import type { SubmitTreeResult, TreeStatus } from '@/types'
import {
  clearUploadedPhotoPath,
  computePhotoSha256,
  generateClientRequestId,
  isRequestFingerprintMismatchError,
  MAX_GPS_AGE_MS,
  ParticipantApiError,
  submitTree,
  uploadTreePhoto,
} from '../api/participantTreesApi'
import { FieldCanopyHero } from '../components/FieldCanopyHero'
import { FieldStepCard } from '../components/FieldStepCard'
import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_GPS_ACCURACY_METERS,
  MAX_PHOTO_SIZE_BYTES,
  PLANTED_AT_MAX_DATE,
  PLANTED_AT_MIN_DATE,
  STUDY_PROGRAM_OPTIONS,
  TREE_SPECIES_OPTIONS,
} from '../constants/formOptions'
import { isValidPlantedDateInRange } from '@/utils/date'
import {
  compressTreePhoto,
  isHeicLikeFile,
  MAX_INPUT_PHOTO_BYTES,
  PhotoCompressionError,
  resolveAcceptedPhotoMime,
  type CompressedPhotoResult,
} from '../utils/compressTreePhoto'
import '../styles/canopyField.css'

const MAX_GPS_FUTURE_SKEW_MS = 10 * 60 * 1000
const GPS_FRESH_FIX_MAX_AGE_MS = 2 * 60 * 1000
const GPS_TIMEOUT_MS = 25000
const DRAFT_STORAGE_KEY = 'tree-tracker:participant-draft:v1'
const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
const NETWORK_ERROR_PATTERN =
  /failed to fetch|networkerror|load failed|err_internet_disconnected|network request failed/i

interface StoredGpsDraft {
  latitude: number
  longitude: number
  accuracyMeters: number
  gpsCapturedAt: string
}

interface ParticipantFormDraft {
  fullName: string
  nim: string
  studyProgram: string
  speciesCommonName: string
  plantedAt: string
  notes: string
  gps: StoredGpsDraft | null
  clientRequestId: string | null
  submissionSignature: string | null
}

interface LoadedDraftState {
  draft: ParticipantFormDraft
  restored: boolean
  droppedStaleGps: boolean
}

const EMPTY_DRAFT: ParticipantFormDraft = {
  fullName: '',
  nim: '',
  studyProgram: '',
  speciesCommonName: '',
  plantedAt: '',
  notes: '',
  gps: null,
  clientRequestId: null,
  submissionSignature: null,
}

const FIELD_ERROR_ORDER: readonly FormFieldKey[] = [
  'fullName',
  'nim',
  'studyProgram',
  'speciesCommonName',
  'plantedAt',
  'gps',
  'photo',
  'notes',
]

const FIELD_FOCUS_IDS: Readonly<Record<FormFieldKey, string>> = {
  fullName: 'full-name',
  nim: 'nim',
  studyProgram: 'study-program',
  speciesCommonName: 'species-common-name',
  plantedAt: 'planted-at',
  gps: 'gps-capture-btn',
  photo: 'photo-camera-btn',
  notes: 'notes',
}

function isValidGpsValues(
  lat: number,
  lng: number,
  accuracy: number,
  timestampMs: number,
  maxAgeMs: number,
): boolean {
  const now = Date.now()
  return (
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180 &&
    Number.isFinite(accuracy) &&
    accuracy >= 0 &&
    accuracy <= MAX_GPS_ACCURACY_METERS &&
    Number.isFinite(timestampMs) &&
    timestampMs > 0 &&
    timestampMs <= now + MAX_GPS_FUTURE_SKEW_MS &&
    now - timestampMs <= maxAgeMs
  )
}

function loadParticipantDraft(): LoadedDraftState {
  if (typeof window === 'undefined') {
    return { draft: EMPTY_DRAFT, restored: false, droppedStaleGps: false }
  }
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return { draft: EMPTY_DRAFT, restored: false, droppedStaleGps: false }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY)
      return { draft: EMPTY_DRAFT, restored: false, droppedStaleGps: false }
    }
    const obj = parsed as Record<string, unknown>
    const fullName = typeof obj.fullName === 'string' ? obj.fullName.slice(0, 120) : ''
    const nim = typeof obj.nim === 'string' ? obj.nim.slice(0, 30) : ''
    const studyProgram =
      typeof obj.studyProgram === 'string' && STUDY_PROGRAM_OPTIONS.includes(obj.studyProgram)
        ? obj.studyProgram
        : ''
    const speciesCommonName =
      typeof obj.speciesCommonName === 'string' &&
      (TREE_SPECIES_OPTIONS as readonly string[]).includes(obj.speciesCommonName)
        ? obj.speciesCommonName
        : ''
    const plantedAt =
      typeof obj.plantedAt === 'string' && isValidPlantedDate(obj.plantedAt) ? obj.plantedAt : ''
    const notes = typeof obj.notes === 'string' ? obj.notes.slice(0, 1000) : ''

    let gps: StoredGpsDraft | null = null
    let droppedStaleGps = false
    if (typeof obj.gps === 'object' && obj.gps !== null) {
      const rawGps = obj.gps as Record<string, unknown>
      const lat = typeof rawGps.latitude === 'number' ? rawGps.latitude : Number.NaN
      const lng = typeof rawGps.longitude === 'number' ? rawGps.longitude : Number.NaN
      const acc = typeof rawGps.accuracyMeters === 'number' ? rawGps.accuracyMeters : Number.NaN
      const cap = typeof rawGps.gpsCapturedAt === 'string' ? rawGps.gpsCapturedAt : ''
      const tsMs = cap ? Date.parse(cap) : Number.NaN
      if (isValidGpsValues(lat, lng, acc, tsMs, MAX_GPS_AGE_MS)) {
        gps = { latitude: lat, longitude: lng, accuracyMeters: acc, gpsCapturedAt: cap }
      } else if (Number.isFinite(tsMs) && tsMs > 0) {
        droppedStaleGps = true
      }
    }

    const clientRequestId =
      typeof obj.clientRequestId === 'string' && UUID_PATTERN.test(obj.clientRequestId)
        ? obj.clientRequestId
        : null
    const submissionSignature =
      typeof obj.submissionSignature === 'string' && obj.submissionSignature.length <= 4000
        ? obj.submissionSignature
        : null

    const restored = Boolean(
      fullName || nim || studyProgram || speciesCommonName || plantedAt || notes || gps,
    )
    return {
      draft: {
        fullName,
        nim,
        studyProgram,
        speciesCommonName,
        plantedAt,
        notes,
        gps,
        clientRequestId,
        submissionSignature,
      },
      restored,
      droppedStaleGps,
    }
  } catch {
    return { draft: EMPTY_DRAFT, restored: false, droppedStaleGps: false }
  }
}

function saveParticipantDraft(draft: ParticipantFormDraft): void {
  if (typeof window === 'undefined') return
  try {
    const hasAnyValue = Boolean(
      draft.fullName ||
        draft.nim ||
        draft.studyProgram ||
        draft.speciesCommonName ||
        draft.plantedAt ||
        draft.notes ||
        draft.gps ||
        draft.clientRequestId,
    )
    if (!hasAnyValue) {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY)
      return
    }
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
}

function clearParticipantDraft(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // Ignore storage access errors.
  }
}

function formatSubmitErrorMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : ''
  if (
    NETWORK_ERROR_PATTERN.test(raw) ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba kirim lagi.'
  }
  return raw || fallback
}

function isValidPlantedDate(dateStr: string): boolean {
  return isValidPlantedDateInRange(dateStr, PLANTED_AT_MIN_DATE, PLANTED_AT_MAX_DATE)
}

function buildSubmissionSignature(params: {
  fullName: string
  nim: string
  studyProgram: string
  speciesCommonName: string
  latitude: number
  longitude: number
  accuracyMeters: number
  gpsCapturedAt: string
  plantedAt: string
  notes: string | null
  photoSha256: string
}): string {
  return JSON.stringify([
    'v2',
    params.fullName.trim(),
    params.nim.trim(),
    params.studyProgram.trim(),
    params.speciesCommonName.trim(),
    params.latitude === 0 ? 0 : params.latitude,
    params.longitude === 0 ? 0 : params.longitude,
    params.accuracyMeters === 0 ? 0 : params.accuracyMeters,
    new Date(Date.parse(params.gpsCapturedAt)).toISOString(),
    params.plantedAt.trim(),
    params.photoSha256.trim().toLowerCase(),
    params.notes ? params.notes.trim() : null,
  ])
}

const speciesEnum = z.enum(TREE_SPECIES_OPTIONS, {
  error: 'Pilih jenis pohon yang tersedia (Mahoni, Sengon, atau Nangka).',
})

const treeSubmissionSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Masukkan nama lengkap minimal 2 karakter.')
    .max(120, 'Nama lengkap maksimal 120 karakter.'),
  nim: z
    .string()
    .trim()
    .min(5, 'Masukkan NIM minimal 5 karakter.')
    .max(30, 'NIM maksimal 30 karakter.')
    .regex(/^[A-Za-z0-9.-]+$/, 'NIM hanya boleh berisi huruf, angka, titik, atau tanda hubung.'),
  studyProgram: z
    .string()
    .trim()
    .refine((value) => STUDY_PROGRAM_OPTIONS.includes(value), {
      message: 'Pilih program studi resmi yang tersedia.',
    }),
  speciesCommonName: speciesEnum,
  plantedAt: z
    .string()
    .trim()
    .min(1, 'Pilih tanggal penanaman.')
    .refine(isValidPlantedDate, {
      message: `Tanggal penanaman harus antara ${PLANTED_AT_MIN_DATE} hingga ${PLANTED_AT_MAX_DATE} (WIB).`,
    }),
  notes: z.string().trim().max(1000, 'Catatan maksimal 1.000 karakter.').optional(),
})

type FormFieldKey = keyof z.infer<typeof treeSubmissionSchema> | 'gps' | 'photo'
type FieldErrors = Partial<Record<FormFieldKey, string>>
type GeoStatus = 'idle' | 'locating' | 'captured' | 'error'
type SubmitPhase = 'idle' | 'uploading' | 'submitting'

const GPS_STATUS_META: Record<GeoStatus, { label: string; className: string; marker: string }> = {
  idle: { label: 'Belum diambil', className: 'kv-badge-neutral', marker: 'o' },
  locating: { label: 'Mengambil GPS...', className: 'kv-badge-warning', marker: '~' },
  captured: { label: 'Berhasil', className: 'kv-badge-forest', marker: '+' },
  error: { label: 'Gagal', className: 'kv-badge-error', marker: '!' },
}

const SUBMISSION_STATUS_META: Record<TreeStatus, { label: string; className: string }> = {
  verified: { label: 'Terverifikasi', className: 'kv-badge-forest' },
  rejected: { label: 'Ditolak', className: 'kv-badge-error' },
  pending: { label: 'Menunggu Pemeriksaan', className: 'kv-badge-warning' },
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatAccuracy(meters: number): string {
  return Number.isInteger(meters) ? String(meters) : meters.toFixed(1)
}

function formatCaptureTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  })
}

function getGeolocationErrorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Izin lokasi ditolak. Aktifkan izin lokasi di browser lalu ambil ulang GPS.'
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return 'Sinyal GPS tidak tersedia. Pastikan layanan lokasi aktif lalu coba lagi di area terbuka.'
  }
  if (error.code === error.TIMEOUT) {
    return 'Waktu pengambilan GPS habis. Pindah ke area terbuka dan coba ambil ulang GPS.'
  }
  return 'Gagal mengambil koordinat GPS. Pastikan layanan lokasi aktif lalu coba lagi.'
}

function shouldResetUploadedPhotoCache(error: unknown): boolean {
  if (!(error instanceof ParticipantApiError)) return false
  if (error.kind === 'validation' && /path foto/i.test(error.message)) return true
  if (error.kind === 'rpc') {
    if (error.code === '23505' && /foto ini sudah digunakan/i.test(error.message)) return true
    if (/foto belum ditemukan/i.test(error.message)) return true
  }
  return false
}

export function ParticipantNewTreePage() {
  const [initialDraftState] = useState<LoadedDraftState>(() => loadParticipantDraft())
  const [draftNoticeDismissed, setDraftNoticeDismissed] = useState(false)

  const [fullName, setFullName] = useState(initialDraftState.draft.fullName)
  const [nim, setNim] = useState(initialDraftState.draft.nim)
  const [studyProgram, setStudyProgram] = useState(initialDraftState.draft.studyProgram)

  const [speciesCommonName, setSpeciesCommonName] = useState(
    initialDraftState.draft.speciesCommonName,
  )
  const [plantedAt, setPlantedAt] = useState(initialDraftState.draft.plantedAt)

  const [latitudeValue, setLatitudeValue] = useState<number | null>(
    initialDraftState.draft.gps?.latitude ?? null,
  )
  const [longitudeValue, setLongitudeValue] = useState<number | null>(
    initialDraftState.draft.gps?.longitude ?? null,
  )
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(
    initialDraftState.draft.gps?.accuracyMeters ?? null,
  )
  const [gpsCapturedAt, setGpsCapturedAt] = useState<string | null>(
    initialDraftState.draft.gps?.gpsCapturedAt ?? null,
  )
  const [geoStatus, setGeoStatus] = useState<GeoStatus>(
    initialDraftState.draft.gps ? 'captured' : 'idle',
  )
  const [geoMessage, setGeoMessage] = useState<string | null>(
    initialDraftState.draft.gps
      ? `Koordinat GPS sebelumnya dipulihkan (akurasi +/- ${formatAccuracy(initialDraftState.draft.gps.accuracyMeters)} m).`
      : initialDraftState.droppedStaleGps
        ? 'Koordinat GPS sebelumnya sudah kedaluwarsa (> 15 menit). Ambil ulang koordinat GPS terbaru.'
        : null,
  )

  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoMeta, setPhotoMeta] = useState<Omit<CompressedPhotoResult, 'file'> | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false)
  const [uploadedPhotoPath, setUploadedPhotoPath] = useState<string | null>(null)

  const isMountedRef = useRef(true)
  const photoPreviewUrlRef = useRef<string | null>(null)
  const compressionRequestIdRef = useRef(0)
  const compressionAbortRef = useRef<AbortController | null>(null)
  const geoRequestIdRef = useRef(0)
  const geoLocatingRef = useRef(false)
  const geoWatchIdRef = useRef<number | null>(null)
  const geoTimeoutRef = useRef<number | null>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const [notes, setNotes] = useState(initialDraftState.draft.notes)

  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>('idle')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedResult, setSubmittedResult] = useState<SubmitTreeResult | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle')

  const [clientRequestId, setClientRequestId] = useState<string | null>(
    initialDraftState.draft.clientRequestId,
  )
  const [submissionSignature, setSubmissionSignature] = useState<string | null>(
    initialDraftState.draft.submissionSignature,
  )

  const submittingRef = useRef(false)
  const requestIdentityRef = useRef<{
    clientRequestId: string | null
    signature: string | null
  }>({
    clientRequestId: initialDraftState.draft.clientRequestId,
    signature: initialDraftState.draft.submissionSignature,
  })

  function revokeActivePreviewUrl() {
    if (photoPreviewUrlRef.current) {
      URL.revokeObjectURL(photoPreviewUrlRef.current)
      photoPreviewUrlRef.current = null
    }
  }

  function stopActiveGeoWatch() {
    if (geoTimeoutRef.current !== null) {
      window.clearTimeout(geoTimeoutRef.current)
      geoTimeoutRef.current = null
    }
    if (
      geoWatchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      'geolocation' in navigator &&
      typeof navigator.geolocation.clearWatch === 'function'
    ) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current)
    }
    geoWatchIdRef.current = null
    geoLocatingRef.current = false
  }

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      compressionRequestIdRef.current += 1
      compressionAbortRef.current?.abort()
      compressionAbortRef.current = null
      geoRequestIdRef.current += 1
      stopActiveGeoWatch()
      revokeActivePreviewUrl()
    }
  }, [])

  // Persist strictly non-file draft values so tab reloads after Android camera capture keep user input.
  useEffect(() => {
    if (submittedResult) return
    const gpsDraft: StoredGpsDraft | null =
      geoStatus === 'captured' &&
      latitudeValue !== null &&
      longitudeValue !== null &&
      accuracyMeters !== null &&
      gpsCapturedAt !== null
        ? {
            latitude: latitudeValue,
            longitude: longitudeValue,
            accuracyMeters,
            gpsCapturedAt,
          }
        : null

    saveParticipantDraft({
      fullName,
      nim,
      studyProgram,
      speciesCommonName,
      plantedAt,
      notes,
      gps: gpsDraft,
      clientRequestId,
      submissionSignature,
    })
  }, [
    fullName,
    nim,
    studyProgram,
    speciesCommonName,
    plantedAt,
    notes,
    geoStatus,
    latitudeValue,
    longitudeValue,
    accuracyMeters,
    gpsCapturedAt,
    clientRequestId,
    submissionSignature,
    submittedResult,
  ])

  function clearFieldError(key: FormFieldKey) {
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function clearCapturedGps() {
    setLatitudeValue(null)
    setLongitudeValue(null)
    setAccuracyMeters(null)
    setGpsCapturedAt(null)
  }

  function clearCurrentPhotoState() {
    if (photoFile || requestIdentityRef.current.clientRequestId) {
      clearUploadedPhotoPath(photoFile, requestIdentityRef.current.clientRequestId)
    }
    revokeActivePreviewUrl()
    setUploadedPhotoPath(null)
    setPhotoFile(null)
    setPhotoMeta(null)
    setPhotoPreviewUrl(null)
  }

  function resetForm() {
    compressionRequestIdRef.current += 1
    compressionAbortRef.current?.abort()
    compressionAbortRef.current = null
    geoRequestIdRef.current += 1
    stopActiveGeoWatch()
    clearCurrentPhotoState()
    requestIdentityRef.current = { clientRequestId: null, signature: null }
    setClientRequestId(null)
    setSubmissionSignature(null)
    clearParticipantDraft()

    setFullName('')
    setNim('')
    setStudyProgram('')
    setSpeciesCommonName('')
    setPlantedAt('')
    clearCapturedGps()
    setGeoStatus('idle')
    setGeoMessage(null)
    setIsCompressingPhoto(false)
    setNotes('')
    setErrors({})
    setSubmitError(null)
    setSubmitPhase('idle')
    setDraftNoticeDismissed(true)
  }

  function handleCaptureLocation() {
    if (isSubmitting || geoLocatingRef.current) return

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      clearCapturedGps()
      setGeoStatus('error')
      setGeoMessage(
        'Fitur GPS memerlukan koneksi aman (HTTPS). Buka halaman melalui alamat https:// lalu coba lagi.',
      )
      return
    }

    if (!('geolocation' in navigator)) {
      clearCapturedGps()
      setGeoStatus('error')
      setGeoMessage('Geolocation tidak didukung browser ini. Gunakan perangkat dengan GPS aktif.')
      return
    }

    const requestId = ++geoRequestIdRef.current
    stopActiveGeoWatch()
    geoLocatingRef.current = true

    clearCapturedGps()
    setGeoStatus('locating')
    setGeoMessage('Meminta koordinat GPS perangkat...')
    clearFieldError('gps')

    let bestCoarseAccuracy: number | null = null
    let sawStaleTimestamp = false
    let settled = false

    const finalizeError = (message: string) => {
      if (settled || !isMountedRef.current || geoRequestIdRef.current !== requestId) return
      settled = true
      stopActiveGeoWatch()
      clearCapturedGps()
      setGeoStatus('error')
      setGeoMessage(message)
    }

    const handlePosition = (position: GeolocationPosition, isWatch: boolean) => {
      if (settled || !isMountedRef.current || geoRequestIdRef.current !== requestId) return

      const rawLat = position.coords.latitude
      const rawLng = position.coords.longitude
      const rawAccuracy = position.coords.accuracy
      const rawTimestamp = position.timestamp

      if (!Number.isFinite(rawLat) || rawLat < -90 || rawLat > 90) {
        if (!isWatch) finalizeError('Nilai latitude GPS tidak valid. Ambil ulang GPS.')
        return
      }

      if (!Number.isFinite(rawLng) || rawLng < -180 || rawLng > 180) {
        if (!isWatch) finalizeError('Nilai longitude GPS tidak valid. Ambil ulang GPS.')
        return
      }

      if (
        !Number.isFinite(rawTimestamp) ||
        rawTimestamp <= 0 ||
        rawTimestamp > Date.now() + MAX_GPS_FUTURE_SKEW_MS
      ) {
        if (!isWatch) {
          finalizeError(
            'Waktu pengambilan GPS tidak valid. Periksa pengaturan tanggal dan jam perangkat lalu ambil ulang GPS.',
          )
        }
        return
      }

      if (Date.now() - rawTimestamp > GPS_FRESH_FIX_MAX_AGE_MS) {
        sawStaleTimestamp = true
        if (!isWatch) {
          finalizeError(
            'Sinyal GPS yang diterima sudah kedaluwarsa. Pindah ke area terbuka dan ambil ulang GPS.',
          )
        }
        return
      }

      if (!Number.isFinite(rawAccuracy) || rawAccuracy < 0) {
        if (!isWatch) finalizeError('Nilai akurasi GPS tidak valid. Ambil ulang GPS.')
        return
      }

      if (rawAccuracy > MAX_GPS_ACCURACY_METERS) {
        if (bestCoarseAccuracy === null || rawAccuracy < bestCoarseAccuracy) {
          bestCoarseAccuracy = rawAccuracy
        }
        if (isWatch) {
          setGeoMessage(
            `Menunggu sinyal GPS lebih akurat (terbaik +/- ${formatAccuracy(bestCoarseAccuracy)} m, batas ${MAX_GPS_ACCURACY_METERS} m)...`,
          )
          return
        }
        finalizeError(
          `Akurasi GPS +/- ${formatAccuracy(rawAccuracy)} m di luar batas 0 sampai ${MAX_GPS_ACCURACY_METERS} m. Pindah ke area terbuka dan ambil ulang GPS.`,
        )
        return
      }

      settled = true
      stopActiveGeoWatch()
      setLatitudeValue(rawLat)
      setLongitudeValue(rawLng)
      setAccuracyMeters(rawAccuracy)
      setGpsCapturedAt(new Date(rawTimestamp).toISOString())
      setGeoStatus('captured')
      setGeoMessage(
        `Koordinat GPS berhasil diambil (akurasi +/- ${formatAccuracy(rawAccuracy)} m, batas ${MAX_GPS_ACCURACY_METERS} m).`,
      )
      clearFieldError('gps')
    }

    const handleGeoError = (error: GeolocationPositionError) => {
      if (settled || !isMountedRef.current || geoRequestIdRef.current !== requestId) return
      if (error.code === error.PERMISSION_DENIED) {
        finalizeError(getGeolocationErrorMessage(error))
        return
      }
      if (error.code === error.TIMEOUT && bestCoarseAccuracy !== null) {
        finalizeError(
          `Waktu tunggu GPS habis. Akurasi terbaik hanya +/- ${formatAccuracy(bestCoarseAccuracy)} m (batas ${MAX_GPS_ACCURACY_METERS} m). Pindah ke area terbuka dan ambil ulang GPS.`,
        )
        return
      }
      if (error.code === error.TIMEOUT && sawStaleTimestamp) {
        finalizeError(
          'Sinyal GPS baru belum tersedia (hanya data lama yang diterima). Pindah ke area terbuka dan ambil ulang GPS.',
        )
        return
      }
      finalizeError(getGeolocationErrorMessage(error))
    }

    const geoOptions: PositionOptions = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: GPS_TIMEOUT_MS,
    }

    if (typeof navigator.geolocation.watchPosition === 'function') {
      geoTimeoutRef.current = window.setTimeout(() => {
        if (settled || !isMountedRef.current || geoRequestIdRef.current !== requestId) return
        if (bestCoarseAccuracy !== null) {
          finalizeError(
            `Waktu pengambilan GPS habis. Akurasi terbaik hanya +/- ${formatAccuracy(bestCoarseAccuracy)} m (batas ${MAX_GPS_ACCURACY_METERS} m). Pindah ke area terbuka dan ambil ulang GPS.`,
          )
        } else if (sawStaleTimestamp) {
          finalizeError(
            'Sinyal GPS baru belum tersedia (hanya data lama yang diterima). Pindah ke area terbuka dan ambil ulang GPS.',
          )
        } else {
          finalizeError(
            'Waktu pengambilan GPS habis. Pindah ke area terbuka dan coba ambil ulang GPS.',
          )
        }
      }, GPS_TIMEOUT_MS)

      geoWatchIdRef.current = navigator.geolocation.watchPosition(
        (position) => handlePosition(position, true),
        handleGeoError,
        geoOptions,
      )
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => handlePosition(position, false),
      handleGeoError,
      geoOptions,
    )
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || isSubmitting) return

    // Always cancel any in-flight compression and clear stale preview/error state before validating the new file.
    const requestId = ++compressionRequestIdRef.current
    compressionAbortRef.current?.abort()
    compressionAbortRef.current = null
    clearCurrentPhotoState()
    setIsCompressingPhoto(false)
    clearFieldError('photo')
    setSubmitError(null)

    if (isHeicLikeFile(file)) {
      setErrors((prev) => ({
        ...prev,
        photo:
          'Format HEIC/HEIF belum didukung langsung. Ubah pengaturan kamera ke JPEG atau pilih file JPEG, PNG, atau WebP.',
      }))
      return
    }

    if (!resolveAcceptedPhotoMime(file)) {
      setErrors((prev) => ({
        ...prev,
        photo: 'Format foto tidak didukung. Gunakan file JPEG, PNG, atau WebP.',
      }))
      return
    }

    if (file.size <= 0) {
      setErrors((prev) => ({
        ...prev,
        photo: 'File foto kosong. Ambil atau pilih foto lain.',
      }))
      return
    }

    if (file.size > MAX_INPUT_PHOTO_BYTES) {
      setErrors((prev) => ({
        ...prev,
        photo: `Ukuran foto melebihi batas ${(MAX_INPUT_PHOTO_BYTES / (1024 * 1024)).toFixed(0)} MB (${formatFileSize(file.size)}).`,
      }))
      return
    }

    const controller = new AbortController()
    compressionAbortRef.current = controller
    setIsCompressingPhoto(true)

    try {
      const compressed = await compressTreePhoto(file, { signal: controller.signal })
      if (!isMountedRef.current || compressionRequestIdRef.current !== requestId) return

      const nextPreviewUrl = URL.createObjectURL(compressed.file)
      photoPreviewUrlRef.current = nextPreviewUrl
      setPhotoFile(compressed.file)
      setPhotoMeta({
        originalSizeBytes: compressed.originalSizeBytes,
        compressedSizeBytes: compressed.compressedSizeBytes,
        originalWidth: compressed.originalWidth,
        originalHeight: compressed.originalHeight,
        width: compressed.width,
        height: compressed.height,
        mimeType: compressed.mimeType,
        wasResized: compressed.wasResized,
      })
      setPhotoPreviewUrl(nextPreviewUrl)
    } catch (error) {
      if (!isMountedRef.current || compressionRequestIdRef.current !== requestId) return
      if (error instanceof PhotoCompressionError && error.code === 'aborted') return

      clearCurrentPhotoState()
      setErrors((prev) => ({
        ...prev,
        photo:
          error instanceof Error
            ? error.message
            : 'Foto gagal diproses. Ambil atau pilih foto lain.',
      }))
    } finally {
      if (compressionAbortRef.current === controller) {
        compressionAbortRef.current = null
      }
      if (isMountedRef.current && compressionRequestIdRef.current === requestId) {
        setIsCompressingPhoto(false)
      }
    }
  }

  function handleClearPhoto() {
    if (isSubmitting) return
    compressionRequestIdRef.current += 1
    compressionAbortRef.current?.abort()
    compressionAbortRef.current = null
    clearCurrentPhotoState()
    setIsCompressingPhoto(false)
    clearFieldError('photo')
    setSubmitError(null)
  }

  function focusFirstErrorField(nextErrors: FieldErrors) {
    const firstKey = FIELD_ERROR_ORDER.find((key) => Boolean(nextErrors[key]))
    if (!firstKey) return
    const targetId = FIELD_FOCUS_IDS[firstKey]
    window.requestAnimationFrame(() => {
      const el = document.getElementById(targetId)
      if (!el) return
      const prefersReduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' })
      el.focus({ preventScroll: true })
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current || isCompressingPhoto) return

    const result = treeSubmissionSchema.safeParse({
      fullName,
      nim,
      studyProgram,
      speciesCommonName,
      plantedAt,
      notes,
    })

    const nextErrors: FieldErrors = {}
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0] as FormFieldKey | undefined
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message
        }
      }
    }

    const gpsTimestampMs = gpsCapturedAt ? Date.parse(gpsCapturedAt) : Number.NaN
    const isGpsStale =
      Number.isFinite(gpsTimestampMs) &&
      gpsTimestampMs > 0 &&
      Date.now() - gpsTimestampMs > MAX_GPS_AGE_MS
    const hasValidGps =
      geoStatus === 'captured' &&
      latitudeValue !== null &&
      longitudeValue !== null &&
      accuracyMeters !== null &&
      gpsCapturedAt !== null &&
      isValidGpsValues(latitudeValue, longitudeValue, accuracyMeters, gpsTimestampMs, MAX_GPS_AGE_MS)

    if (!hasValidGps) {
      nextErrors.gps = isGpsStale
        ? 'Koordinat GPS sudah terlalu lama (lebih dari 15 menit). Ambil ulang koordinat GPS terbaru.'
        : `Ambil koordinat GPS langsung dari perangkat dengan akurasi 0 sampai ${MAX_GPS_ACCURACY_METERS} m dan waktu perangkat yang valid.`
    }

    if (!photoFile) {
      nextErrors.photo = 'Ambil atau pilih foto pohon terlebih dahulu.'
    } else if (!ALLOWED_PHOTO_MIME_TYPES.includes(photoFile.type)) {
      nextErrors.photo = 'Format foto hasil kompresi tidak didukung. Pilih foto JPEG, PNG, atau WebP lain.'
    } else if (photoFile.size <= 0 || photoFile.size > MAX_PHOTO_SIZE_BYTES) {
      nextErrors.photo = 'Ukuran foto harus lebih dari 0 B dan maksimal 10 MB.'
    }

    if (
      Object.keys(nextErrors).length > 0 ||
      !result.success ||
      !photoFile ||
      latitudeValue === null ||
      longitudeValue === null ||
      accuracyMeters === null ||
      gpsCapturedAt === null
    ) {
      setErrors(nextErrors)
      setSubmitError('Periksa kembali bagian yang ditandai merah sebelum mengirim dokumentasi.')
      focusFirstErrorField(nextErrors)
      return
    }

    setErrors({})
    setSubmitError(null)
    submittingRef.current = true
    setIsSubmitting(true)
    setSubmitPhase('uploading')

    const normalizedNotes = result.data.notes ? result.data.notes : null
    let photoSha256: string
    let activeClientRequestId: string
    try {
      photoSha256 = await computePhotoSha256(photoFile)
      if (!isMountedRef.current) return

      const nextSignature = buildSubmissionSignature({
        fullName: result.data.fullName,
        nim: result.data.nim,
        studyProgram: result.data.studyProgram,
        speciesCommonName: result.data.speciesCommonName,
        latitude: latitudeValue,
        longitude: longitudeValue,
        accuracyMeters,
        gpsCapturedAt,
        plantedAt: result.data.plantedAt,
        notes: normalizedNotes,
        photoSha256,
      })

      const prevIdentity = requestIdentityRef.current
      if (prevIdentity.clientRequestId && prevIdentity.signature === nextSignature) {
        activeClientRequestId = prevIdentity.clientRequestId
      } else if (prevIdentity.clientRequestId && prevIdentity.signature === null) {
        activeClientRequestId = prevIdentity.clientRequestId
        requestIdentityRef.current = { clientRequestId: activeClientRequestId, signature: nextSignature }
        setSubmissionSignature(nextSignature)
      } else {
        if (prevIdentity.clientRequestId) {
          clearUploadedPhotoPath(photoFile, prevIdentity.clientRequestId)
        }
        activeClientRequestId = generateClientRequestId()
        requestIdentityRef.current = { clientRequestId: activeClientRequestId, signature: nextSignature }
        setClientRequestId(activeClientRequestId)
        setSubmissionSignature(nextSignature)
      }
    } catch (error) {
      if (!isMountedRef.current) return
      setSubmitError(
        formatSubmitErrorMessage(error, 'Gagal menyiapkan permintaan pengiriman. Coba lagi.'),
      )
      submittingRef.current = false
      setIsSubmitting(false)
      setSubmitPhase('idle')
      return
    }

    let storagePath: string
    try {
      storagePath = await uploadTreePhoto(photoFile, { clientRequestId: activeClientRequestId })
      if (!isMountedRef.current) return
      setUploadedPhotoPath(storagePath)
    } catch (error) {
      if (!isMountedRef.current) return
      setSubmitError(
        formatSubmitErrorMessage(error, 'Gagal mengunggah foto. Pengiriman belum dilakukan.'),
      )
      submittingRef.current = false
      setIsSubmitting(false)
      setSubmitPhase('idle')
      return
    }

    setSubmitPhase('submitting')
    try {
      const created = await submitTree({
        fullName: result.data.fullName,
        nim: result.data.nim,
        studyProgram: result.data.studyProgram,
        speciesCommonName: result.data.speciesCommonName,
        coordinates: {
          latitude: latitudeValue,
          longitude: longitudeValue,
          accuracyMeters,
        },
        gpsCapturedAt,
        plantedAt: result.data.plantedAt,
        photoStoragePath: storagePath,
        notes: normalizedNotes,
        clientRequestId: activeClientRequestId,
        photoSha256,
      })

      if (!isMountedRef.current) return
      setSubmittedResult(created)
      setCopyFeedback('idle')
      resetForm()
    } catch (error) {
      if (!isMountedRef.current) return
      const msg = formatSubmitErrorMessage(error, 'Gagal menyimpan dokumentasi.')
      if (isRequestFingerprintMismatchError(error)) {
        clearUploadedPhotoPath(photoFile, activeClientRequestId)
        setUploadedPhotoPath(null)
        requestIdentityRef.current = { clientRequestId: null, signature: null }
        setClientRequestId(null)
        setSubmissionSignature(null)
        setSubmitError(
          `${msg} ID permintaan sudah diperbarui; periksa ulang data Anda lalu tekan kirim sekali lagi.`,
        )
      } else if (shouldResetUploadedPhotoCache(error)) {
        clearUploadedPhotoPath(photoFile, activeClientRequestId)
        setUploadedPhotoPath(null)
        setSubmitError(`${msg} Silakan coba kirim ulang.`)
      } else {
        setSubmitError(
          `${msg} Foto sudah terunggah dan akan dipakai ulang saat Anda mencoba kirim lagi.`,
        )
      }
    } finally {
      submittingRef.current = false
      if (isMountedRef.current) {
        setIsSubmitting(false)
        setSubmitPhase('idle')
      }
    }
  }

  async function handleCopyTrackingCode() {
    if (!submittedResult) return
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      setCopyFeedback('error')
      return
    }
    try {
      await navigator.clipboard.writeText(submittedResult.trackingCode)
      setCopyFeedback('copied')
    } catch {
      setCopyFeedback('error')
    }
  }

  if (submittedResult) {
    const statusMeta = SUBMISSION_STATUS_META[submittedResult.status]
    return (
      <div className="kv-field mx-auto max-w-2xl space-y-5">
        <FieldCanopyHero mode="success" />

        <div className="kv-leaf-tile space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--kv-border)] pb-4">
            <div className="min-w-0 space-y-1">
              <span className="kv-sticker-tab inline-flex px-2.5 py-0.5 text-[0.6875rem] font-black tracking-wide uppercase">
                Kode Pelacakan
              </span>
              <p className="kv-mono break-all pt-1 text-2xl font-medium tracking-tight text-[var(--kv-ink)]">
                {submittedResult.trackingCode}
              </p>
            </div>
            <span className={`kv-badge ${statusMeta.className}`}>
              {statusMeta.label}
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Status</dt>
              <dd className="mt-1 font-extrabold text-[var(--kv-ink)]">{statusMeta.label}</dd>
            </div>
            <div>
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                Waktu pencatatan
              </dt>
              <dd className="kv-mono mt-1 text-xs font-medium text-[var(--kv-ink)]">
                {formatCaptureTimestamp(submittedResult.createdAt)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => void handleCopyTrackingCode()}
              className="kv-btn-lime w-full sm:w-auto"
            >
              {copyFeedback === 'copied' ? (
                <Check className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
              )}
              <span>{copyFeedback === 'copied' ? 'Kode disalin' : 'Salin Kode'}</span>
            </button>
            <Link
              to={`/participant/records?code=${encodeURIComponent(submittedResult.trackingCode)}`}
              className="kv-btn-primary w-full sm:w-auto"
            >
              Lacak Status Kode
            </Link>
          </div>

          {copyFeedback === 'copied' ? (
            <p
              role="status"
              aria-live="polite"
              className="text-xs font-extrabold text-[var(--kv-forest)]"
            >
              Kode Pelacakan berhasil disalin ke papan klip.
            </p>
          ) : copyFeedback === 'error' ? (
            <p role="alert" className="text-xs font-extrabold text-[var(--kv-error)]">
              Tidak dapat menyalin otomatis. Salin Kode Pelacakan secara manual dari kotak di atas.
            </p>
          ) : null}

          <p className="rounded-xl border border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] px-3.5 py-2.5 text-xs font-bold leading-5 text-[var(--kv-warning)]">
            Penting: simpan atau catat Kode Pelacakan ini sekarang. Pencarian riwayat tidak memakai
            NIM atau login sehingga kode ini diperlukan untuk memeriksa status dokumentasi.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              setSubmittedResult(null)
              setCopyFeedback('idle')
            }}
            className="kv-btn-secondary w-full sm:w-auto"
          >
            Catat pohon berikutnya
          </button>
        </div>
      </div>
    )
  }

  const gpsBadge = GPS_STATUS_META[geoStatus]
  const latitudeDisplay = latitudeValue !== null ? latitudeValue.toFixed(6) : ''
  const longitudeDisplay = longitudeValue !== null ? longitudeValue.toFixed(6) : ''
  const coordinatesSummary =
    geoStatus === 'captured' && latitudeDisplay && longitudeDisplay
      ? `${latitudeDisplay}, ${longitudeDisplay}`
      : 'Belum diambil dari GPS'

  const submitButtonLabel = isCompressingPhoto
    ? 'Mengompresi foto...'
    : submitPhase === 'uploading'
      ? 'Mengunggah foto...'
      : submitPhase === 'submitting'
        ? 'Menyimpan data...'
        : uploadedPhotoPath
          ? 'Kirim ulang dokumentasi'
          : 'Kirim dokumentasi'

  const photoSavingsPercent =
    photoMeta && photoMeta.compressedSizeBytes < photoMeta.originalSizeBytes
      ? Math.round(
          ((photoMeta.originalSizeBytes - photoMeta.compressedSizeBytes) /
            photoMeta.originalSizeBytes) *
            100,
        )
      : null

  const photoSizeSummary = photoMeta
    ? `${formatFileSize(photoMeta.originalSizeBytes)} → ${formatFileSize(photoMeta.compressedSizeBytes)}${photoSavingsPercent !== null && photoSavingsPercent > 0 ? ` (hemat ${photoSavingsPercent}%)` : ' (dioptimalkan)'}`
    : null

  return (
    <div className="kv-field mx-auto max-w-2xl space-y-5">
      <FieldCanopyHero mode="form" />

      {initialDraftState.restored && !draftNoticeDismissed ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start justify-between gap-3 rounded-xl border border-[var(--kv-botanical-stroke)] bg-[var(--kv-lime-tint)] px-4 py-3 text-xs font-bold leading-5 text-[var(--kv-forest)]"
        >
          <span>
            Isian sebelumnya dipulihkan otomatis. Silakan periksa kembali dan ambil ulang foto
            pohon jika belum dipilih.
          </span>
          <button
            type="button"
            aria-label="Tutup pemberitahuan draf"
            onClick={() => setDraftNoticeDismissed(true)}
            className="inline-flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-lg text-[var(--kv-forest)] hover:bg-[var(--kv-border)]/50"
          >
            <X className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
          </button>
        </div>
      ) : null}

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
        <FieldStepCard
          stepNumber="01"
          title="Identitas peserta"
          description="Untuk pencatatan admin saja, tidak ditampilkan di peta publik."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="full-name"
                className="block text-sm font-extrabold text-[var(--kv-ink)]"
              >
                Nama lengkap <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
              </label>
              <input
                id="full-name"
                autoComplete="name"
                maxLength={120}
                required
                aria-required="true"
                disabled={isSubmitting}
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value)
                  clearFieldError('fullName')
                }}
                placeholder="Masukkan nama lengkap"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'full-name-error' : undefined}
                className={`kv-control px-3.5 py-2.5 ${errors.fullName ? 'kv-control-error' : ''}`}
              />
              {errors.fullName ? (
                <p id="full-name-error" role="alert" className="text-xs font-bold text-[var(--kv-error)]">
                  {errors.fullName}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="nim" className="block text-sm font-extrabold text-[var(--kv-ink)]">
                NIM <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
              </label>
              <input
                id="nim"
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
                aria-describedby={errors.nim ? 'nim-error' : undefined}
                className={`kv-control kv-mono px-3.5 py-2.5 ${errors.nim ? 'kv-control-error' : ''}`}
              />
              {errors.nim ? (
                <p id="nim-error" role="alert" className="text-xs font-bold text-[var(--kv-error)]">
                  {errors.nim}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="study-program"
                className="block text-sm font-extrabold text-[var(--kv-ink)]"
              >
                Program studi <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <select
                  id="study-program"
                  required
                  aria-required="true"
                  disabled={isSubmitting}
                  value={studyProgram}
                  onChange={(event) => {
                    setStudyProgram(event.target.value)
                    clearFieldError('studyProgram')
                  }}
                  aria-invalid={Boolean(errors.studyProgram)}
                  aria-describedby={errors.studyProgram ? 'study-program-error' : undefined}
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
                  id="study-program-error"
                  role="alert"
                  className="text-xs font-bold text-[var(--kv-error)]"
                >
                  {errors.studyProgram}
                </p>
              ) : null}
            </div>
          </div>
        </FieldStepCard>

        <FieldStepCard
          stepNumber="02"
          title="Informasi pohon"
          badge={
            <span className="kv-sticker-tab inline-flex px-2.5 py-1 text-[0.6875rem] font-black">
              1 pohon = 1 data
            </span>
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="species-common-name"
                className="block text-sm font-extrabold text-[var(--kv-ink)]"
              >
                Jenis pohon <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <select
                  id="species-common-name"
                  required
                  aria-required="true"
                  disabled={isSubmitting}
                  value={speciesCommonName}
                  onChange={(event) => {
                    setSpeciesCommonName(event.target.value)
                    clearFieldError('speciesCommonName')
                  }}
                  aria-invalid={Boolean(errors.speciesCommonName)}
                  aria-describedby={
                    errors.speciesCommonName ? 'species-common-name-error' : undefined
                  }
                  className={`kv-control appearance-none py-2.5 pl-3.5 pr-10 ${errors.speciesCommonName ? 'kv-control-error' : ''}`}
                >
                  <option value="">Pilih jenis pohon</option>
                  {TREE_SPECIES_OPTIONS.map((species) => (
                    <option key={species} value={species}>
                      {species}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--kv-forest)]"
                  strokeWidth={2.5}
                />
              </div>
              {errors.speciesCommonName ? (
                <p
                  id="species-common-name-error"
                  role="alert"
                  className="text-xs font-bold text-[var(--kv-error)]"
                >
                  {errors.speciesCommonName}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="planted-at"
                className="block text-sm font-extrabold text-[var(--kv-ink)]"
              >
                Tanggal penanaman <span className="text-[var(--kv-error)]" aria-hidden="true">*</span>
              </label>
              <input
                id="planted-at"
                type="date"
                min={PLANTED_AT_MIN_DATE}
                max={PLANTED_AT_MAX_DATE}
                required
                aria-required="true"
                disabled={isSubmitting}
                value={plantedAt}
                onChange={(event) => {
                  setPlantedAt(event.target.value)
                  clearFieldError('plantedAt')
                }}
                aria-invalid={Boolean(errors.plantedAt)}
                aria-describedby={errors.plantedAt ? 'planted-at-error' : undefined}
                className={`kv-control px-3.5 py-2.5 tabular-nums ${errors.plantedAt ? 'kv-control-error' : ''}`}
              />
              {errors.plantedAt ? (
                <p id="planted-at-error" role="alert" className="text-xs font-bold text-[var(--kv-error)]">
                  {errors.plantedAt}
                </p>
              ) : null}
            </div>
          </div>
        </FieldStepCard>

        <FieldStepCard
          stepNumber="03"
          title="Lokasi GPS"
          description={`Wajib dari GPS perangkat, akurasi maksimal ${MAX_GPS_ACCURACY_METERS} m.`}
          badge={
            <span className={`kv-badge ${gpsBadge.className}`}>
              <span aria-hidden="true" className="font-mono">
                [{gpsBadge.marker}]
              </span>
              {gpsBadge.label}
            </span>
          }
        >
          <div className="space-y-4">
            <p className="rounded-xl border border-[var(--kv-botanical-stroke)] bg-[var(--kv-lime-tint)] px-3.5 py-2.5 text-xs font-extrabold leading-5 text-[var(--kv-forest)]">
              WAJIB klik Ambil Koordinat GPS sebelum mengirim formulir.
            </p>

            <button
              id="gps-capture-btn"
              type="button"
              disabled={isSubmitting || geoStatus === 'locating'}
              aria-describedby={errors.gps ? 'gps-error' : undefined}
              onClick={handleCaptureLocation}
              className="kv-btn-lime min-h-[52px] w-full"
            >
              {geoStatus === 'locating' ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" strokeWidth={2.5} />
              ) : (
                <Crosshair className="h-5 w-5" aria-hidden="true" strokeWidth={2.5} />
              )}
              <span>
                {geoStatus === 'locating'
                  ? 'Mengambil GPS...'
                  : geoStatus === 'captured'
                    ? 'Ambil Ulang GPS'
                    : 'Ambil Koordinat GPS'}
              </span>
            </button>

            {geoMessage ? (
              <p
                role={geoStatus === 'error' ? 'alert' : 'status'}
                aria-live="polite"
                className={
                  geoStatus === 'error'
                    ? 'rounded-xl border border-[var(--kv-error-border)] bg-[var(--kv-error-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--kv-error)]'
                    : geoStatus === 'captured'
                      ? 'rounded-xl border border-[var(--kv-botanical-stroke)] bg-[var(--kv-lime-tint)] px-3.5 py-2.5 text-xs font-bold text-[var(--kv-forest)]'
                      : 'rounded-xl border border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--kv-warning)]'
                }
              >
                {geoMessage}
              </p>
            ) : null}

            {geoStatus === 'captured' && latitudeValue !== null && longitudeValue !== null ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="latitude"
                      className="block text-xs font-extrabold text-[var(--kv-ink-secondary)]"
                    >
                      Latitude (otomatis)
                    </label>
                    <input
                      id="latitude"
                      readOnly
                      aria-readonly="true"
                      value={latitudeDisplay}
                      className="kv-control kv-mono px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="longitude"
                      className="block text-xs font-extrabold text-[var(--kv-ink-secondary)]"
                    >
                      Longitude (otomatis)
                    </label>
                    <input
                      id="longitude"
                      readOnly
                      aria-readonly="true"
                      value={longitudeDisplay}
                      className="kv-control kv-mono px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-3 border-t border-[var(--kv-border)] pt-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="font-extrabold text-[var(--kv-ink-muted)]">Akurasi GPS</dt>
                    <dd className="kv-mono mt-0.5 font-medium text-[var(--kv-ink)]">
                      {accuracyMeters !== null
                        ? `+/- ${formatAccuracy(accuracyMeters)} m`
                        : 'Belum tersedia'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-extrabold text-[var(--kv-ink-muted)]">
                      Waktu pengambilan GPS
                    </dt>
                    <dd className="kv-mono mt-0.5 font-medium text-[var(--kv-ink)]">
                      {gpsCapturedAt ? formatCaptureTimestamp(gpsCapturedAt) : 'Belum tersedia'}
                    </dd>
                  </div>
                </dl>
              </>
            ) : null}

            {errors.gps ? (
              <p id="gps-error" role="alert" className="text-xs font-bold leading-5 text-[var(--kv-error)]">
                {errors.gps}
              </p>
            ) : null}
          </div>
        </FieldStepCard>

        <FieldStepCard
          stepNumber="04"
          title="Foto pohon"
          description="Format JPEG, PNG, atau WebP (maks. 10 MB, maks. 25 MP). HEIC/HEIF belum didukung langsung. Otomatis dikompresi (maks. 1600 px) sebelum diunggah."
        >
          {isCompressingPhoto ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[var(--kv-botanical-stroke)] bg-[var(--kv-canvas)] px-4 py-8 text-center"
            >
              <Loader2
                className="h-6 w-6 animate-spin text-[var(--kv-forest)]"
                aria-hidden="true"
                strokeWidth={2.5}
              />
              <p className="text-sm font-extrabold text-[var(--kv-ink)]">
                Mengompresi foto...
              </p>
              <p className="text-xs font-semibold text-[var(--kv-ink-muted)]">
                Menyesuaikan ukuran agar lebih cepat diunggah di lapangan.
              </p>
            </div>
          ) : photoPreviewUrl && photoFile ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border-2 border-[var(--kv-forest)] bg-[var(--kv-canvas)]">
                <img
                  src={photoPreviewUrl}
                  alt="Pratinjau foto pohon yang dipilih"
                  width={640}
                  height={360}
                  className="aspect-video w-full object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="kv-mono min-w-0 truncate text-xs font-medium text-[var(--kv-ink)]">
                      {photoFile.name}
                    </span>
                    {uploadedPhotoPath ? (
                      <span className="kv-badge kv-badge-forest">Terunggah</span>
                    ) : null}
                  </div>
                  {photoMeta && photoSizeSummary ? (
                    <p className="kv-mono flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] font-medium text-[var(--kv-ink-muted)] tabular-nums">
                      <span className="whitespace-nowrap">{photoSizeSummary}</span>
                      <span className="whitespace-nowrap">
                        {photoMeta.width}&times;{photoMeta.height} px &middot;{' '}
                        {photoMeta.mimeType === 'image/webp' ? 'WebP' : 'JPEG'}
                      </span>
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleClearPhoto}
                  className="kv-btn-ghost text-[var(--kv-error)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
                  <span>Hapus foto</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--kv-botanical-stroke)] bg-[var(--kv-canvas)] px-4 py-6 text-center sm:px-6">
              <button
                id="photo-camera-btn"
                type="button"
                disabled={isSubmitting}
                aria-describedby={errors.photo ? 'photo-error' : undefined}
                onClick={() => cameraInputRef.current?.click()}
                className="kv-btn-primary min-h-[54px] w-full max-w-[280px] sm:w-auto sm:min-w-[230px]"
              >
                <Camera className="h-5 w-5" aria-hidden="true" strokeWidth={2.25} />
                <span>Ambil Foto</span>
              </button>

              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => galleryInputRef.current?.click()}
                  className="kv-btn-ghost text-xs font-extrabold underline underline-offset-4"
                >
                  <ImageIcon className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
                  <span>Pilih dari Galeri</span>
                </button>
                <span className="text-xs font-semibold text-[var(--kv-ink-muted)]">
                  Gunakan foto langsung dari kamera belakang
                </span>
              </div>
            </div>
          )}

          {/* Keep file inputs mounted across compressing/preview states so late OS change events are never dropped. */}
          <input
            ref={cameraInputRef}
            id="field-photo-camera"
            type="file"
            accept="image/*"
            capture="environment"
            disabled={isSubmitting}
            onChange={handlePhotoChange}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          <input
            ref={galleryInputRef}
            id="field-photo-gallery"
            type="file"
            accept="image/*"
            disabled={isSubmitting}
            onChange={handlePhotoChange}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />

          {errors.photo ? (
            <p id="photo-error" role="alert" className="text-xs font-bold leading-5 text-[var(--kv-error)]">
              {errors.photo}
            </p>
          ) : null}
        </FieldStepCard>

        <FieldStepCard
          stepNumber="05"
          title="Catatan lapangan"
          badge={<span className="kv-badge kv-badge-neutral">Opsional</span>}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="notes"
                className="block text-sm font-extrabold text-[var(--kv-ink)]"
              >
                Kondisi atau patokan lokasi
              </label>
              <span
                id="notes-counter"
                className="kv-mono text-[0.75rem] font-medium tabular-nums text-[var(--kv-ink-muted)]"
              >
                {notes.length}/1000
              </span>
            </div>
            <textarea
              id="notes"
              rows={3}
              maxLength={1000}
              disabled={isSubmitting}
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value)
                clearFieldError('notes')
              }}
              placeholder="Kondisi tanah, kemiringan, pengairan, atau patokan lokasi terdekat..."
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={errors.notes ? 'notes-counter notes-error' : 'notes-counter'}
              className={`kv-control resize-y px-3.5 py-2.5 ${errors.notes ? 'kv-control-error' : ''}`}
            />
            {errors.notes ? (
              <p id="notes-error" role="alert" className="text-xs font-bold text-[var(--kv-error)]">
                {errors.notes}
              </p>
            ) : null}
          </div>
        </FieldStepCard>

        <section className="kv-leaf-tile space-y-4 p-5" aria-labelledby="summary-heading">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kv-border)] pb-3">
            <h2
              id="summary-heading"
              className="kv-display text-[1.0625rem] font-semibold text-[var(--kv-ink)]"
            >
              Ringkasan sebelum pengiriman
            </h2>
            <span className="kv-sticker-tab inline-flex px-2.5 py-0.5 text-[0.6875rem] font-black">
              Cek dulu
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Nama lengkap</dt>
              <dd className="mt-0.5 break-words font-bold text-[var(--kv-ink)]">
                {fullName.trim() || 'Belum diisi'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">NIM</dt>
              <dd className="kv-mono mt-0.5 break-words text-xs font-medium text-[var(--kv-ink)]">
                {nim.trim() || 'Belum diisi'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Program studi</dt>
              <dd className="mt-0.5 break-words font-bold text-[var(--kv-ink)]">
                {studyProgram || 'Belum dipilih'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                Jenis pohon (1 record)
              </dt>
              <dd className="mt-0.5 font-bold text-[var(--kv-ink)]">
                {speciesCommonName || 'Belum dipilih'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                Tanggal penanaman
              </dt>
              <dd className="mt-0.5 font-bold tabular-nums text-[var(--kv-ink)]">
                {plantedAt || 'Belum diisi'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                Koordinat & akurasi GPS
              </dt>
              <dd className="kv-mono mt-0.5 break-words text-xs font-medium text-[var(--kv-ink)]">
                {coordinatesSummary}
                {accuracyMeters !== null ? ` (+/- ${formatAccuracy(accuracyMeters)} m)` : ''}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                Waktu capture GPS
              </dt>
              <dd className="kv-mono mt-0.5 break-words text-xs font-medium text-[var(--kv-ink)]">
                {gpsCapturedAt ? formatCaptureTimestamp(gpsCapturedAt) : 'Belum tersedia'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Foto</dt>
              <dd className="kv-mono mt-0.5 break-words text-xs font-medium text-[var(--kv-ink)]">
                {isCompressingPhoto
                  ? 'Sedang mengompresi...'
                  : photoFile
                    ? `${photoFile.name}${photoSizeSummary ? ` (${photoSizeSummary})` : ''}`
                    : 'Belum dipilih'}
              </dd>
            </div>
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Catatan</dt>
              <dd className="mt-0.5 break-words font-semibold text-[var(--kv-ink-secondary)]">
                {notes.trim() || 'Tidak ada catatan'}
              </dd>
            </div>
          </dl>
        </section>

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
            disabled={isSubmitting || isCompressingPhoto}
            className="kv-btn-primary min-h-[54px] w-full text-base"
          >
            {isSubmitting || isCompressingPhoto ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" strokeWidth={2.5} />
            ) : null}
            <span>{submitButtonLabel}</span>
          </button>
          <p className="text-center text-xs font-semibold leading-5 text-[var(--kv-ink-muted)]">
            Setelah berhasil disimpan, status dokumentasi otomatis Terverifikasi dan Anda langsung
            memperoleh Kode Pelacakan unik dari server.
          </p>
        </div>
      </form>
    </div>
  )
}
