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
  STUDY_PROGRAM_OPTIONS,
  TREE_SPECIES_OPTIONS,
} from '../constants/formOptions'
import {
  compressTreePhoto,
  resolveAcceptedPhotoMime,
  type CompressedPhotoResult,
} from '../utils/compressTreePhoto'
import '../styles/canopyField.css'

const MAX_GPS_FUTURE_SKEW_MS = 10 * 60 * 1000
const GPS_TIMEOUT_MS = 15000
const PLANTED_AT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

function getMaxPlantedDateStr(): string {
  const maxAllowed = new Date()
  maxAllowed.setHours(0, 0, 0, 0)
  maxAllowed.setDate(maxAllowed.getDate() + 1)
  const year = maxAllowed.getFullYear()
  const month = String(maxAllowed.getMonth() + 1).padStart(2, '0')
  const day = String(maxAllowed.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isValidPlantedDate(dateStr: string): boolean {
  const match = PLANTED_AT_PATTERN.exec(dateStr)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(year, month - 1, day)
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return false
  }

  const maxAllowed = new Date()
  maxAllowed.setHours(0, 0, 0, 0)
  maxAllowed.setDate(maxAllowed.getDate() + 1)
  return parsed.getTime() <= maxAllowed.getTime()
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
      message: 'Tanggal penanaman tidak valid atau melewati batas hari esok.',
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
  const [fullName, setFullName] = useState('')
  const [nim, setNim] = useState('')
  const [studyProgram, setStudyProgram] = useState('')

  const [speciesCommonName, setSpeciesCommonName] = useState('')
  const [plantedAt, setPlantedAt] = useState('')

  const [latitudeValue, setLatitudeValue] = useState<number | null>(null)
  const [longitudeValue, setLongitudeValue] = useState<number | null>(null)
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null)
  const [gpsCapturedAt, setGpsCapturedAt] = useState<string | null>(null)
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle')
  const [geoMessage, setGeoMessage] = useState<string | null>(null)

  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoMeta, setPhotoMeta] = useState<Omit<CompressedPhotoResult, 'file'> | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false)
  const [uploadedPhotoPath, setUploadedPhotoPath] = useState<string | null>(null)
  const compressionRequestIdRef = useRef(0)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const [notes, setNotes] = useState('')

  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>('idle')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedResult, setSubmittedResult] = useState<SubmitTreeResult | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle')

  const submittingRef = useRef(false)
  const maxPlantedAt = getMaxPlantedDateStr()

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl)
      }
    }
  }, [photoPreviewUrl])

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

  function resetForm() {
    compressionRequestIdRef.current += 1
    if (photoFile) {
      clearUploadedPhotoPath(photoFile)
    }
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl)
    }

    setFullName('')
    setNim('')
    setStudyProgram('')
    setSpeciesCommonName('')
    setPlantedAt('')
    clearCapturedGps()
    setGeoStatus('idle')
    setGeoMessage(null)
    setPhotoFile(null)
    setPhotoMeta(null)
    setPhotoPreviewUrl(null)
    setIsCompressingPhoto(false)
    setUploadedPhotoPath(null)
    setNotes('')
    setErrors({})
    setSubmitError(null)
    setSubmitPhase('idle')
  }

  function handleCaptureLocation() {
    if (isSubmitting) return

    if (!('geolocation' in navigator)) {
      clearCapturedGps()
      setGeoStatus('error')
      setGeoMessage('Geolocation tidak didukung browser ini. Gunakan perangkat dengan GPS aktif.')
      return
    }

    clearCapturedGps()
    setGeoStatus('locating')
    setGeoMessage('Meminta koordinat GPS perangkat...')
    clearFieldError('gps')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const rawLat = position.coords.latitude
        const rawLng = position.coords.longitude
        const rawAccuracy = position.coords.accuracy
        const rawTimestamp = position.timestamp

        if (!Number.isFinite(rawLat) || rawLat < -90 || rawLat > 90) {
          clearCapturedGps()
          setGeoStatus('error')
          setGeoMessage('Nilai latitude GPS tidak valid. Ambil ulang GPS.')
          return
        }

        if (!Number.isFinite(rawLng) || rawLng < -180 || rawLng > 180) {
          clearCapturedGps()
          setGeoStatus('error')
          setGeoMessage('Nilai longitude GPS tidak valid. Ambil ulang GPS.')
          return
        }

        if (
          !Number.isFinite(rawAccuracy) ||
          rawAccuracy < 0 ||
          rawAccuracy > MAX_GPS_ACCURACY_METERS
        ) {
          clearCapturedGps()
          setGeoStatus('error')
          setGeoMessage(
            `Akurasi GPS +/- ${Number.isFinite(rawAccuracy) ? formatAccuracy(rawAccuracy) : '?'} m di luar batas 0 sampai ${MAX_GPS_ACCURACY_METERS} m. Pindah ke area terbuka dan ambil ulang GPS.`,
          )
          return
        }

        if (
          !Number.isFinite(rawTimestamp) ||
          rawTimestamp <= 0 ||
          rawTimestamp > Date.now() + MAX_GPS_FUTURE_SKEW_MS
        ) {
          clearCapturedGps()
          setGeoStatus('error')
          setGeoMessage(
            'Waktu pengambilan GPS tidak valid. Periksa pengaturan tanggal dan jam perangkat lalu ambil ulang GPS.',
          )
          return
        }

        setLatitudeValue(rawLat)
        setLongitudeValue(rawLng)
        setAccuracyMeters(rawAccuracy)
        setGpsCapturedAt(new Date(rawTimestamp).toISOString())
        setGeoStatus('captured')
        setGeoMessage(
          `Koordinat GPS berhasil diambil (akurasi +/- ${formatAccuracy(rawAccuracy)} m, batas ${MAX_GPS_ACCURACY_METERS} m).`,
        )
        clearFieldError('gps')
      },
      (error) => {
        clearCapturedGps()
        setGeoStatus('error')
        setGeoMessage(getGeolocationErrorMessage(error))
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: GPS_TIMEOUT_MS },
    )
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || isSubmitting) return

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

    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      setErrors((prev) => ({
        ...prev,
        photo: `Ukuran foto melebihi batas 10 MB (${formatFileSize(file.size)}).`,
      }))
      return
    }

    const requestId = ++compressionRequestIdRef.current
    if (photoFile) {
      clearUploadedPhotoPath(photoFile)
    }
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl)
    }

    setUploadedPhotoPath(null)
    setPhotoFile(null)
    setPhotoMeta(null)
    setPhotoPreviewUrl(null)
    setIsCompressingPhoto(true)
    clearFieldError('photo')
    setSubmitError(null)

    try {
      const compressed = await compressTreePhoto(file)
      if (compressionRequestIdRef.current !== requestId) return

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
      setPhotoPreviewUrl(URL.createObjectURL(compressed.file))
    } catch (error) {
      if (compressionRequestIdRef.current !== requestId) return

      setPhotoFile(null)
      setPhotoMeta(null)
      setPhotoPreviewUrl(null)
      setErrors((prev) => ({
        ...prev,
        photo:
          error instanceof Error
            ? error.message
            : 'Foto gagal diproses. Ambil atau pilih foto lain.',
      }))
    } finally {
      if (compressionRequestIdRef.current === requestId) {
        setIsCompressingPhoto(false)
      }
    }
  }

  function handleClearPhoto() {
    if (isSubmitting) return
    compressionRequestIdRef.current += 1
    if (photoFile) {
      clearUploadedPhotoPath(photoFile)
    }
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl)
    }
    setUploadedPhotoPath(null)
    setPhotoFile(null)
    setPhotoMeta(null)
    setPhotoPreviewUrl(null)
    setIsCompressingPhoto(false)
    clearFieldError('photo')
    setSubmitError(null)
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
    const hasValidGps =
      geoStatus === 'captured' &&
      latitudeValue !== null &&
      Number.isFinite(latitudeValue) &&
      latitudeValue >= -90 &&
      latitudeValue <= 90 &&
      longitudeValue !== null &&
      Number.isFinite(longitudeValue) &&
      longitudeValue >= -180 &&
      longitudeValue <= 180 &&
      accuracyMeters !== null &&
      Number.isFinite(accuracyMeters) &&
      accuracyMeters >= 0 &&
      accuracyMeters <= MAX_GPS_ACCURACY_METERS &&
      gpsCapturedAt !== null &&
      Number.isFinite(gpsTimestampMs) &&
      gpsTimestampMs > 0 &&
      gpsTimestampMs <= Date.now() + MAX_GPS_FUTURE_SKEW_MS

    if (!hasValidGps) {
      nextErrors.gps = `Ambil koordinat GPS langsung dari perangkat dengan akurasi 0 sampai ${MAX_GPS_ACCURACY_METERS} m dan waktu perangkat yang valid.`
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
      return
    }

    setErrors({})
    setSubmitError(null)
    submittingRef.current = true
    setIsSubmitting(true)
    setSubmitPhase('uploading')

    let storagePath: string
    try {
      storagePath = await uploadTreePhoto(photoFile)
      setUploadedPhotoPath(storagePath)
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Gagal mengunggah foto. Pengiriman belum dilakukan.',
      )
      submittingRef.current = false
      setIsSubmitting(false)
      setSubmitPhase('idle')
      return
    }

    setSubmitPhase('submitting')
    try {
      const normalizedNotes = result.data.notes ? result.data.notes : null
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
      })

      setSubmittedResult(created)
      setCopyFeedback('idle')
      resetForm()
    } catch (error) {
      if (shouldResetUploadedPhotoCache(error)) {
        clearUploadedPhotoPath(photoFile)
        setUploadedPhotoPath(null)
        setSubmitError(
          error instanceof Error
            ? `${error.message} Silakan coba kirim ulang.`
            : 'Path foto tidak dapat dipakai lagi. Silakan coba kirim ulang.',
        )
      } else {
        setSubmitError(
          error instanceof Error
            ? `${error.message} Foto sudah terunggah dan akan dipakai ulang saat Anda mencoba kirim lagi.`
            : 'Gagal menyimpan dokumentasi. Foto sudah terunggah dan akan dipakai ulang saat Anda mencoba kirim lagi.',
        )
      }
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
      setSubmitPhase('idle')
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
                Nama lengkap
              </label>
              <input
                id="full-name"
                autoComplete="name"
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
                NIM
              </label>
              <input
                id="nim"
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
                Program studi
              </label>
              <div className="relative">
                <select
                  id="study-program"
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
                Jenis pohon
              </label>
              <div className="relative">
                <select
                  id="species-common-name"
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
                Tanggal penanaman
              </label>
              <input
                id="planted-at"
                type="date"
                max={maxPlantedAt}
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
              type="button"
              disabled={isSubmitting || geoStatus === 'locating'}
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
              <p role="alert" className="text-xs font-bold leading-5 text-[var(--kv-error)]">
                {errors.gps}
              </p>
            ) : null}
          </div>
        </FieldStepCard>

        <FieldStepCard
          stepNumber="04"
          title="Foto pohon"
          description="JPEG, PNG, atau WebP, maks. 10 MB. Otomatis dikompresi (maks. 1600 px) sebelum diunggah."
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
                type="button"
                disabled={isSubmitting}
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
            </div>
          )}

          {errors.photo ? (
            <p role="alert" className="text-xs font-bold leading-5 text-[var(--kv-error)]">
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
            <label
              htmlFor="notes"
              className="block text-sm font-extrabold text-[var(--kv-ink)]"
            >
              Kondisi atau patokan lokasi
            </label>
            <textarea
              id="notes"
              rows={3}
              disabled={isSubmitting}
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value)
                clearFieldError('notes')
              }}
              placeholder="Kondisi tanah, kemiringan, pengairan, atau patokan lokasi terdekat..."
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={errors.notes ? 'notes-error' : undefined}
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
