import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  Images,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Unlink,
  XCircle,
} from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui'
import { env } from '@/config/env'
import { fetchAllTreesForExport } from '@/features/admin/api/exportAdminApi'
import type { AdminDisplayNameMap } from '@/features/admin/api/treesAdminApi'
import {
  createTreeTrackerFolder,
  createTreeTrackerSubfolders,
  DEFAULT_PHOTO_UPLOAD_CONCURRENCY,
  findTreeTrackerFolder,
  findTreeTrackerSubfolders,
  GoogleDriveApiError,
  toDrivePhotoBackupItems,
  uploadExportDataToDrive,
  uploadTreePhotosToDrive,
  type DrivePhotoBackupItem,
  type GoogleDriveFile,
  type GoogleDriveFolder,
  type PhotoBackupFailure,
  type PhotoBackupProgress,
} from '@/features/admin/api/googleDriveApi'
import {
  CSV_MIME_TYPE,
  formatTimestampWib,
  generateTreesCsv,
  generateTreesExcel,
  XLSX_MIME_TYPE,
} from '@/features/admin/utils/exportSpreadsheet'
import {
  connectGoogleDrive,
  disconnectGoogleDrive,
  getGoogleDriveSession,
  GoogleDriveAuthError,
  isGoogleDriveTokenValid,
  type GoogleDriveAuthSession,
} from '@/features/admin/utils/googleDriveAuth'
import type { TreeRecord } from '@/types'

const DRIVE_EXCEL_FILENAME = 'Data Pohon.xlsx'
const DRIVE_CSV_FILENAME = 'Data Pohon.csv'
const DRIVE_EXCEL_EXPORT_KEY = 'data-pohon-xlsx'
const DRIVE_CSV_EXPORT_KEY = 'data-pohon-csv'

type BackupMode = 'excel' | 'csv' | 'photos' | 'all' | 'retry_photos'
type BackupStatusKind = 'running' | 'completed' | 'partial' | 'cancelled' | 'paused_token' | 'error'

interface FolderLookupState {
  status: 'idle' | 'loading' | 'ready' | 'missing' | 'conflict' | 'error'
  root: GoogleDriveFolder | null
  data: GoogleDriveFolder | null
  photos: GoogleDriveFolder | null
  conflictFolders: readonly GoogleDriveFolder[]
  message: string | null
}

interface DataFileResult {
  action: 'created' | 'updated'
  file: GoogleDriveFile
}

interface RuntimeBackupReport {
  mode: BackupMode
  status: BackupStatusKind
  datasetTotalTrees: number
  startedAtIso: string
  finishedAtIso: string | null
  succeededCount: number
  updatedCount: number
  skippedCount: number
  failedCount: number
  excelResult: DataFileResult | null
  csvResult: DataFileResult | null
  photoFailures: PhotoBackupFailure[]
  stepErrors: string[]
  message: string | null
}

interface ResumeContext {
  mode: 'excel' | 'csv' | 'photos' | 'all'
  datasetRecords: readonly TreeRecord[]
  excelDone: boolean
  csvDone: boolean
  remainingPhotoItems: DrivePhotoBackupItem[]
  succeededPhotoIds: string[]
  accumulatedUploaded: number
  accumulatedUpdated: number
  accumulatedSkipped: number
  accumulatedDataSucceeded: number
  accumulatedDataUpdated: number
  excelResult: DataFileResult | null
  csvResult: DataFileResult | null
  startedAtIso: string
}

export interface GoogleDriveBackupSectionProps {
  /** Currently visible dataset from the export page (filtered when hasActiveFilter is true). */
  records: readonly TreeRecord[]
  reviewerNames?: AdminDisplayNameMap | undefined
  hasActiveFilter: boolean
  isPreviewFresh: boolean
  /** Incremented whenever the admin refreshes data so cached full archive data invalidates cleanly. */
  refreshVersion: number
  isLocalExportBusy: boolean
  onBusyChange: (busy: boolean) => void
}

const INITIAL_FOLDER_STATE: FolderLookupState = {
  status: 'idle',
  root: null,
  data: null,
  photos: null,
  conflictFolders: [],
  message: null,
}

function getSafeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof GoogleDriveAuthError || error instanceof GoogleDriveApiError) {
    return error.message
  }
  return fallback
}

function isTokenExpiredError(error: unknown): boolean {
  if (error instanceof GoogleDriveApiError) {
    return error.code === 'token_expired' || error.code === 'auth_required'
  }
  if (error instanceof GoogleDriveAuthError) {
    return error.code === 'token_expired'
  }
  return false
}

function getModeLabel(mode: BackupMode): string {
  switch (mode) {
    case 'excel':
      return 'Backup Excel'
    case 'csv':
      return 'Backup CSV'
    case 'photos':
      return 'Backup Foto'
    case 'all':
      return 'Backup Semua'
    case 'retry_photos':
      return 'Coba Lagi Foto Gagal'
  }
}

export function GoogleDriveBackupSection({
  records,
  reviewerNames,
  hasActiveFilter,
  isPreviewFresh,
  refreshVersion,
  isLocalExportBusy,
  onBusyChange,
}: GoogleDriveBackupSectionProps) {
  const [session, setSession] = useState<GoogleDriveAuthSession | null>(() =>
    getGoogleDriveSession(),
  )
  const [isConnecting, setIsConnecting] = useState(false)
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const [authNotice, setAuthNotice] = useState<{ tone: 'error' | 'info'; text: string } | null>(
    null,
  )

  const [folderState, setFolderState] = useState<FolderLookupState>(INITIAL_FOLDER_STATE)

  const [activeMode, setActiveMode] = useState<BackupMode | null>(null)
  const [activeStepLabel, setActiveStepLabel] = useState<string | null>(null)
  const [photoProgress, setPhotoProgress] = useState<PhotoBackupProgress | null>(null)
  const [report, setReport] = useState<RuntimeBackupReport | null>(null)
  const [resumeContext, setResumeContext] = useState<ResumeContext | null>(null)
  const [cachedArchive, setCachedArchive] = useState<{
    version: number
    records: readonly TreeRecord[]
  } | null>(null)

  const runningRef = useRef(false)
  const abortControllerRef = useRef<AbortController | null>(null)
  const onBusyChangeRef = useRef(onBusyChange)
  const lastFullPhotoItemsRef = useRef<DrivePhotoBackupItem[]>([])

  useEffect(() => {
    onBusyChangeRef.current = onBusyChange
  }, [onBusyChange])

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  const isRunning = activeMode !== null
  const isBusy = isRunning || isConnecting || isDisconnecting || folderState.status === 'loading'
  const isConnected = session !== null

  useEffect(() => {
    onBusyChangeRef.current(isBusy)
  }, [isBusy])

  // Known complete unfiltered dataset without firing an extra DB query:
  // - If the preview has no active filter and is fresh, `records` already IS the full archive.
  // - Otherwise reuse the full archive cached for the current `refreshVersion`, if already fetched.
  const knownFullRecords = useMemo<readonly TreeRecord[] | null>(() => {
    if (!hasActiveFilter && isPreviewFresh) {
      return records
    }
    if (cachedArchive && cachedArchive.version === refreshVersion) {
      return cachedArchive.records
    }
    return null
  }, [cachedArchive, hasActiveFilter, isPreviewFresh, records, refreshVersion])

  const knownFullPhotoCount = useMemo(
    () => (knownFullRecords ? toDrivePhotoBackupItems(knownFullRecords).length : null),
    [knownFullRecords],
  )

  const inspectFolders = useCallback(async (signal?: AbortSignal): Promise<{
    root: GoogleDriveFolder | null
    data: GoogleDriveFolder | null
    photos: GoogleDriveFolder | null
    conflict: boolean
  }> => {
    setFolderState((prev) => ({
      ...prev,
      status: 'loading',
      conflictFolders: [],
      message: null,
    }))

    try {
      const rootRes = await findTreeTrackerFolder({ signal })
      if (rootRes.status === 'not_found') {
        setFolderState({
          status: 'missing',
          root: null,
          data: null,
          photos: null,
          conflictFolders: [],
          message: 'Folder backup Tree Tracker belum dibuat di Google Drive.',
        })
        return { root: null, data: null, photos: null, conflict: false }
      }

      if (rootRes.status === 'multiple') {
        setFolderState({
          status: 'conflict',
          root: null,
          data: null,
          photos: null,
          conflictFolders: rootRes.folders,
          message: `Ditemukan ${rootRes.folders.length} folder Tree Tracker. Rapikan duplikat di Google Drive lalu cek ulang.`,
        })
        return { root: null, data: null, photos: null, conflict: true }
      }

      const subRes = await findTreeTrackerSubfolders(rootRes.folder.id, { signal })
      const dataConflict = subRes.data.status === 'multiple'
      const photosConflict = subRes.photos.status === 'multiple'

      if (dataConflict || photosConflict) {
        const matches = [
          ...(dataConflict ? subRes.data.folders : []),
          ...(photosConflict ? subRes.photos.folders : []),
        ]
        setFolderState({
          status: 'conflict',
          root: rootRes.folder,
          data: subRes.data.status === 'found' ? subRes.data.folder : null,
          photos: subRes.photos.status === 'found' ? subRes.photos.folder : null,
          conflictFolders: matches,
          message:
            'Ditemukan subfolder Data atau Foto duplikat di dalam folder Tree Tracker. Rapikan di Google Drive lalu cek ulang.',
        })
        return { root: rootRes.folder, data: null, photos: null, conflict: true }
      }

      const dataFolder = subRes.data.status === 'found' ? subRes.data.folder : null
      const photosFolder = subRes.photos.status === 'found' ? subRes.photos.folder : null
      const allReady = Boolean(dataFolder && photosFolder)

      setFolderState({
        status: allReady ? 'ready' : 'missing',
        root: rootRes.folder,
        data: dataFolder,
        photos: photosFolder,
        conflictFolders: [],
        message: allReady
          ? null
          : 'Subfolder Data atau Foto belum lengkap. Klik Siapkan Folder Backup.',
      })

      return { root: rootRes.folder, data: dataFolder, photos: photosFolder, conflict: false }
    } catch (error) {
      if (isTokenExpiredError(error)) {
        setSession(null)
        setAuthNotice({
          tone: 'error',
          text: 'Sesi Google Drive telah berakhir. Hubungkan ulang akun Anda.',
        })
      }
      setFolderState({
        status: 'error',
        root: null,
        data: null,
        photos: null,
        conflictFolders: [],
        message: getSafeErrorMessage(error, 'Gagal memeriksa folder Google Drive.'),
      })
      return { root: null, data: null, photos: null, conflict: false }
    }
  }, [])

  const prepareFolders = useCallback(async (signal?: AbortSignal): Promise<{
    root: GoogleDriveFolder
    data: GoogleDriveFolder
    photos: GoogleDriveFolder
  }> => {
    setFolderState((prev) => ({
      ...prev,
      status: 'loading',
      conflictFolders: [],
      message: null,
    }))

    try {
      const root = await createTreeTrackerFolder({ signal })
      const subs = await createTreeTrackerSubfolders(root.id, { signal })
      setFolderState({
        status: 'ready',
        root,
        data: subs.data,
        photos: subs.photos,
        conflictFolders: [],
        message: null,
      })
      return { root, data: subs.data, photos: subs.photos }
    } catch (error) {
      if (error instanceof GoogleDriveApiError && error.code === 'duplicate_folder') {
        const matches = (error.matches ?? []).filter(
          (item): item is GoogleDriveFolder =>
            item.mimeType === 'application/vnd.google-apps.folder',
        )
        setFolderState((prev) => ({
          ...prev,
          status: 'conflict',
          conflictFolders: matches,
          message: error.message,
        }))
      } else {
        setFolderState((prev) => ({
          ...prev,
          status: 'error',
          message: getSafeErrorMessage(error, 'Gagal menyiapkan folder backup.'),
        }))
      }
      throw error
    }
  }, [])

  const handleConnect = useCallback(async () => {
    if (runningRef.current || isConnecting || isLocalExportBusy) return
    setIsConnecting(true)
    setAuthNotice(null)
    try {
      const nextSession = await connectGoogleDrive({ prompt: '' })
      setSession(nextSession)
      await inspectFolders()
    } catch (error) {
      setSession(getGoogleDriveSession())
      setAuthNotice({
        tone: 'error',
        text: getSafeErrorMessage(error, 'Gagal menghubungkan Google Drive.'),
      })
    } finally {
      setIsConnecting(false)
    }
  }, [inspectFolders, isConnecting, isLocalExportBusy])

  const handleDisconnect = useCallback(async () => {
    if (runningRef.current || isDisconnecting) return
    setIsDisconnecting(true)
    setAuthNotice(null)
    try {
      const res = await disconnectGoogleDrive()
      setSession(null)
      setFolderState(INITIAL_FOLDER_STATE)
      setResumeContext(null)
      setPhotoProgress(null)
      if (res.error) {
        setAuthNotice({ tone: 'info', text: res.error })
      } else {
        setAuthNotice({ tone: 'info', text: 'Koneksi Google Drive diputuskan.' })
      }
    } finally {
      setIsDisconnecting(false)
    }
  }, [isDisconnecting])

  const handlePrepareFoldersClick = useCallback(async () => {
    if (runningRef.current || !isConnected || isLocalExportBusy) return
    if (!isGoogleDriveTokenValid()) {
      setSession(null)
      setAuthNotice({
        tone: 'error',
        text: 'Sesi Google Drive telah berakhir. Hubungkan ulang akun Anda.',
      })
      return
    }
    setAuthNotice(null)
    try {
      await prepareFolders()
    } catch (error) {
      if (isTokenExpiredError(error)) {
        setSession(null)
        setAuthNotice({
          tone: 'error',
          text: 'Sesi Google Drive telah berakhir. Hubungkan ulang akun Anda.',
        })
      }
    }
  }, [isConnected, isLocalExportBusy, prepareFolders])

  const executeBackup = useCallback(
    async (
      mode: BackupMode,
      options: {
        resume?: ResumeContext | null
        retryItems?: DrivePhotoBackupItem[] | null
      } = {},
    ) => {
      if (runningRef.current || isLocalExportBusy) return

      if (!isGoogleDriveTokenValid()) {
        setSession(null)
        setAuthNotice({
          tone: 'error',
          text: 'Sesi Google Drive berakhir. Klik Hubungkan Google Drive untuk melanjutkan.',
        })
        return
      }

      const resume = options.resume ?? null
      const retryItems = options.retryItems ?? null
      const startedAtIso = resume?.startedAtIso ?? new Date().toISOString()

      const needsExcel = mode === 'excel' || (mode === 'all' && !(resume?.excelDone ?? false))
      const needsCsv = mode === 'csv' || (mode === 'all' && !(resume?.csvDone ?? false))
      const needsPhotos =
        mode === 'photos' || mode === 'all' || mode === 'retry_photos'

      const controller = new AbortController()
      abortControllerRef.current = controller
      runningRef.current = true
      setActiveMode(mode)
      setAuthNotice(null)
      setPhotoProgress(null)
      setActiveStepLabel('Memuat arsip lengkap seluruh data pohon...')

      let dataSucceeded = resume?.accumulatedDataSucceeded ?? 0
      let dataUpdated = resume?.accumulatedDataUpdated ?? 0
      let excelResult: DataFileResult | null = resume?.excelResult ?? null
      let csvResult: DataFileResult | null = resume?.csvResult ?? null
      let excelDone = resume?.excelDone ?? (mode !== 'all' && mode !== 'excel')
      let csvDone = resume?.csvDone ?? (mode !== 'all' && mode !== 'csv')

      const resumePhotoBase = resume ? resume.succeededPhotoIds.length : 0
      let photoUploaded = resume?.accumulatedUploaded ?? 0
      let photoUpdated = resume?.accumulatedUpdated ?? 0
      let photoSkipped = resume?.accumulatedSkipped ?? 0
      const succeededPhotoIds = new Set<string>(resume?.succeededPhotoIds ?? [])
      const photoFailures: PhotoBackupFailure[] = []
      const stepErrors: string[] = []
      let pausedForToken = false
      let cancelled = false
      let datasetRecords: readonly TreeRecord[] = resume?.datasetRecords ?? knownFullRecords ?? []
      let targetPhotoItems: DrivePhotoBackupItem[] = retryItems ?? resume?.remainingPhotoItems ?? []

      setReport({
        mode,
        status: 'running',
        datasetTotalTrees: datasetRecords.length,
        startedAtIso,
        finishedAtIso: null,
        succeededCount: dataSucceeded + photoUploaded,
        updatedCount: dataUpdated + photoUpdated,
        skippedCount: photoSkipped,
        failedCount: 0,
        excelResult,
        csvResult,
        photoFailures: [],
        stepErrors: [],
        message: null,
      })

      try {
        // Resolve the complete unfiltered archive dataset:
        // reuse resume snapshot, unfiltered preview, or cached version before querying Supabase.
        if (resume) {
          datasetRecords = resume.datasetRecords
        } else if (retryItems) {
          datasetRecords = knownFullRecords ?? []
        } else if (knownFullRecords) {
          datasetRecords = knownFullRecords
        } else {
          const allRows = await fetchAllTreesForExport(
            {},
            {
              signal: controller.signal,
              onProgress: (p) => {
                setActiveStepLabel(
                  `Mengambil seluruh data arsip (${p.rowsFetched} catatan, halaman ${p.pagesFetched})...`,
                )
              },
            },
          )
          datasetRecords = allRows
          setCachedArchive({ version: refreshVersion, records: allRows })
        }

        if (!retryItems && !resume) {
          const fullPhotoItems = toDrivePhotoBackupItems(datasetRecords)
          lastFullPhotoItemsRef.current = fullPhotoItems
          targetPhotoItems = fullPhotoItems
        }

        setReport((prev) =>
          prev ? { ...prev, datasetTotalTrees: datasetRecords.length } : prev,
        )

        if (!retryItems && !resume && datasetRecords.length === 0) {
          setResumeContext(null)
          setReport({
            mode,
            status: 'completed',
            datasetTotalTrees: 0,
            startedAtIso,
            finishedAtIso: new Date().toISOString(),
            succeededCount: 0,
            updatedCount: 0,
            skippedCount: 0,
            failedCount: 0,
            excelResult: null,
            csvResult: null,
            photoFailures: [],
            stepErrors: [],
            message: 'Tidak ada data pohon pada database untuk dicadangkan.',
          })
          return
        }

        setActiveStepLabel('Memeriksa folder tujuan...')
        let dataFolder = folderState.data
        let photosFolder = folderState.photos

        const missingNeededFolder =
          ((needsExcel || needsCsv) && !dataFolder) || (needsPhotos && !photosFolder)

        if (missingNeededFolder) {
          const prepared = await prepareFolders(controller.signal)
          dataFolder = prepared.data
          photosFolder = prepared.photos
        }

        if (needsExcel && dataFolder) {
          if (controller.signal.aborted) {
            cancelled = true
          } else {
            setActiveStepLabel(`Menyiapkan dan mengunggah ${DRIVE_EXCEL_FILENAME}...`)
            try {
              const xlsxBlob = await generateTreesExcel(datasetRecords, { reviewerNames })
              const uploaded = await uploadExportDataToDrive({
                blob: xlsxBlob,
                filename: DRIVE_EXCEL_FILENAME,
                mimeType: XLSX_MIME_TYPE,
                exportType: 'xlsx',
                exportKey: DRIVE_EXCEL_EXPORT_KEY,
                parentFolderId: dataFolder.id,
                signal: controller.signal,
              })
              excelDone = true
              excelResult = {
                action: uploaded.action === 'updated' ? 'updated' : 'created',
                file: uploaded.file,
              }
              if (uploaded.action === 'updated') dataUpdated += 1
              else dataSucceeded += 1
            } catch (err) {
              if (controller.signal.aborted || (err instanceof GoogleDriveApiError && err.code === 'upload_aborted')) {
                cancelled = true
              } else if (isTokenExpiredError(err)) {
                pausedForToken = true
              } else {
                stepErrors.push(
                  `Backup Excel gagal: ${getSafeErrorMessage(err, 'Gagal mengunggah Excel.')}`,
                )
              }
            }
          }
        }

        if (needsCsv && dataFolder && !cancelled && !pausedForToken) {
          if (controller.signal.aborted) {
            cancelled = true
          } else {
            setActiveStepLabel(`Menyiapkan dan mengunggah ${DRIVE_CSV_FILENAME}...`)
            try {
              const csvBlob = generateTreesCsv(datasetRecords, { reviewerNames })
              const uploaded = await uploadExportDataToDrive({
                blob: csvBlob,
                filename: DRIVE_CSV_FILENAME,
                mimeType: CSV_MIME_TYPE,
                exportType: 'csv',
                exportKey: DRIVE_CSV_EXPORT_KEY,
                parentFolderId: dataFolder.id,
                signal: controller.signal,
              })
              csvDone = true
              csvResult = {
                action: uploaded.action === 'updated' ? 'updated' : 'created',
                file: uploaded.file,
              }
              if (uploaded.action === 'updated') dataUpdated += 1
              else dataSucceeded += 1
            } catch (err) {
              if (controller.signal.aborted || (err instanceof GoogleDriveApiError && err.code === 'upload_aborted')) {
                cancelled = true
              } else if (isTokenExpiredError(err)) {
                pausedForToken = true
              } else {
                stepErrors.push(
                  `Backup CSV gagal: ${getSafeErrorMessage(err, 'Gagal mengunggah CSV.')}`,
                )
              }
            }
          }
        }

        if (needsPhotos && photosFolder && !cancelled && !pausedForToken) {
          setActiveStepLabel('Mengunggah foto dokumentasi ke folder Foto...')
          const summary = await uploadTreePhotosToDrive(targetPhotoItems, {
            photoFolderId: photosFolder.id,
            concurrency: DEFAULT_PHOTO_UPLOAD_CONCURRENCY,
            signal: controller.signal,
            onProgress: (progress) => {
              const combinedTotal = resumePhotoBase + progress.total
              const combinedProcessed = resumePhotoBase + progress.processed
              setPhotoProgress({
                ...progress,
                total: combinedTotal,
                processed: combinedProcessed,
                uploadedCount: photoUploaded + progress.uploadedCount,
                updatedCount: photoUpdated + progress.updatedCount,
                skippedCount: photoSkipped + progress.skippedCount,
                percent:
                  combinedTotal > 0
                    ? Math.min(100, Math.round((combinedProcessed / combinedTotal) * 100))
                    : 0,
              })
            },
          })

          for (const item of summary.uploaded) {
            const treeId = item.file.appProperties.treeRecordId
            if (treeId) succeededPhotoIds.add(treeId)
          }

          photoUploaded += summary.uploadedCount
          photoUpdated += summary.updatedCount
          photoSkipped += summary.skippedCount

          const hadTokenExpiry = summary.failed.some((item) => item.reason === 'token_expired')
          if (hadTokenExpiry) {
            pausedForToken = true
          }

          for (const fail of summary.failed) {
            if (fail.reason !== 'token_expired') {
              photoFailures.push(fail)
            }
          }

          if (summary.status === 'cancelled' || controller.signal.aborted) {
            cancelled = true
          }
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof GoogleDriveApiError && err.code === 'upload_aborted')
        ) {
          cancelled = true
        } else if (isTokenExpiredError(err)) {
          pausedForToken = true
        } else {
          stepErrors.push(getSafeErrorMessage(err, 'Proses backup Google Drive gagal.'))
        }
      } finally {
        const finishedAtIso = new Date().toISOString()
        const totalFailed = stepErrors.length + photoFailures.length

        if (pausedForToken) {
          setSession(null)
          const remainingPhotoItems = needsPhotos
            ? targetPhotoItems.filter((item) => !succeededPhotoIds.has(item.treeId))
            : []
          setResumeContext({
            mode: mode === 'retry_photos' ? 'photos' : mode,
            datasetRecords,
            excelDone,
            csvDone,
            remainingPhotoItems,
            succeededPhotoIds: Array.from(succeededPhotoIds),
            accumulatedUploaded: photoUploaded,
            accumulatedUpdated: photoUpdated,
            accumulatedSkipped: photoSkipped,
            accumulatedDataSucceeded: dataSucceeded,
            accumulatedDataUpdated: dataUpdated,
            excelResult,
            csvResult,
            startedAtIso,
          })
          setReport({
            mode,
            status: 'paused_token',
            datasetTotalTrees: datasetRecords.length,
            startedAtIso,
            finishedAtIso,
            succeededCount: dataSucceeded + photoUploaded,
            updatedCount: dataUpdated + photoUpdated,
            skippedCount: photoSkipped,
            failedCount: totalFailed,
            excelResult,
            csvResult,
            photoFailures,
            stepErrors,
            message:
              'Sesi Google Drive berakhir. Klik Hubungkan Ulang & Lanjutkan untuk meneruskan file yang belum selesai tanpa mengunggah ulang file yang sudah berhasil.',
          })
        } else if (cancelled) {
          setResumeContext(null)
          setReport({
            mode,
            status: 'cancelled',
            datasetTotalTrees: datasetRecords.length,
            startedAtIso,
            finishedAtIso,
            succeededCount: dataSucceeded + photoUploaded,
            updatedCount: dataUpdated + photoUpdated,
            skippedCount: photoSkipped,
            failedCount: totalFailed,
            excelResult,
            csvResult,
            photoFailures,
            stepErrors,
            message: 'Backup Google Drive dibatalkan. Hasil parsial yang sudah berhasil tetap tersimpan di Drive.',
          })
        } else if (datasetRecords.length > 0 || retryItems || resume) {
          setResumeContext(null)
          const status: BackupStatusKind =
            totalFailed === 0
              ? 'completed'
              : dataSucceeded + dataUpdated + photoUploaded + photoUpdated + photoSkipped > 0
                ? 'partial'
                : 'error'
          setReport({
            mode,
            status,
            datasetTotalTrees: datasetRecords.length,
            startedAtIso,
            finishedAtIso,
            succeededCount: dataSucceeded + photoUploaded,
            updatedCount: dataUpdated + photoUpdated,
            skippedCount: photoSkipped,
            failedCount: totalFailed,
            excelResult,
            csvResult,
            photoFailures,
            stepErrors,
            message:
              status === 'completed'
                ? `${getModeLabel(mode)} selesai.`
                : status === 'partial'
                  ? `${getModeLabel(mode)} selesai sebagian. Periksa item yang gagal lalu coba lagi bila perlu.`
                  : `${getModeLabel(mode)} gagal.`,
          })
        }

        abortControllerRef.current = null
        runningRef.current = false
        setActiveMode(null)
        setActiveStepLabel(null)
      }
    },
    [
      folderState.data,
      folderState.photos,
      isLocalExportBusy,
      knownFullRecords,
      prepareFolders,
      refreshVersion,
      reviewerNames,
    ],
  )

  const handleCancelBackup = useCallback(() => {
    const controller = abortControllerRef.current
    if (!controller || controller.signal.aborted) return
    setActiveStepLabel('Membatalkan backup...')
    controller.abort()
  }, [])

  const handleRetryFailedPhotos = useCallback(() => {
    if (!report || report.photoFailures.length === 0 || runningRef.current) return
    const failedIds = new Set(report.photoFailures.map((item) => item.treeId))
    const retryItems = lastFullPhotoItemsRef.current.filter((item) =>
      failedIds.has(item.treeId),
    )
    if (retryItems.length === 0) return
    void executeBackup('retry_photos', { retryItems })
  }, [executeBackup, report])

  const handleReconnectAndResume = useCallback(async () => {
    if (!resumeContext || runningRef.current || isConnecting) return
    setIsConnecting(true)
    setAuthNotice(null)
    try {
      const nextSession = await connectGoogleDrive({ prompt: '' })
      setSession(nextSession)
      const checked = await inspectFolders()
      setIsConnecting(false)
      if (checked.conflict) return
      await executeBackup(resumeContext.mode, { resume: resumeContext })
    } catch (error) {
      setSession(getGoogleDriveSession())
      setAuthNotice({
        tone: 'error',
        text: getSafeErrorMessage(error, 'Gagal menghubungkan ulang Google Drive.'),
      })
      setIsConnecting(false)
    }
  }, [executeBackup, inspectFolders, isConnecting, resumeContext])

  const hasFolderConflict = folderState.status === 'conflict'
  const canRunBackup =
    isConnected &&
    !hasFolderConflict &&
    !isBusy &&
    !isLocalExportBusy

  const canRunPhotoBackup =
    canRunBackup && (knownFullPhotoCount === null || knownFullPhotoCount > 0)
  const canConnect =
    env.isGoogleDriveConfigured &&
    !env.googleDriveConfigError &&
    !isBusy &&
    !isLocalExportBusy

  const waitingPhotos = photoProgress
    ? Math.max(0, photoProgress.total - photoProgress.processed)
    : 0

  return (
    <Card padding="sm" className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-ink">Backup Google Drive</h2>
            <Badge
              tone={isConnected ? 'forest' : 'neutral'}
              shape={isConnected ? 'solid' : 'ring'}
            >
              {isConnected ? 'Terhubung' : 'Belum terhubung'}
            </Badge>
          </div>
          <p className="text-xs leading-5 text-ink-muted">
            Arsip lengkap seluruh data pohon dan foto ke folder{' '}
            <strong className="font-semibold text-ink">Tree Tracker</strong> (tidak terpengaruh
            filter ekspor lokal): Excel &amp; CSV di <code className="font-mono">Data/</code>,
            foto individual di <code className="font-mono">Foto/</code> (tanpa ZIP, maks.{' '}
            {DEFAULT_PHOTO_UPLOAD_CONCURRENCY} paralel).
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isConnected ? (
            <Button
              variant="secondary"
              disabled={isBusy || isLocalExportBusy}
              isLoading={isDisconnecting}
              onClick={() => void handleDisconnect()}
            >
              <Unlink className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              <span>{isDisconnecting ? 'Memutuskan...' : 'Putuskan Koneksi'}</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={!canConnect}
              isLoading={isConnecting}
              onClick={() => void handleConnect()}
            >
              {isConnecting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" strokeWidth={2} />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              )}
              <span>{isConnecting ? 'Menghubungkan...' : 'Hubungkan Google Drive'}</span>
            </Button>
          )}
        </div>
      </div>

      {!env.isGoogleDriveConfigured || env.googleDriveConfigError ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg px-3.5 py-2.5 text-xs font-medium leading-5 text-status-warning"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
          <span>
            {env.googleDriveConfigError ??
              'Google Drive belum dikonfigurasi pada environment aplikasi (VITE_GOOGLE_CLIENT_ID). Ekspor lokal Excel, CSV, dan ZIP tetap dapat digunakan.'}
          </span>
        </div>
      ) : null}

      {isConnected && session ? (
        <div className="flex flex-col gap-1.5 rounded-[var(--radius-control)] border border-border bg-canvas px-4 py-3 text-xs text-ink-secondary sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <span>
            Status: <strong className="font-semibold text-forest">Google Drive terhubung</strong>
            {' · '}Izin: <code className="font-mono text-ink">drive.file</code> (khusus file aplikasi)
          </span>
          <span className="tabular-nums text-ink-muted">
            Sesi berakhir sekitar: {formatTimestampWib(new Date(session.expiresAtMs).toISOString())}
          </span>
        </div>
      ) : (
        <p className="text-xs text-ink-muted">
          Status: Google Drive belum terhubung. Koneksi hanya dimulai saat Anda menekan tombol
          Hubungkan Google Drive.
        </p>
      )}

      {authNotice ? (
        <div
          role={authNotice.tone === 'error' ? 'alert' : 'status'}
          className={
            authNotice.tone === 'error'
              ? 'flex items-start gap-2.5 rounded-[var(--radius-control)] border border-status-error-border bg-status-error-bg px-3.5 py-2.5 text-xs font-medium leading-5 text-status-error'
              : 'flex items-start gap-2.5 rounded-[var(--radius-control)] border border-border bg-surface-muted px-3.5 py-2.5 text-xs font-medium leading-5 text-ink-secondary'
          }
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
          <span>{authNotice.text}</span>
        </div>
      ) : null}

      {isConnected ? (
        <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-canvas px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-ink">Folder tujuan</h3>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                disabled={isBusy || isLocalExportBusy}
                onClick={() => void inspectFolders()}
                className="text-xs font-semibold text-ink-secondary"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${folderState.status === 'loading' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                  strokeWidth={1.75}
                />
                <span>Cek Ulang Folder</span>
              </Button>
              {folderState.status !== 'ready' && !hasFolderConflict ? (
                <Button
                  variant="secondary"
                  disabled={isBusy || isLocalExportBusy}
                  isLoading={folderState.status === 'loading'}
                  onClick={() => void handlePrepareFoldersClick()}
                  className="text-xs font-semibold"
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={1.75} />
                  <span>Siapkan Folder Backup</span>
                </Button>
              ) : null}
            </div>
          </div>

          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              { label: 'Tree Tracker', folder: folderState.root },
              { label: 'Data', folder: folderState.data },
              { label: 'Foto', folder: folderState.photos },
            ].map((item) => (
              <li
                key={item.label}
                className="flex min-w-0 items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-xs"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Folder className="h-4 w-4 shrink-0 text-forest" aria-hidden="true" strokeWidth={1.75} />
                  <span className="truncate font-semibold text-ink">{item.label}</span>
                </span>
                {item.folder?.webViewLink ? (
                  <a
                    href={item.folder.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-forest hover:underline"
                  >
                    <span>Buka</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" strokeWidth={2} />
                  </a>
                ) : (
                  <span className="shrink-0 text-ink-muted">
                    {item.folder ? 'Tersedia' : hasFolderConflict ? 'Konflik' : 'Belum dibuat'}
                  </span>
                )}
              </li>
            ))}
          </ul>

          {folderState.message ? (
            <div
              role={folderState.status === 'error' || hasFolderConflict ? 'alert' : 'status'}
              className={
                folderState.status === 'error' || hasFolderConflict
                  ? 'space-y-1.5 rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg px-3 py-2 text-xs font-medium text-status-warning'
                  : 'text-xs text-ink-muted'
              }
            >
              <p>{folderState.message}</p>
              {folderState.conflictFolders.length > 0 ? (
                <ul className="space-y-1 font-mono text-[0.6875rem]">
                  {folderState.conflictFolders.map((folder) => (
                    <li key={folder.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="break-all">
                        {folder.name} ({folder.createdTime ? formatTimestampWib(folder.createdTime) : folder.id})
                      </span>
                      {folder.webViewLink ? (
                        <a
                          href={folder.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          Lihat
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <Button
            variant="primary"
            disabled={!canRunBackup}
            isLoading={activeMode === 'all'}
            onClick={() => void executeBackup('all')}
            className="w-full"
          >
            {activeMode === 'all' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" strokeWidth={2} />
            ) : (
              <CloudUpload className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            )}
            <span>Backup Semua</span>
          </Button>

          <Button
            variant="secondary"
            disabled={!canRunBackup}
            isLoading={activeMode === 'excel'}
            onClick={() => void executeBackup('excel')}
            className="w-full"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            <span>Backup Excel</span>
          </Button>

          <Button
            variant="secondary"
            disabled={!canRunBackup}
            isLoading={activeMode === 'csv'}
            onClick={() => void executeBackup('csv')}
            className="w-full"
          >
            <FileText className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            <span>Backup CSV</span>
          </Button>

          <Button
            variant="secondary"
            disabled={!canRunPhotoBackup}
            isLoading={activeMode === 'photos'}
            onClick={() => void executeBackup('photos')}
            className="w-full"
          >
            <Images className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            <span>
              {knownFullPhotoCount !== null
                ? `Backup Foto (${knownFullPhotoCount})`
                : 'Backup Foto (Semua)'}
            </span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isRunning ? (
            <Button variant="danger" onClick={handleCancelBackup}>
              <XCircle className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              <span>Batalkan Backup</span>
            </Button>
          ) : null}

          {!isRunning && resumeContext ? (
            <Button
              variant="primary"
              isLoading={isConnecting}
              onClick={() => void handleReconnectAndResume()}
            >
              <Link2 className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              <span>Hubungkan Ulang &amp; Lanjutkan</span>
            </Button>
          ) : null}

          {!isRunning && !resumeContext && report && report.photoFailures.length > 0 ? (
            <Button
              variant="secondary"
              disabled={!isConnected || isLocalExportBusy}
              onClick={handleRetryFailedPhotos}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              <span>Coba Lagi Foto Gagal ({report.photoFailures.length})</span>
            </Button>
          ) : null}
        </div>
      </div>

      {isRunning && activeStepLabel ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 text-xs font-semibold text-forest"
        >
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" strokeWidth={2} />
          <span>{activeStepLabel}</span>
        </div>
      ) : null}

      {photoProgress ? (
        <div className="space-y-2.5 rounded-[var(--radius-control)] border border-border bg-surface px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="truncate font-semibold text-ink">
              {photoProgress.currentFilename
                ? `${photoProgress.currentFilename}${photoProgress.currentFilePercent !== null ? ` (${photoProgress.currentFilePercent}%)` : ''}`
                : 'Menyiapkan antrean foto...'}
            </span>
            <span className="font-bold tabular-nums text-forest">{photoProgress.percent}%</span>
          </div>

          <div
            role="progressbar"
            aria-label="Progress backup foto ke Google Drive"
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
              Total: <strong className="font-bold text-ink">{photoProgress.total}</strong>
            </span>
            <span>
              Berhasil: <strong className="font-bold text-forest">{photoProgress.uploadedCount}</strong>
            </span>
            <span>
              Dilewati: <strong className="font-bold text-ink">{photoProgress.skippedCount}</strong>
            </span>
            <span>
              Diperbarui: <strong className="font-bold text-ink">{photoProgress.updatedCount}</strong>
            </span>
            <span>
              Gagal: <strong className="font-bold text-status-error">{photoProgress.failedCount}</strong>
            </span>
            <span>
              Menunggu: <strong className="font-bold text-ink">{waitingPhotos}</strong>
            </span>
          </div>
        </div>
      ) : null}

      {report ? (
        <div
          role={report.status === 'error' || report.status === 'paused_token' ? 'alert' : 'status'}
          aria-live="polite"
          className={
            report.status === 'completed'
              ? 'space-y-3 rounded-[var(--radius-control)] border border-forest/25 bg-lime-tint px-4 py-3 text-xs text-forest'
              : report.status === 'partial' || report.status === 'cancelled' || report.status === 'paused_token'
                ? 'space-y-3 rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg px-4 py-3 text-xs text-status-warning'
                : report.status === 'error'
                  ? 'space-y-3 rounded-[var(--radius-control)] border border-status-error-border bg-status-error-bg px-4 py-3 text-xs text-status-error'
                  : 'space-y-3 rounded-[var(--radius-control)] border border-border bg-canvas px-4 py-3 text-xs text-ink-secondary'
          }
        >
          <div className="flex items-start gap-2">
            {report.status === 'completed' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2} />
            )}
            <div className="min-w-0 space-y-1">
              <p className="font-bold">
                {report.message ?? `${getModeLabel(report.mode)} sedang berjalan...`}
              </p>
              <p className="tabular-nums opacity-90">
                Mulai: {formatTimestampWib(report.startedAtIso)}
                {' · '}Selesai:{' '}
                {report.finishedAtIso ? formatTimestampWib(report.finishedAtIso) : 'Berlangsung...'}
              </p>
              <p className="tabular-nums">
                {report.datasetTotalTrees > 0 ? (
                  <>
                    Arsip: <strong>{report.datasetTotalTrees}</strong> pohon ·{' '}
                  </>
                ) : null}
                Sukses: <strong>{report.succeededCount}</strong> · Dilewati:{' '}
                <strong>{report.skippedCount}</strong> · Diperbarui:{' '}
                <strong>{report.updatedCount}</strong> · Gagal:{' '}
                <strong>{report.failedCount}</strong>
              </p>
            </div>
          </div>

          {report.excelResult || report.csvResult ? (
            <ul className="space-y-1">
              {[report.excelResult, report.csvResult]
                .filter((item): item is DataFileResult => item !== null)
                .map((item) => (
                  <li key={item.file.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{item.file.name}</span>
                    <span>({item.action === 'updated' ? 'diperbarui' : 'dibuat'})</span>
                    {item.file.webViewLink ? (
                      <a
                        href={item.file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline"
                      >
                        <span>Buka di Drive</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" strokeWidth={2} />
                      </a>
                    ) : null}
                  </li>
                ))}
            </ul>
          ) : null}

          {report.stepErrors.length > 0 ? (
            <ul className="space-y-0.5 list-disc pl-4">
              {report.stepErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          ) : null}

          {report.photoFailures.length > 0 ? (
            <div className="space-y-1">
              <p className="font-semibold">Foto gagal ({report.photoFailures.length}):</p>
              <ul className="max-h-36 space-y-0.5 overflow-y-auto font-mono text-[0.6875rem]">
                {report.photoFailures.map((fail) => (
                  <li key={`${fail.treeId}-${fail.filename}`} className="break-all">
                    {fail.filename}: {fail.errorMessage}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="text-[0.6875rem] leading-4 text-ink-muted">
        Status backup hanya tersimpan selama halaman ini terbuka. Setelah halaman dimuat ulang,
        file yang sudah berhasil di-backup tetap dikenali melalui metadata Google Drive agar tidak
        diunggah ulang.
      </p>
    </Card>
  )
}
