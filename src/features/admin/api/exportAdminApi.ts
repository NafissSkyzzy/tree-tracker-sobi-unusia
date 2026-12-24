import { requireSupabaseClient } from '@/lib/supabase'
import type { Database, TreeRecord, TreeStatus } from '@/types'

type TreeRow = Omit<
  Database['public']['Tables']['trees']['Row'],
  'client_request_id' | 'request_fingerprint'
>

export const EXPORT_PAGE_SIZE = 500
export const DEFAULT_PHOTO_DOWNLOAD_CONCURRENCY = 4
const MAX_PHOTO_DOWNLOAD_CONCURRENCY = 10
const MAX_EXPORT_PAGES = 1000
const TREE_PHOTOS_BUCKET = 'tree-photos'

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const PHOTO_PATH_PATTERN =
  /^submissions\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$/

// Explicit column projection matching public.trees (excludes any admin_profiles secrets).
// String literal preserves PostgREST TypeScript row inference.
const EXPORT_TREE_SELECT_COLUMNS =
  'id, tracking_code, full_name, nim, study_program, species_common_name, latitude, longitude, accuracy_meters, gps_captured_at, planted_at, photo_storage_path, notes, status, reviewed_by, reviewed_at, review_note, created_at, updated_at' as const

export interface ExportTreesFilter {
  status?: TreeStatus | 'all' | undefined
  studyProgram?: string | 'all' | undefined
  /** Inclusive lower bound on public.trees.planted_at (YYYY-MM-DD). */
  plantedFrom?: string | undefined
  /** Inclusive upper bound on public.trees.planted_at (YYYY-MM-DD). */
  plantedTo?: string | undefined
}

export interface ExportFetchProgress {
  pagesFetched: number
  rowsFetched: number
}

export interface FetchAllTreesOptions {
  onProgress?: ((progress: ExportFetchProgress) => void) | undefined
  signal?: AbortSignal | undefined
}

export interface ExportPhotoItemInput {
  treeId: string
  trackingCode: string
  photoStoragePath: string
}

export interface ExportPhotoDownloadSuccess {
  ok: true
  treeId: string
  trackingCode: string
  photoStoragePath: string
  blob: Blob
  sizeBytes: number
  contentType: string
}

export type ExportPhotoFailureReason =
  | 'invalid_path'
  | 'not_found'
  | 'download_failed'
  | 'aborted'

export interface ExportPhotoDownloadFailure {
  ok: false
  treeId: string
  trackingCode: string
  photoStoragePath: string
  reason: ExportPhotoFailureReason
  errorMessage: string
}

export type ExportPhotoDownloadResult =
  | ExportPhotoDownloadSuccess
  | ExportPhotoDownloadFailure

export interface ExportPhotoDownloadProgress {
  completed: number
  total: number
  succeeded: number
  failed: number
  currentTrackingCode: string
}

export interface ExportPhotoBatchResult {
  items: ExportPhotoDownloadResult[]
  succeeded: ExportPhotoDownloadSuccess[]
  failed: ExportPhotoDownloadFailure[]
  totalRequested: number
  succeededCount: number
  failedCount: number
}

export interface DownloadTreePhotosOptions {
  /** Number of concurrent Storage downloads (1 to 10, defaults to 4). */
  concurrency?: number | undefined
  onProgress?: ((progress: ExportPhotoDownloadProgress) => void) | undefined
  signal?: AbortSignal | undefined
}

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
}

function isValidIsoDate(dateStr: string): boolean {
  const match = ISO_DATE_PATTERN.exec(dateStr)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

function normalizeFilter(filter: ExportTreesFilter): {
  status: TreeStatus | null
  studyProgram: string | null
  plantedFrom: string | null
  plantedTo: string | null
} {
  let status: TreeStatus | null = null
  if (filter.status && filter.status !== 'all') {
    if (
      filter.status !== 'pending' &&
      filter.status !== 'verified' &&
      filter.status !== 'rejected'
    ) {
      throw new Error('Filter status tidak valid.')
    }
    status = filter.status
  }

  let studyProgram: string | null = null
  if (filter.studyProgram && filter.studyProgram !== 'all') {
    const trimmed = filter.studyProgram.trim()
    if (trimmed.length > 120) {
      throw new Error('Filter program studi terlalu panjang.')
    }
    if (trimmed.length > 0) {
      studyProgram = trimmed
    }
  }

  let plantedFrom: string | null = null
  if (filter.plantedFrom !== undefined && filter.plantedFrom.trim().length > 0) {
    const trimmed = filter.plantedFrom.trim()
    if (!isValidIsoDate(trimmed)) {
      throw new Error('Tanggal awal rentang tidak valid. Gunakan format YYYY-MM-DD.')
    }
    plantedFrom = trimmed
  }

  let plantedTo: string | null = null
  if (filter.plantedTo !== undefined && filter.plantedTo.trim().length > 0) {
    const trimmed = filter.plantedTo.trim()
    if (!isValidIsoDate(trimmed)) {
      throw new Error('Tanggal akhir rentang tidak valid. Gunakan format YYYY-MM-DD.')
    }
    plantedTo = trimmed
  }

  if (plantedFrom && plantedTo && plantedFrom > plantedTo) {
    throw new Error('Tanggal awal tidak boleh lebih besar dari tanggal akhir.')
  }

  return { status, studyProgram, plantedFrom, plantedTo }
}

function normalizeConcurrency(concurrency: number | undefined): number {
  const value = concurrency ?? DEFAULT_PHOTO_DOWNLOAD_CONCURRENCY
  if (
    !Number.isInteger(value) ||
    value < 1 ||
    value > MAX_PHOTO_DOWNLOAD_CONCURRENCY
  ) {
    throw new Error(
      `Batas concurrency unduhan foto harus bilangan bulat antara 1 dan ${MAX_PHOTO_DOWNLOAD_CONCURRENCY}.`,
    )
  }
  return value
}

function mapTreeRow(row: TreeRow): TreeRecord {
  return {
    id: row.id,
    trackingCode: row.tracking_code,
    fullName: row.full_name,
    nim: row.nim,
    studyProgram: row.study_program,
    speciesCommonName: row.species_common_name,
    coordinates: {
      latitude: row.latitude,
      longitude: row.longitude,
      accuracyMeters: row.accuracy_meters,
    },
    gpsCapturedAt: row.gps_captured_at,
    plantedAt: row.planted_at,
    photoStoragePath: row.photo_storage_path,
    notes: row.notes,
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return
  throw new DOMException('Proses export dibatalkan.', 'AbortError')
}

function extractStorageStatusCode(error: object): number | undefined {
  const candidate =
    'statusCode' in error
      ? error.statusCode
      : 'status' in error
        ? error.status
        : undefined
  if (typeof candidate === 'number' && Number.isFinite(candidate)) {
    return candidate
  }
  if (typeof candidate === 'string' && candidate.trim().length > 0) {
    const parsed = Number(candidate)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function isNotFoundStorageError(rawMessage: string, statusCode?: number): boolean {
  if (statusCode === 404) return true
  return /not\s*found|no\s*such\s*object|object\s*not\s*found|404/i.test(rawMessage)
}

/**
 * Fetches all matching rows from public.trees using deterministic 500-row .range() pagination.
 * Requires an authenticated admin session; RLS restricts SELECT on public.trees to public.is_admin().
 * Orders by created_at DESC, id DESC and deduplicates by id to guard against shifting pages.
 */
export async function fetchAllTreesForExport(
  filter: ExportTreesFilter = {},
  options: FetchAllTreesOptions = {},
): Promise<TreeRecord[]> {
  const normalized = normalizeFilter(filter)
  const client = requireSupabaseClient()

  const records: TreeRecord[] = []
  const seenIds = new Set<string>()

  for (let pageIndex = 0; pageIndex < MAX_EXPORT_PAGES; pageIndex += 1) {
    throwIfAborted(options.signal)

    const rangeFrom = pageIndex * EXPORT_PAGE_SIZE
    const rangeTo = rangeFrom + EXPORT_PAGE_SIZE - 1

    let query = client
      .from('trees')
      .select(EXPORT_TREE_SELECT_COLUMNS)

    if (normalized.status) {
      query = query.eq('status', normalized.status)
    }
    if (normalized.studyProgram) {
      query = query.eq('study_program', normalized.studyProgram)
    }
    if (normalized.plantedFrom) {
      query = query.gte('planted_at', normalized.plantedFrom)
    }
    if (normalized.plantedTo) {
      query = query.lte('planted_at', normalized.plantedTo)
    }

    const { data, error } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(rangeFrom, rangeTo)

    if (error) {
      throw new Error(
        `Gagal memuat halaman ${pageIndex + 1} data export: ${sanitizeErrorMessage(error.message)}`,
      )
    }

    const pageRows = data ?? []
    for (const row of pageRows) {
      if (seenIds.has(row.id)) continue
      seenIds.add(row.id)
      records.push(mapTreeRow(row))
    }

    options.onProgress?.({
      pagesFetched: pageIndex + 1,
      rowsFetched: records.length,
    })

    if (pageRows.length < EXPORT_PAGE_SIZE) {
      return records
    }
  }

  throw new Error(
    `Jumlah data export melebihi batas aman ${MAX_EXPORT_PAGES * EXPORT_PAGE_SIZE} baris. Persempit rentang filter.`,
  )
}

/**
 * Downloads a single photo blob from the private `tree-photos` bucket using the active admin session.
 * Does not generate signed URLs and never lists bucket contents.
 */
export async function downloadTreePhoto(photoStoragePath: string): Promise<Blob> {
  const trimmedPath = photoStoragePath.trim()
  if (!PHOTO_PATH_PATTERN.test(trimmedPath)) {
    throw new Error('Format path foto Storage tidak valid.')
  }

  const client = requireSupabaseClient()
  const { data, error } = await client.storage
    .from(TREE_PHOTOS_BUCKET)
    .download(trimmedPath)

  if (error) {
    throw new Error(`Gagal mengunduh foto: ${sanitizeErrorMessage(error.message)}`)
  }

  if (!data || data.size <= 0) {
    throw new Error('File foto yang diunduh kosong atau tidak tersedia.')
  }

  return data
}

/**
 * Downloads photos strictly for the provided tree records from private bucket `tree-photos`
 * with bounded concurrency. Missing or failed photos are collected in `failed` without
 * aborting the remaining downloads.
 */
export async function downloadTreePhotosForExport(
  items: readonly ExportPhotoItemInput[],
  options: DownloadTreePhotosOptions = {},
): Promise<ExportPhotoBatchResult> {
  const concurrency = normalizeConcurrency(options.concurrency)
  const total = items.length

  if (total === 0) {
    return {
      items: [],
      succeeded: [],
      failed: [],
      totalRequested: 0,
      succeededCount: 0,
      failedCount: 0,
    }
  }

  const client = requireSupabaseClient()
  const results = new Array<ExportPhotoDownloadResult>(total)

  let nextIndex = 0
  let completed = 0
  let succeededCount = 0
  let failedCount = 0

  async function processItem(item: ExportPhotoItemInput): Promise<ExportPhotoDownloadResult> {
    if (options.signal?.aborted) {
      return {
        ok: false,
        treeId: item.treeId,
        trackingCode: item.trackingCode,
        photoStoragePath: item.photoStoragePath,
        reason: 'aborted',
        errorMessage: 'Unduhan foto dibatalkan.',
      }
    }

    const trimmedPath = item.photoStoragePath.trim()
    if (!PHOTO_PATH_PATTERN.test(trimmedPath)) {
      return {
        ok: false,
        treeId: item.treeId,
        trackingCode: item.trackingCode,
        photoStoragePath: item.photoStoragePath,
        reason: 'invalid_path',
        errorMessage: 'Format path foto Storage tidak valid.',
      }
    }

    try {
      const { data, error } = await client.storage
        .from(TREE_PHOTOS_BUCKET)
        .download(trimmedPath)

      if (error) {
        const rawMessage = error.message || 'Unduhan foto gagal.'
        const statusCode = extractStorageStatusCode(error)
        const notFound = isNotFoundStorageError(rawMessage, statusCode)

        return {
          ok: false,
          treeId: item.treeId,
          trackingCode: item.trackingCode,
          photoStoragePath: trimmedPath,
          reason: notFound ? 'not_found' : 'download_failed',
          errorMessage: notFound
            ? 'Foto tidak ditemukan di penyimpanan.'
            : `Gagal mengunduh foto: ${sanitizeErrorMessage(rawMessage)}`,
        }
      }

      if (!data || data.size <= 0) {
        return {
          ok: false,
          treeId: item.treeId,
          trackingCode: item.trackingCode,
          photoStoragePath: trimmedPath,
          reason: 'not_found',
          errorMessage: 'File foto tidak tersedia atau kosong.',
        }
      }

      return {
        ok: true,
        treeId: item.treeId,
        trackingCode: item.trackingCode,
        photoStoragePath: trimmedPath,
        blob: data,
        sizeBytes: data.size,
        contentType: data.type || 'application/octet-stream',
      }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err)
      return {
        ok: false,
        treeId: item.treeId,
        trackingCode: item.trackingCode,
        photoStoragePath: trimmedPath,
        reason: 'download_failed',
        errorMessage: `Gagal mengunduh foto: ${sanitizeErrorMessage(rawMessage)}`,
      }
    }
  }

  async function worker(): Promise<void> {
    while (true) {
      const index = nextIndex
      nextIndex += 1
      if (index >= total) return

      const item = items[index]
      if (!item) continue

      const outcome = await processItem(item)
      results[index] = outcome
      completed += 1
      if (outcome.ok) {
        succeededCount += 1
      } else {
        failedCount += 1
      }

      options.onProgress?.({
        completed,
        total,
        succeeded: succeededCount,
        failed: failedCount,
        currentTrackingCode: item.trackingCode,
      })
    }
  }

  const workerCount = Math.min(concurrency, total)
  const workers: Promise<void>[] = []
  for (let i = 0; i < workerCount; i += 1) {
    workers.push(worker())
  }
  await Promise.all(workers)

  const succeeded: ExportPhotoDownloadSuccess[] = []
  const failed: ExportPhotoDownloadFailure[] = []
  for (const item of results) {
    if (item.ok) succeeded.push(item)
    else failed.push(item)
  }

  return {
    items: results,
    succeeded,
    failed,
    totalRequested: total,
    succeededCount: succeeded.length,
    failedCount: failed.length,
  }
}
