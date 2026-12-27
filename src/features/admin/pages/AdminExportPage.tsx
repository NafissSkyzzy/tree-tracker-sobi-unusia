import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DatePicker,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageHeader,
  Select,
} from '@/components/ui'
import {
  fetchAllTreesForExport,
  type ExportTreesFilter,
} from '@/features/admin/api/exportAdminApi'
import {
  getAdminDisplayNames,
  type AdminDisplayNameMap,
} from '@/features/admin/api/treesAdminApi'
import { AdminKpiGrid, type AdminKpiItem } from '@/features/admin/components/AdminKpiGrid'
import { GoogleDriveBackupSection } from '@/features/admin/components/GoogleDriveBackupSection'
import {
  ADMIN_LOAD_STATUS_META,
  TREE_STATUS_META,
  type AdminLoadStatus,
} from '@/features/admin/constants/statusMeta'
import {
  ERROR_MANIFEST_FILENAME,
  exportPhotosInZipBatches,
  PHOTO_ZIP_BATCH_SIZE,
  planPhotoZipBatches,
  type PhotoZipExportProgress,
  type PhotoZipExportSummary,
} from '@/features/admin/utils/exportPhotoZip'
import {
  downloadExportFile,
  generateTreesCsv,
  generateTreesExcel,
} from '@/features/admin/utils/exportSpreadsheet'
import { groupRecordsByParticipant } from '@/features/admin/utils/participants'
import { STUDY_PROGRAM_OPTIONS } from '@/features/participant/constants/formOptions'
import type { TreeRecord, TreeStatus } from '@/types'

type ExportStatusFilter = 'all' | TreeStatus
type ExportFormat = 'xlsx' | 'csv'

interface FilterState {
  status: ExportStatusFilter
  studyProgram: string
  plantedFrom: string
  plantedTo: string
}

interface ExportFeedback {
  tone: 'success' | 'error'
  message: string
}

const DEFAULT_FILTER: FilterState = {
  status: 'all',
  studyProgram: 'all',
  plantedFrom: '',
  plantedTo: '',
}

const STATUS_FILTER_OPTIONS: readonly { value: ExportStatusFilter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'verified', label: TREE_STATUS_META.verified.label },
  { value: 'rejected', label: TREE_STATUS_META.rejected.label },
  { value: 'pending', label: TREE_STATUS_META.pending.label },
]

const VALID_PHOTO_PATH_PATTERN =
  /^submissions\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$/

const WIB_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function buildFilterKey(filter: FilterState): string {
  return JSON.stringify([
    filter.status,
    filter.studyProgram,
    filter.plantedFrom.trim(),
    filter.plantedTo.trim(),
  ])
}

function toApiFilter(filter: FilterState): ExportTreesFilter {
  const result: ExportTreesFilter = {
    status: filter.status,
    studyProgram: filter.studyProgram,
  }
  const from = filter.plantedFrom.trim()
  const to = filter.plantedTo.trim()
  if (from.length > 0) result.plantedFrom = from
  if (to.length > 0) result.plantedTo = to
  return result
}

function getDateRangeError(filter: FilterState): string | null {
  const from = filter.plantedFrom.trim()
  const to = filter.plantedTo.trim()
  if (from && to && from > to) {
    return 'Tanggal awal tidak boleh melewati tanggal akhir.'
  }
  return null
}

function buildExportFilename(format: ExportFormat, now: Date = new Date()): string {
  const parts = WIB_DATE_FORMATTER.formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value ?? '0000'
  const month = parts.find((part) => part.type === 'month')?.value ?? '00'
  const day = parts.find((part) => part.type === 'day')?.value ?? '00'
  return `tree-tracker-${year}-${month}-${day}.${format}`
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

const BATCH_DOWNLOAD_DELAY_MS = 250

function waitBriefly(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function getPhotoPhaseLabel(progress: PhotoZipExportProgress): string {
  switch (progress.phase) {
    case 'planning':
      return 'Menyiapkan daftar foto...'
    case 'downloading':
      return progress.activeFilename
        ? `Mengunduh foto untuk ${progress.activeFilename}...`
        : 'Mengunduh foto dokumentasi...'
    case 'zipping':
      return progress.activeFilename
        ? `Membuat arsip ${progress.activeFilename}...`
        : 'Membuat arsip ZIP...'
    case 'saving':
      return progress.activeFilename
        ? `Memulai unduhan ${progress.activeFilename}...`
        : 'Memulai unduhan ZIP...'
    case 'cancelling':
      return 'Membatalkan proses ekspor foto...'
    case 'cancelled':
      return 'Ekspor foto dibatalkan.'
    case 'completed':
      return 'Ekspor foto selesai.'
  }
}

export function AdminExportPage() {
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER)
  const [loadStatus, setLoadStatus] = useState<AdminLoadStatus>('loading')
  const [records, setRecords] = useState<TreeRecord[]>([])
  const [reviewerNames, setReviewerNames] = useState<AdminDisplayNameMap>({})
  const [fetchedFilterKey, setFetchedFilterKey] = useState<string | null>(null)
  const [pagesFetched, setPagesFetched] = useState(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null)
  const [feedback, setFeedback] = useState<ExportFeedback | null>(null)

  const [isExportingPhotos, setIsExportingPhotos] = useState(false)
  const [isDriveBusy, setIsDriveBusy] = useState(false)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [photoProgress, setPhotoProgress] = useState<PhotoZipExportProgress | null>(null)
  const [photoSummary, setPhotoSummary] = useState<PhotoZipExportSummary | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)

  const requestIdRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)
  const exportingRef = useRef(false)
  const photoAbortControllerRef = useRef<AbortController | null>(null)

  const activeFilterKey = useMemo(() => buildFilterKey(filter), [filter])
  const dateRangeError = useMemo(() => getDateRangeError(filter), [filter])

  const hasActiveFilter =
    filter.status !== 'all' ||
    filter.studyProgram !== 'all' ||
    filter.plantedFrom.trim().length > 0 ||
    filter.plantedTo.trim().length > 0

  const fetchPreview = useCallback(async (nextFilter: FilterState) => {
    abortControllerRef.current?.abort()

    const requestId = ++requestIdRef.current
    const controller = new AbortController()
    abortControllerRef.current = controller
    const key = buildFilterKey(nextFilter)

    try {
      const [treesResult, namesResult] = await Promise.allSettled([
        fetchAllTreesForExport(toApiFilter(nextFilter), {
          signal: controller.signal,
          onProgress: (progress) => {
            if (requestIdRef.current !== requestId) return
            setPagesFetched(progress.pagesFetched)
          },
        }),
        getAdminDisplayNames(),
      ])
      if (requestIdRef.current !== requestId) return
      if (treesResult.status === 'rejected') {
        throw treesResult.reason
      }

      setRecords(treesResult.value)
      if (namesResult.status === 'fulfilled') {
        setReviewerNames(namesResult.value)
      }
      setFetchedFilterKey(key)
      setErrorMessage(null)
      setLoadStatus('synced')
    } catch (error) {
      if (requestIdRef.current !== requestId || isAbortError(error)) return

      setRecords([])
      setFetchedFilterKey(null)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Gagal memuat preview data ekspor.',
      )
      setLoadStatus('error')
    }
  }, [])

  useEffect(() => {
    void fetchPreview(DEFAULT_FILTER)
    return () => {
      abortControllerRef.current?.abort()
      photoAbortControllerRef.current?.abort()
      requestIdRef.current += 1
    }
  }, [fetchPreview])

  const applyFilter = useCallback(
    (nextFilter: FilterState) => {
      if (exportingRef.current || isDriveBusy) return
      setFilter(nextFilter)
      setFeedback(null)
      setPhotoProgress(null)
      setPhotoSummary(null)
      setPhotoError(null)

      if (getDateRangeError(nextFilter)) {
        abortControllerRef.current?.abort()
        requestIdRef.current += 1
        setRecords([])
        setFetchedFilterKey(null)
        setPagesFetched(0)
        setErrorMessage(getDateRangeError(nextFilter))
        setLoadStatus('error')
        return
      }

      setLoadStatus('loading')
      setErrorMessage(null)
      setPagesFetched(0)
      void fetchPreview(nextFilter)
    },
    [fetchPreview, isDriveBusy],
  )

  const handleRefresh = useCallback(() => {
    if (exportingRef.current || isDriveBusy) return
    setFeedback(null)
    setPhotoProgress(null)
    setPhotoSummary(null)
    setPhotoError(null)
    if (dateRangeError) return

    setLoadStatus('loading')
    setErrorMessage(null)
    setPagesFetched(0)
    setRefreshVersion((prev) => prev + 1)
    void fetchPreview(filter)
  }, [dateRangeError, fetchPreview, filter, isDriveBusy])

  const handleResetFilters = useCallback(() => {
    if (exportingRef.current || isDriveBusy) return
    applyFilter(DEFAULT_FILTER)
  }, [applyFilter, isDriveBusy])

  const previewStats = useMemo(() => {
    const { stats } = groupRecordsByParticipant(records)
    let estimatedPhotos = 0
    for (const row of records) {
      if (VALID_PHOTO_PATH_PATTERN.test(row.photoStoragePath.trim())) {
        estimatedPhotos += 1
      }
    }
    return {
      totalTrees: stats.totalTrees,
      uniqueParticipants: stats.totalParticipants,
      verifiedTrees: stats.verifiedTrees,
      rejectedTrees: stats.rejectedTrees,
      pendingTrees: stats.pendingTrees,
      estimatedPhotos,
    }
  }, [records])

  const photoPlan = useMemo(() => planPhotoZipBatches(records, PHOTO_ZIP_BATCH_SIZE), [records])

  const isPreviewFresh =
    loadStatus === 'synced' &&
    fetchedFilterKey === activeFilterKey &&
    dateRangeError === null

  const isLocalExportBusy = exportingFormat !== null || isExportingPhotos
  const isBusy = isLocalExportBusy || isDriveBusy

  const canExport =
    isPreviewFresh && previewStats.totalTrees > 0 && !isBusy

  const canExportPhotos =
    isPreviewFresh && photoPlan.totalPlanned > 0 && !isBusy

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      if (exportingRef.current || !canExport) return

      exportingRef.current = true
      setExportingFormat(format)
      setFeedback(null)

      const filename = buildExportFilename(format)
      try {
        const blob =
          format === 'xlsx'
            ? await generateTreesExcel(records, { reviewerNames })
            : generateTreesCsv(records, { reviewerNames })

        downloadExportFile(blob, filename)
        setFeedback({
          tone: 'success',
          message: `File ${filename} berhasil dibuat (${records.length} catatan).`,
        })
      } catch (error) {
        setFeedback({
          tone: 'error',
          message:
            error instanceof Error
              ? `Gagal membuat file ekspor: ${error.message}`
              : 'Gagal membuat file ekspor. Silakan coba lagi.',
        })
      } finally {
        exportingRef.current = false
        setExportingFormat(null)
      }
    },
    [canExport, records, reviewerNames],
  )

  const handleStartPhotoExport = useCallback(async () => {
    if (exportingRef.current || !canExportPhotos) return

    const controller = new AbortController()
    photoAbortControllerRef.current = controller
    exportingRef.current = true
    setIsExportingPhotos(true)
    setPhotoError(null)
    setPhotoSummary(null)
    setPhotoProgress({
      phase: 'planning',
      totalPlanned: photoPlan.totalPlanned,
      completedPhotos: 0,
      succeededCount: 0,
      failedCount: 0,
      currentBatch: 0,
      totalBatches: photoPlan.totalBatches,
      activeFilename: null,
      percent: 0,
    })

    try {
      const summary = await exportPhotosInZipBatches(records, {
        batchSize: PHOTO_ZIP_BATCH_SIZE,
        signal: controller.signal,
        onProgress: (progress) => {
          setPhotoProgress(progress)
        },
        onBatchReady: async (artifact) => {
          downloadExportFile(artifact.blob, artifact.filename)
          if (artifact.batchNumber < photoPlan.totalBatches) {
            await waitBriefly(BATCH_DOWNLOAD_DELAY_MS, controller.signal)
          }
        },
      })
      setPhotoSummary(summary)
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) {
        setPhotoError(null)
      } else {
        setPhotoError(
          error instanceof Error
            ? `Gagal mengekspor foto: ${error.message}`
            : 'Gagal mengekspor foto dokumentasi. Silakan coba lagi.',
        )
      }
    } finally {
      photoAbortControllerRef.current = null
      exportingRef.current = false
      setIsExportingPhotos(false)
    }
  }, [canExportPhotos, photoPlan.totalBatches, photoPlan.totalPlanned, records])

  const handleCancelPhotoExport = useCallback(() => {
    const controller = photoAbortControllerRef.current
    if (!controller || controller.signal.aborted) return
    controller.abort()
    setPhotoProgress((prev) =>
      prev ? { ...prev, phase: 'cancelling' } : null,
    )
  }, [])

  const syncBadge = ADMIN_LOAD_STATUS_META[loadStatus]

  const kpiItems: readonly AdminKpiItem[] = [
    { label: 'Total Pohon', value: previewStats.totalTrees },
    { label: 'Peserta Unik', value: previewStats.uniqueParticipants },
    { label: 'Terverifikasi', value: previewStats.verifiedTrees, tone: 'forest' },
    { label: 'Ditolak', value: previewStats.rejectedTrees, tone: 'error' },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ekspor Data"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {loadStatus !== 'synced' ? (
              <Badge tone={syncBadge.tone} shape={syncBadge.shape}>
                {syncBadge.label}
              </Badge>
            ) : null}
            <Button
              variant="secondary"
              disabled={isBusy || Boolean(dateRangeError)}
              isLoading={loadStatus === 'loading'}
              onClick={handleRefresh}
            >
              <RefreshCw
                className={`h-4 w-4 ${loadStatus === 'loading' ? 'animate-spin' : ''}`}
                aria-hidden="true"
                strokeWidth={1.75}
              />
              <span>{loadStatus === 'loading' ? 'Memuat...' : 'Muat Ulang'}</span>
            </Button>
          </div>
        }
      />

      <aside
        role="note"
        aria-label="Peringatan privasi data ekspor"
        className="flex items-start gap-3 rounded-[var(--radius-surface)] border border-status-warning-border bg-status-warning-bg px-4 py-3 text-sm text-status-warning"
      >
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0"
          aria-hidden="true"
          strokeWidth={2}
        />
        <p className="leading-5 font-medium">
          File ekspor mengandung data pribadi peserta (nama lengkap, NIM, program studi,
          koordinat GPS, dan catatan lapangan). Simpan file hanya pada perangkat panitia
          yang berwenang.
        </p>
      </aside>

      <Card padding="sm" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">Filter data</h2>
          <Button
            variant="ghost"
            disabled={!hasActiveFilter || isBusy}
            onClick={handleResetFilters}
            className="text-xs font-semibold text-ink-secondary"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={1.75} />
            <span>Reset Filter</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <FormField id="export-status-filter" label="Status">
            <Select
              id="export-status-filter"
              disabled={isBusy}
              value={filter.status}
              onChange={(event) =>
                applyFilter({
                  ...filter,
                  status: event.target.value as ExportStatusFilter,
                })
              }
            >
              {STATUS_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="export-program-filter" label="Program Studi">
            <Select
              id="export-program-filter"
              disabled={isBusy}
              value={filter.studyProgram}
              onChange={(event) =>
                applyFilter({ ...filter, studyProgram: event.target.value })
              }
            >
              <option value="all">Semua</option>
              {STUDY_PROGRAM_OPTIONS.map((program) => (
                <option key={program} value={program}>
                  {program}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="export-planted-from"
            label="Tanggal awal tanam"
            error={dateRangeError ?? undefined}
          >
            <DatePicker
              id="export-planted-from"
              clearable
              disabled={isBusy}
              hasError={Boolean(dateRangeError)}
              max={filter.plantedTo || undefined}
              value={filter.plantedFrom}
              placeholder="Pilih tanggal awal"
              aria-describedby={dateRangeError ? 'export-planted-from-error' : undefined}
              onChange={(nextDate) =>
                applyFilter({ ...filter, plantedFrom: nextDate })
              }
            />
          </FormField>

          <FormField id="export-planted-to" label="Tanggal akhir tanam">
            <DatePicker
              id="export-planted-to"
              clearable
              disabled={isBusy}
              hasError={Boolean(dateRangeError)}
              min={filter.plantedFrom || undefined}
              value={filter.plantedTo}
              placeholder="Pilih tanggal akhir"
              onChange={(nextDate) =>
                applyFilter({ ...filter, plantedTo: nextDate })
              }
            />
          </FormField>
        </div>
      </Card>

      <section aria-labelledby="export-preview-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="export-preview-heading" className="text-sm font-bold text-ink">
            Ringkasan data ekspor
          </h2>
          <p className="text-xs text-ink-muted">
            Pratinjau hanya menampilkan jumlah agregat tanpa identitas peserta.
          </p>
        </div>

        {loadStatus === 'loading' ? (
          <Card padding="none">
            <LoadingState
              label={
                pagesFetched > 0
                  ? `Memuat data ekspor (halaman ${pagesFetched})...`
                  : 'Memuat data ekspor...'
              }
              className="border-0 bg-transparent"
            />
          </Card>
        ) : loadStatus === 'error' ? (
          <ErrorState
            title={dateRangeError ? 'Rentang tanggal tidak valid' : 'Gagal memuat data ekspor'}
            message={
              errorMessage ?? 'Terjadi gangguan saat memuat data untuk ekspor.'
            }
            action={
              dateRangeError ? (
                <Button variant="secondary" onClick={handleResetFilters}>
                  Reset Filter
                </Button>
              ) : (
                <Button variant="secondary" onClick={handleRefresh}>
                  Coba lagi
                </Button>
              )
            }
          />
        ) : previewStats.totalTrees === 0 ? (
          <EmptyState
            title="Tidak ada data yang cocok"
            description="Ubah filter status, program studi, atau rentang tanggal untuk menampilkan data yang dapat diekspor."
            action={
              hasActiveFilter ? (
                <Button variant="secondary" onClick={handleResetFilters}>
                  Reset Filter
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <AdminKpiGrid
              ariaLabel="Ringkasan jumlah data yang akan diekspor"
              items={kpiItems}
              status={loadStatus}
            />

            <div className="flex flex-col gap-2 rounded-[var(--radius-surface)] border border-border bg-surface px-4 py-3 text-xs text-ink-secondary sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                <span>
                  Terverifikasi:{' '}
                  <strong className="font-bold text-forest">
                    {previewStats.verifiedTrees}
                  </strong>
                </span>
                <span>
                  Ditolak:{' '}
                  <strong className="font-bold text-status-error">
                    {previewStats.rejectedTrees}
                  </strong>
                </span>
                <span>
                  Menunggu Pemeriksaan:{' '}
                  <strong className="font-bold text-status-warning">
                    {previewStats.pendingTrees}
                  </strong>
                </span>
              </div>
              <span className="tabular-nums text-ink-muted">
                Estimasi foto tercatat:{' '}
                <strong className="font-bold text-ink">
                  {previewStats.estimatedPhotos}
                </strong>{' '}
                dari {previewStats.totalTrees} catatan
              </span>
            </div>
          </div>
        )}
      </section>

      <Card padding="sm" className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-ink">Unduh file</h2>
          <p className="text-xs leading-5 text-ink-muted">
            File dibuat langsung di browser dari data sesuai filter aktif dan tidak
            disimpan di server.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Button
              variant="primary"
              size="lg"
              disabled={!canExport}
              isLoading={exportingFormat === 'xlsx'}
              onClick={() => void handleExport('xlsx')}
              className="w-full"
            >
              {exportingFormat === 'xlsx' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" strokeWidth={2} />
              ) : (
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              )}
              <span>
                {exportingFormat === 'xlsx' ? 'Menyiapkan Excel...' : 'Export Excel (.xlsx)'}
              </span>
            </Button>
            <p className="text-xs text-ink-muted">
              3 sheet: Data Pohon, Rekap Peserta, Ringkasan.
            </p>
          </div>

          <div className="space-y-1.5">
            <Button
              variant="secondary"
              size="lg"
              disabled={!canExport}
              isLoading={exportingFormat === 'csv'}
              onClick={() => void handleExport('csv')}
              className="w-full"
            >
              {exportingFormat === 'csv' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" strokeWidth={2} />
              ) : (
                <FileText className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              )}
              <span>
                {exportingFormat === 'csv' ? 'Menyiapkan CSV...' : 'Export CSV (.csv)'}
              </span>
            </Button>
            <p className="text-xs text-ink-muted">
              Satu tabel seluruh data pohon (UTF-8, cocok untuk impor data).
            </p>
          </div>
        </div>

        {isPreviewFresh && previewStats.totalTrees === 0 ? (
          <p className="flex items-center gap-2 text-xs text-ink-muted">
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" strokeWidth={1.75} />
            <span>Tidak ada data untuk diekspor pada filter saat ini.</span>
          </p>
        ) : null}

        {feedback ? (
          <div
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            aria-live={feedback.tone === 'error' ? 'assertive' : 'polite'}
            className={
              feedback.tone === 'success'
                ? 'flex items-start gap-2.5 rounded-[var(--radius-control)] border border-forest/25 bg-lime-tint px-3.5 py-2.5 text-sm font-medium text-forest'
                : 'flex items-start gap-2.5 rounded-[var(--radius-control)] border border-status-error-border bg-status-error-bg px-3.5 py-2.5 text-sm font-medium text-status-error'
            }
          >
            {feedback.tone === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
            )}
            <span>{feedback.message}</span>
          </div>
        ) : null}
      </Card>

      <Card padding="sm" className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-ink">Export Foto Dokumentasi</h2>
          <p className="text-xs leading-5 text-ink-muted">
            Foto diambil dari penyimpanan privat menggunakan sesi admin aktif lalu dikemas
            ke arsip ZIP (tanpa kompresi ulang) dalam batch maksimal {PHOTO_ZIP_BATCH_SIZE}{' '}
            foto per file.
          </p>
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-[var(--radius-control)] border border-border bg-canvas px-4 py-3 text-xs sm:grid-cols-3">
          <div>
            <dt className="font-semibold text-ink-muted">Foto valid sesuai filter</dt>
            <dd className="mt-0.5 text-base font-bold tabular-nums text-ink">
              {isPreviewFresh ? previewStats.estimatedPhotos : '-'}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-muted">Foto akan diekspor</dt>
            <dd className="mt-0.5 text-base font-bold tabular-nums text-ink">
              {isPreviewFresh ? photoPlan.totalPlanned : '-'}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink-muted">Perkiraan file ZIP</dt>
            <dd className="mt-0.5 text-base font-bold tabular-nums text-ink">
              {isPreviewFresh ? `${photoPlan.totalBatches} batch` : '-'}
            </dd>
          </div>
        </dl>

        {isPreviewFresh && photoPlan.skippedDuplicates > 0 ? (
          <p className="text-xs text-ink-muted tabular-nums">
            {photoPlan.skippedDuplicates} referensi foto duplikat dilewati agar setiap file
            hanya masuk satu kali.
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            variant="primary"
            size="lg"
            disabled={!canExportPhotos}
            isLoading={isExportingPhotos}
            onClick={() => void handleStartPhotoExport()}
            className="w-full sm:w-auto sm:min-w-[210px]"
          >
            {isExportingPhotos ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" strokeWidth={2} />
            ) : (
              <Archive className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            )}
            <span>{isExportingPhotos ? 'Memproses foto...' : 'Mulai Export Foto'}</span>
          </Button>

          {isExportingPhotos ? (
            <Button
              variant="danger"
              size="lg"
              disabled={photoProgress?.phase === 'cancelling'}
              onClick={handleCancelPhotoExport}
              className="w-full sm:w-auto"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              <span>
                {photoProgress?.phase === 'cancelling' ? 'Membatalkan...' : 'Batalkan Export'}
              </span>
            </Button>
          ) : null}
        </div>

        {photoProgress ? (
          <div className="space-y-2.5 rounded-[var(--radius-control)] border border-border bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink">
                {getPhotoPhaseLabel(photoProgress)}
              </span>
              <span className="font-bold tabular-nums text-forest">
                {photoProgress.percent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Progress ekspor foto ZIP"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={photoProgress.percent}
              className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
            >
              <div
                className="h-full rounded-full bg-forest transition-[width] duration-200 motion-reduce:transition-none"
                style={{ width: `${photoProgress.percent}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary tabular-nums">
              <span>
                Batch:{' '}
                <strong className="font-bold text-ink">
                  {photoProgress.currentBatch} / {photoProgress.totalBatches}
                </strong>
              </span>
              <span>
                Direncanakan:{' '}
                <strong className="font-bold text-ink">{photoProgress.totalPlanned}</strong>
              </span>
              <span>
                Berhasil:{' '}
                <strong className="font-bold text-forest">{photoProgress.succeededCount}</strong>
              </span>
              <span>
                Gagal:{' '}
                <strong className="font-bold text-status-error">
                  {photoProgress.failedCount}
                </strong>
              </span>
            </div>
          </div>
        ) : null}

        {photoError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-status-error-border bg-status-error-bg px-3.5 py-2.5 text-sm font-medium text-status-error"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
            <span>{photoError}</span>
          </div>
        ) : null}

        {photoSummary && photoSummary.status === 'cancelled' ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg px-3.5 py-2.5 text-sm font-medium text-status-warning"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
            <div className="space-y-1">
              <p>
                Ekspor foto dibatalkan. {photoSummary.completedBatches} dari{' '}
                {photoSummary.totalBatches} batch sudah mulai diunduh (
                {photoSummary.succeededCount} foto berhasil, {photoSummary.failedCount} gagal).
              </p>
            </div>
          </div>
        ) : null}

        {photoSummary && photoSummary.status === 'completed' ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-forest/25 bg-lime-tint px-3.5 py-2.5 text-sm text-forest"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
            <div className="min-w-0 space-y-1.5">
              <p className="font-semibold">
                {photoSummary.completedBatches} file ZIP dibuat: {photoSummary.succeededCount}{' '}
                foto berhasil, {photoSummary.failedCount} gagal.
              </p>
              <ul className="space-y-0.5 font-mono text-xs text-forest/90">
                {photoSummary.batches.map((batch) => (
                  <li key={batch.filename} className="break-all">
                    {batch.filename} ({batch.photoCount} foto
                    {batch.hasManifest
                      ? `, ${batch.failedCount} gagal lihat ${ERROR_MANIFEST_FILENAME}`
                      : ''}
                    )
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Card>

      <GoogleDriveBackupSection
        records={records}
        reviewerNames={reviewerNames}
        hasActiveFilter={hasActiveFilter}
        isPreviewFresh={isPreviewFresh}
        refreshVersion={refreshVersion}
        isLocalExportBusy={isLocalExportBusy}
        onBusyChange={setIsDriveBusy}
      />
    </div>
  )
}
