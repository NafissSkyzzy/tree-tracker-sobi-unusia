import {
  DEFAULT_PHOTO_DOWNLOAD_CONCURRENCY,
  downloadTreePhotosForExport,
  type ExportPhotoDownloadFailure,
  type ExportPhotoItemInput,
} from '@/features/admin/api/exportAdminApi'
import {
  buildPhotoExportFilename,
  formatTimestampWib,
} from '@/features/admin/utils/exportSpreadsheet'
import type { TreeRecord } from '@/types'

export const PHOTO_ZIP_BATCH_SIZE = 100
export const ERROR_MANIFEST_FILENAME = 'manifest_error.txt'
export const ZIP_MIME_TYPE = 'application/zip'

export type PhotoZipExportPhase =
  | 'planning'
  | 'downloading'
  | 'zipping'
  | 'saving'
  | 'cancelling'
  | 'completed'
  | 'cancelled'

export interface PlannedPhotoZipItem extends ExportPhotoItemInput {
  zipFilename: string
}

export interface PlannedPhotoZipBatch {
  batchNumber: number
  filename: string
  items: PlannedPhotoZipItem[]
}

export interface PhotoZipPlan {
  batches: PlannedPhotoZipBatch[]
  totalPlanned: number
  totalBatches: number
  skippedEmpty: number
  skippedDuplicates: number
}

export interface PhotoZipFailureEntry {
  batchNumber: number
  trackingCode: string
  zipFilename: string
  reason: ExportPhotoDownloadFailure['reason']
  errorMessage: string
}

export interface PhotoZipBatchSummary {
  batchNumber: number
  filename: string
  photoCount: number
  failedCount: number
  hasManifest: boolean
  sizeBytes: number
}

export interface PhotoZipBatchArtifact extends PhotoZipBatchSummary {
  blob: Blob
}

export interface PhotoZipExportProgress {
  phase: PhotoZipExportPhase
  totalPlanned: number
  completedPhotos: number
  succeededCount: number
  failedCount: number
  currentBatch: number
  totalBatches: number
  activeFilename: string | null
  percent: number
}

export interface PhotoZipExportSummary {
  status: 'empty' | 'completed' | 'cancelled'
  totalPlanned: number
  totalBatches: number
  completedBatches: number
  succeededCount: number
  failedCount: number
  batches: PhotoZipBatchSummary[]
  failures: PhotoZipFailureEntry[]
}

export interface ExportPhotosInZipBatchesOptions {
  batchSize?: number | undefined
  concurrency?: number | undefined
  signal?: AbortSignal | undefined
  onProgress?: ((progress: PhotoZipExportProgress) => void) | undefined
  /** Invoked as each batch ZIP Blob is built; UI triggers download & releases memory promptly. */
  onBatchReady?: ((artifact: PhotoZipBatchArtifact) => Promise<void> | void) | undefined
}

const MAX_ALLOWED_BATCH_SIZE = 100
const KNOWN_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp'])

function sanitizeZipEntryFilename(rawName: string): string {
  const leaf = rawName.split(/[\\/]/).pop() ?? ''
  const cleaned = leaf
    .replace(/\.\.+/g, '.')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  return cleaned || 'foto-pohon'
}

function resolveUniqueZipFilename(baseName: string, usedNames: Set<string>): string {
  const safeBase = sanitizeZipEntryFilename(baseName)
  const lowerBase = safeBase.toLowerCase()
  if (!usedNames.has(lowerBase)) {
    usedNames.add(lowerBase)
    return safeBase
  }

  const dotIndex = safeBase.lastIndexOf('.')
  const hasKnownExt =
    dotIndex > 0 && KNOWN_EXTENSIONS.has(safeBase.slice(dotIndex + 1).toLowerCase())
  const stem = hasKnownExt ? safeBase.slice(0, dotIndex) : safeBase
  const ext = hasKnownExt ? safeBase.slice(dotIndex) : ''

  let suffix = 2
  while (true) {
    const candidate = `${stem}-${suffix}${ext}`
    const lowerCandidate = candidate.toLowerCase()
    if (!usedNames.has(lowerCandidate)) {
      usedNames.add(lowerCandidate)
      return candidate
    }
    suffix += 1
  }
}

export function buildPhotoZipBatchFilename(batchNumber: number): string {
  const safeNumber = Math.max(1, Math.trunc(batchNumber))
  return `tree-tracker-foto-batch-${String(safeNumber).padStart(3, '0')}.zip`
}

/**
 * Plans deduplicated, collision-free, max-100-item ZIP batches using the exact
 * same filename rule (`buildPhotoExportFilename`) as Excel and CSV exports.
 */
export function planPhotoZipBatches(
  records: readonly TreeRecord[],
  batchSize: number = PHOTO_ZIP_BATCH_SIZE,
): PhotoZipPlan {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > MAX_ALLOWED_BATCH_SIZE) {
    throw new Error(`Ukuran batch ZIP harus bilangan bulat antara 1 dan ${MAX_ALLOWED_BATCH_SIZE}.`)
  }

  const seenPaths = new Set<string>()
  const usedFilenames = new Set<string>()
  const plannedItems: PlannedPhotoZipItem[] = []
  let skippedEmpty = 0
  let skippedDuplicates = 0

  for (const record of records) {
    const trimmedPath = record.photoStoragePath.trim()
    if (trimmedPath.length === 0) {
      skippedEmpty += 1
      continue
    }

    if (seenPaths.has(trimmedPath)) {
      skippedDuplicates += 1
      continue
    }
    seenPaths.add(trimmedPath)

    const baseFilename = buildPhotoExportFilename(record.trackingCode, trimmedPath)
    const zipFilename = resolveUniqueZipFilename(baseFilename, usedFilenames)

    plannedItems.push({
      treeId: record.id,
      trackingCode: record.trackingCode,
      photoStoragePath: trimmedPath,
      zipFilename,
    })
  }

  const batches: PlannedPhotoZipBatch[] = []
  for (let i = 0; i < plannedItems.length; i += batchSize) {
    const batchNumber = batches.length + 1
    batches.push({
      batchNumber,
      filename: buildPhotoZipBatchFilename(batchNumber),
      items: plannedItems.slice(i, i + batchSize),
    })
  }

  return {
    batches,
    totalPlanned: plannedItems.length,
    totalBatches: batches.length,
    skippedEmpty,
    skippedDuplicates,
  }
}

/**
 * Formats a strictly non-PII manifest detailing failed photo entries in a ZIP batch.
 * Never includes participant names, NIMs, study programs, GPS coordinates, notes, or signed URLs.
 */
export function buildErrorManifestText(
  batchNumber: number,
  totalBatches: number,
  failures: readonly PhotoZipFailureEntry[],
  createdAtIso: string = new Date().toISOString(),
): string {
  const lines = [
    'TREE TRACKER - Manifest Foto Gagal Diekspor',
    `Batch: ${batchNumber} dari ${totalBatches}`,
    `Waktu pembuatan: ${formatTimestampWib(createdAtIso)}`,
    `Total gagal dalam batch ini: ${failures.length}`,
    '',
    'Kode Pelacakan | Nama File | Alasan',
    '------------------------------------------------------------',
  ]

  for (const failure of failures) {
    lines.push(`${failure.trackingCode} | ${failure.zipFilename} | ${failure.errorMessage}`)
  }

  return lines.join('\r\n')
}

async function createStoreZipBlob(
  entries: Record<string, Uint8Array>,
): Promise<Blob> {
  // Dynamic import keeps fflate out of the initial application bundle.
  const { zip } = await import('fflate')

  const zippedBytes = await new Promise<Uint8Array>((resolve, reject) => {
    zip(entries, { level: 0 }, (err, data) => {
      if (err) reject(err)
      else resolve(data)
    })
  })

  // Copy into a fresh ArrayBuffer-backed Uint8Array for strict BlobPart compatibility.
  return new Blob([new Uint8Array(zippedBytes)], { type: ZIP_MIME_TYPE })
}

function calcPercent(completed: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(100, Math.round((completed / total) * 100))
}

/**
 * Sequentially downloads and packages tree photos into separate STORE-mode (level 0)
 * ZIP archives of at most 100 photos each so RAM stays bounded for large exports.
 * Aborts remaining work cleanly when `options.signal` is triggered.
 */
export async function exportPhotosInZipBatches(
  records: readonly TreeRecord[],
  options: ExportPhotosInZipBatchesOptions = {},
): Promise<PhotoZipExportSummary> {
  const batchSize = options.batchSize ?? PHOTO_ZIP_BATCH_SIZE
  const concurrency = options.concurrency ?? DEFAULT_PHOTO_DOWNLOAD_CONCURRENCY
  const signal = options.signal

  const plan = planPhotoZipBatches(records, batchSize)
  const totalPlanned = plan.totalPlanned
  const totalBatches = plan.totalBatches

  if (totalPlanned === 0) {
    return {
      status: 'empty',
      totalPlanned: 0,
      totalBatches: 0,
      completedBatches: 0,
      succeededCount: 0,
      failedCount: 0,
      batches: [],
      failures: [],
    }
  }

  options.onProgress?.({
    phase: 'planning',
    totalPlanned,
    completedPhotos: 0,
    succeededCount: 0,
    failedCount: 0,
    currentBatch: 0,
    totalBatches,
    activeFilename: null,
    percent: 0,
  })

  const completedBatchSummaries: PhotoZipBatchSummary[] = []
  const allFailures: PhotoZipFailureEntry[] = []
  let succeededTotal = 0
  let failedTotal = 0

  for (const batch of plan.batches) {
    if (signal?.aborted) {
      options.onProgress?.({
        phase: 'cancelled',
        totalPlanned,
        completedPhotos: succeededTotal + failedTotal,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        currentBatch: batch.batchNumber,
        totalBatches,
        activeFilename: null,
        percent: calcPercent(succeededTotal + failedTotal, totalPlanned),
      })
      return {
        status: 'cancelled',
        totalPlanned,
        totalBatches,
        completedBatches: completedBatchSummaries.length,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        batches: completedBatchSummaries,
        failures: allFailures,
      }
    }

    const filenameByTreeId = new Map<string, string>(
      batch.items.map((item) => [item.treeId, item.zipFilename]),
    )

    options.onProgress?.({
      phase: 'downloading',
      totalPlanned,
      completedPhotos: succeededTotal + failedTotal,
      succeededCount: succeededTotal,
      failedCount: failedTotal,
      currentBatch: batch.batchNumber,
      totalBatches,
      activeFilename: batch.filename,
      percent: calcPercent(succeededTotal + failedTotal, totalPlanned),
    })

    const batchDownload = await downloadTreePhotosForExport(batch.items, {
      concurrency,
      signal,
      onProgress: (p) => {
        const doneSoFar = succeededTotal + failedTotal + p.completed
        options.onProgress?.({
          phase: signal?.aborted ? 'cancelling' : 'downloading',
          totalPlanned,
          completedPhotos: doneSoFar,
          succeededCount: succeededTotal + p.succeeded,
          failedCount: failedTotal + p.failed,
          currentBatch: batch.batchNumber,
          totalBatches,
          activeFilename: batch.filename,
          percent: calcPercent(doneSoFar, totalPlanned),
        })
      },
    })

    if (signal?.aborted) {
      // Do not build or download a partial ZIP once cancellation was requested.
      options.onProgress?.({
        phase: 'cancelled',
        totalPlanned,
        completedPhotos: succeededTotal + failedTotal,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        currentBatch: batch.batchNumber,
        totalBatches,
        activeFilename: null,
        percent: calcPercent(succeededTotal + failedTotal, totalPlanned),
      })
      return {
        status: 'cancelled',
        totalPlanned,
        totalBatches,
        completedBatches: completedBatchSummaries.length,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        batches: completedBatchSummaries,
        failures: allFailures,
      }
    }

    const zipEntries: Record<string, Uint8Array> = {}
    const batchFailures: PhotoZipFailureEntry[] = []

    for (const item of batchDownload.succeeded) {
      const zipFilename =
        filenameByTreeId.get(item.treeId) ??
        sanitizeZipEntryFilename(buildPhotoExportFilename(item.trackingCode, item.photoStoragePath))
      const bytes = new Uint8Array(await item.blob.arrayBuffer())
      zipEntries[zipFilename] = bytes
    }

    for (const failed of batchDownload.failed) {
      const zipFilename =
        filenameByTreeId.get(failed.treeId) ??
        sanitizeZipEntryFilename(
          buildPhotoExportFilename(failed.trackingCode, failed.photoStoragePath),
        )
      batchFailures.push({
        batchNumber: batch.batchNumber,
        trackingCode: failed.trackingCode,
        zipFilename,
        reason: failed.reason,
        errorMessage: failed.errorMessage,
      })
    }

    const hasManifest = batchFailures.length > 0
    if (hasManifest) {
      const { strToU8 } = await import('fflate')
      const manifestText = buildErrorManifestText(
        batch.batchNumber,
        totalBatches,
        batchFailures,
      )
      zipEntries[ERROR_MANIFEST_FILENAME] = strToU8(manifestText)
    }

    if (signal?.aborted) {
      options.onProgress?.({
        phase: 'cancelled',
        totalPlanned,
        completedPhotos: succeededTotal + failedTotal,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        currentBatch: batch.batchNumber,
        totalBatches,
        activeFilename: null,
        percent: calcPercent(succeededTotal + failedTotal, totalPlanned),
      })
      return {
        status: 'cancelled',
        totalPlanned,
        totalBatches,
        completedBatches: completedBatchSummaries.length,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        batches: completedBatchSummaries,
        failures: allFailures,
      }
    }

    const completedAfterBatch =
      succeededTotal + failedTotal + batchDownload.totalRequested

    options.onProgress?.({
      phase: 'zipping',
      totalPlanned,
      completedPhotos: completedAfterBatch,
      succeededCount: succeededTotal + batchDownload.succeededCount,
      failedCount: failedTotal + batchDownload.failedCount,
      currentBatch: batch.batchNumber,
      totalBatches,
      activeFilename: batch.filename,
      percent: calcPercent(completedAfterBatch, totalPlanned),
    })

    const zipBlob = await createStoreZipBlob(zipEntries)

    if (signal?.aborted) {
      options.onProgress?.({
        phase: 'cancelled',
        totalPlanned,
        completedPhotos: succeededTotal + failedTotal,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        currentBatch: batch.batchNumber,
        totalBatches,
        activeFilename: null,
        percent: calcPercent(succeededTotal + failedTotal, totalPlanned),
      })
      return {
        status: 'cancelled',
        totalPlanned,
        totalBatches,
        completedBatches: completedBatchSummaries.length,
        succeededCount: succeededTotal,
        failedCount: failedTotal,
        batches: completedBatchSummaries,
        failures: allFailures,
      }
    }

    const batchSummary: PhotoZipBatchSummary = {
      batchNumber: batch.batchNumber,
      filename: batch.filename,
      photoCount: batchDownload.succeededCount,
      failedCount: batchDownload.failedCount,
      hasManifest,
      sizeBytes: zipBlob.size,
    }

    options.onProgress?.({
      phase: 'saving',
      totalPlanned,
      completedPhotos: completedAfterBatch,
      succeededCount: succeededTotal + batchDownload.succeededCount,
      failedCount: failedTotal + batchDownload.failedCount,
      currentBatch: batch.batchNumber,
      totalBatches,
      activeFilename: batch.filename,
      percent: calcPercent(completedAfterBatch, totalPlanned),
    })

    if (options.onBatchReady) {
      await options.onBatchReady({ ...batchSummary, blob: zipBlob })
    }

    succeededTotal += batchDownload.succeededCount
    failedTotal += batchDownload.failedCount
    completedBatchSummaries.push(batchSummary)
    allFailures.push(...batchFailures)
  }

  options.onProgress?.({
    phase: 'completed',
    totalPlanned,
    completedPhotos: totalPlanned,
    succeededCount: succeededTotal,
    failedCount: failedTotal,
    currentBatch: totalBatches,
    totalBatches,
    activeFilename: null,
    percent: 100,
  })

  return {
    status: 'completed',
    totalPlanned,
    totalBatches,
    completedBatches: completedBatchSummaries.length,
    succeededCount: succeededTotal,
    failedCount: failedTotal,
    batches: completedBatchSummaries,
    failures: allFailures,
  }
}
