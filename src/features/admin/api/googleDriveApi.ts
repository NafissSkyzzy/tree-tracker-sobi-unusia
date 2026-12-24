import { downloadTreePhoto } from '@/features/admin/api/exportAdminApi'
import { buildPhotoExportFilename } from '@/features/admin/utils/exportSpreadsheet'
import { getGoogleDriveToken } from '@/features/admin/utils/googleDriveAuth'
import type { TreeRecord } from '@/types'

export const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files'
export const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files'
export const DRIVE_FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder'

export const TREE_TRACKER_ROOT_FOLDER_NAME = 'Tree Tracker'
export const TREE_TRACKER_DATA_SUBFOLDER_NAME = 'Data'
export const TREE_TRACKER_PHOTO_SUBFOLDER_NAME = 'Foto'

export const TREE_TRACKER_APP_SOURCE = 'tree-tracker'
export const TREE_TRACKER_SCHEMA_VERSION = '1'
export const TREE_TRACKER_ROOT_FOLDER_TYPE = 'export-root'
export const TREE_TRACKER_DATA_FOLDER_TYPE = 'data'
export const TREE_TRACKER_PHOTOS_FOLDER_TYPE = 'photos'

export const ASSET_TYPE_EXPORT_DATA = 'export-data'
export const ASSET_TYPE_TREE_PHOTO = 'tree-photo'

export const DEFAULT_PHOTO_UPLOAD_CONCURRENCY = 3
export const MIN_PHOTO_UPLOAD_CONCURRENCY = 1
export const MAX_PHOTO_UPLOAD_CONCURRENCY = 5

export const RESUMABLE_UPLOAD_THRESHOLD_BYTES = 5 * 1024 * 1024 // 5 MiB
export const RESUMABLE_CHUNK_ALIGNMENT_BYTES = 256 * 1024 // 256 KiB per Drive v3 spec
export const DEFAULT_RESUMABLE_CHUNK_BYTES = 8 * 1024 * 1024 // 8 MiB (32 x 256 KiB)

const MAX_LIST_PAGES = 100
const LIST_FIELDS =
  'files(id,name,mimeType,size,parents,createdTime,modifiedTime,webViewLink,appProperties),nextPageToken'
const FILE_FIELDS =
  'id,name,mimeType,size,parents,createdTime,modifiedTime,webViewLink,appProperties'

const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const PHOTO_EXT_TO_MIME: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

export type TreeTrackerFolderType =
  | typeof TREE_TRACKER_ROOT_FOLDER_TYPE
  | typeof TREE_TRACKER_DATA_FOLDER_TYPE
  | typeof TREE_TRACKER_PHOTOS_FOLDER_TYPE

export type ExportDataFormat = 'xlsx' | 'csv'

export type GoogleDriveApiErrorCode =
  | 'auth_required'
  | 'token_expired'
  | 'permission_denied'
  | 'not_found'
  | 'duplicate_file'
  | 'duplicate_folder'
  | 'rate_limited'
  | 'network_error'
  | 'upload_aborted'
  | 'upload_session_expired'
  | 'api_error'

export interface GoogleDriveFile {
  id: string
  name: string
  mimeType: string
  sizeBytes: number | null
  parents: readonly string[]
  createdTime: string | null
  modifiedTime: string | null
  webViewLink: string | null
  appProperties: Readonly<Record<string, string>>
}

export interface GoogleDriveFolder extends GoogleDriveFile {
  mimeType: typeof DRIVE_FOLDER_MIME_TYPE
}

export interface GoogleDriveUploadResult {
  action: 'created' | 'updated' | 'skipped'
  file: GoogleDriveFile
}

export type FindTreeTrackerFolderResult =
  | { status: 'found'; folder: GoogleDriveFolder; folders: readonly GoogleDriveFolder[] }
  | { status: 'not_found'; folder: null; folders: readonly [] }
  | { status: 'multiple'; folder: null; folders: readonly GoogleDriveFolder[] }

export interface TreeTrackerSubfoldersLookup {
  data: FindTreeTrackerFolderResult
  photos: FindTreeTrackerFolderResult
}

export interface TreeTrackerSubfolders {
  data: GoogleDriveFolder
  photos: GoogleDriveFolder
}

export interface DriveRequestOptions {
  signal?: AbortSignal | undefined
}

export interface CreateTreeTrackerFolderOptions extends DriveRequestOptions {
  name?: string | undefined
}

export interface UploadDriveMultipartInput extends DriveRequestOptions {
  blob: Blob
  filename: string
  mimeType: string
  parentFolderId?: string | undefined
  appProperties?: Readonly<Record<string, string>> | undefined
  /** Provide an existing Drive file ID to update content/metadata in place via PATCH. */
  existingFileId?: string | undefined
}

export interface UploadExportDataToDriveInput extends DriveRequestOptions {
  blob: Blob
  filename: string
  mimeType: string
  exportType: ExportDataFormat
  parentFolderId: string
  /** Stable export identity to update in place without creating duplicates (defaults to sanitized filename). */
  exportKey?: string | undefined
  onProgress?: ((progress: UploadDriveProgress) => void) | undefined
}

export interface UploadDriveProgress {
  uploadedBytes: number
  totalBytes: number
  percent: number
}

/** Opaque handle referencing an in-memory resumable session URI (URI itself is never exposed). */
export interface ResumableUploadSession {
  readonly id: string
  readonly filename: string
  readonly mimeType: string
  readonly totalBytes: number
  readonly parentFolderId: string | null
  readonly existingFileId: string | null
}

export type ResumableUploadStatusResult =
  | { status: 'incomplete'; uploadedBytes: number }
  | { status: 'complete'; file: GoogleDriveFile }

export interface UploadDriveResumableInput extends DriveRequestOptions {
  blob: Blob
  filename: string
  mimeType: string
  parentFolderId?: string | undefined
  appProperties?: Readonly<Record<string, string>> | undefined
  /** Provide an existing Drive file ID to update content in place via PATCH resumable session. */
  existingFileId?: string | undefined
  chunkSizeBytes?: number | undefined
  onProgress?: ((progress: UploadDriveProgress) => void) | undefined
  /** Pass handle from a recoverable error to query status and resume from the next byte. */
  resumeSession?: ResumableUploadSession | undefined
}

export interface DrivePhotoBackupItem {
  treeId: string
  trackingCode: string
  photoStoragePath: string
}

export type PhotoBackupFailureReason =
  | 'download_failed'
  | 'invalid_photo'
  | 'conflict'
  | 'duplicate_file'
  | 'token_expired'
  | 'permission_denied'
  | 'rate_limited'
  | 'network_error'
  | 'upload_aborted'
  | 'api_error'

export interface PhotoBackupFailure {
  treeId: string
  trackingCode: string
  filename: string
  reason: PhotoBackupFailureReason
  errorMessage: string
}

export interface PhotoBackupProgress {
  total: number
  processed: number
  uploadedCount: number
  updatedCount: number
  skippedCount: number
  failedCount: number
  currentFilename: string | null
  currentFilePercent: number | null
  percent: number
}

export interface PhotoBackupSummary {
  status: 'empty' | 'completed' | 'cancelled'
  total: number
  uploadedCount: number
  updatedCount: number
  skippedCount: number
  failedCount: number
  uploaded: GoogleDriveUploadResult[]
  failed: PhotoBackupFailure[]
}

export interface UploadTreePhotosToDriveOptions extends DriveRequestOptions {
  photoFolderId: string
  /** Number of concurrent photo download+upload slots (1 to 5, defaults to 3). */
  concurrency?: number | undefined
  /** Automatic retries for transient failures (0 to 3, defaults to 1). */
  maxRetries?: number | undefined
  onProgress?: ((progress: PhotoBackupProgress) => void) | undefined
}

export class GoogleDriveApiError extends Error {
  readonly code: GoogleDriveApiErrorCode
  readonly status?: number | undefined
  readonly matches?: readonly GoogleDriveFile[] | undefined
  readonly resumableSession?: ResumableUploadSession | undefined

  constructor(
    code: GoogleDriveApiErrorCode,
    message: string,
    options?: {
      status?: number | undefined
      matches?: readonly GoogleDriveFile[] | undefined
      resumableSession?: ResumableUploadSession | undefined
    },
  ) {
    super(message)
    this.name = 'GoogleDriveApiError'
    this.code = code
    this.status = options?.status
    this.matches = options?.matches
    this.resumableSession = options?.resumableSession
  }
}

let sawValidSession = false
const resumableSessionUris = new WeakMap<ResumableUploadSession, string>()

function sanitizeDriveErrorText(
  raw: string,
  extraSecrets: readonly string[] = [],
): string {
  let text = raw
  for (const secret of extraSecrets) {
    if (secret && secret.length >= 6) {
      text = text.replaceAll(secret, '[redacted]')
    }
  }
  return text
    .replace(/https?:\/\/[^\s)"']+/gi, '[url]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]')
    .replace(/ya29\.[A-Za-z0-9._~-]+/g, '[token]')
    .replace(/GOCSPX-[A-Za-z0-9_-]+/g, '[secret]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/upload_id=[A-Za-z0-9._~-]+/gi, 'upload_id=[redacted]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
}

function requireAccessToken(): string {
  const token = getGoogleDriveToken()
  if (!token) {
    throw new GoogleDriveApiError(
      sawValidSession ? 'token_expired' : 'auth_required',
      sawValidSession
        ? 'Sesi Google Drive telah berakhir. Hubungkan ulang Google Drive untuk melanjutkan.'
        : 'Google Drive belum terhubung. Silakan hubungkan akun terlebih dahulu.',
    )
  }
  sawValidSession = true
  return token
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return
  throw new GoogleDriveApiError('upload_aborted', 'Proses Google Drive dibatalkan.')
}

function escapeDriveQueryValue(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
}

function sanitizeFilename(rawName: string): string {
  const cleaned = rawName.replace(/[\r\n\0]+/g, ' ').trim()
  if (cleaned.length === 0) {
    throw new GoogleDriveApiError('api_error', 'Nama file Google Drive wajib diisi.')
  }
  return cleaned
}

function extractDriveApiErrorMessage(bodyText: string): string {
  if (!bodyText) return ''
  try {
    const parsed: unknown = JSON.parse(bodyText)
    if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
      const errField = parsed.error
      if (typeof errField === 'string') return errField
      if (
        typeof errField === 'object' &&
        errField !== null &&
        'message' in errField &&
        typeof errField.message === 'string'
      ) {
        return errField.message
      }
    }
  } catch {
    // Non-JSON error body; fall through to sanitized snippet.
  }
  return bodyText.slice(0, 240)
}

function mapHttpStatusToError(
  status: number,
  bodyText: string,
  extraSecrets: readonly string[] = [],
  options?: {
    resumableSession?: ResumableUploadSession | undefined
    isResumableUpload?: boolean | undefined
  },
): GoogleDriveApiError {
  const detail = sanitizeDriveErrorText(extractDriveApiErrorMessage(bodyText), extraSecrets)
  const suffix = detail ? ` (${detail})` : ''
  const sessionOpt = options?.resumableSession

  if (status === 401) {
    return new GoogleDriveApiError(
      'token_expired',
      'Sesi Google Drive telah berakhir. Hubungkan ulang untuk melanjutkan.',
      { status, resumableSession: sessionOpt },
    )
  }
  if (status === 403) {
    return new GoogleDriveApiError(
      'permission_denied',
      `Izin akses Google Drive ditolak${suffix}`,
      { status },
    )
  }
  if (options?.isResumableUpload && (status === 404 || status === 410)) {
    return new GoogleDriveApiError(
      'upload_session_expired',
      'Sesi unggah resumable Google Drive sudah tidak valid atau kedaluwarsa. Mulai ulang unggahan.',
      { status },
    )
  }
  if (status === 404) {
    return new GoogleDriveApiError(
      'not_found',
      `Folder atau file Google Drive tidak ditemukan${suffix}`,
      { status },
    )
  }
  if (status === 409) {
    return new GoogleDriveApiError(
      'duplicate_file',
      `Konflik atau duplikasi file pada Google Drive${suffix}`,
      { status },
    )
  }
  if (status === 429) {
    return new GoogleDriveApiError(
      'rate_limited',
      'Batas permintaan Google Drive tercapai sementara. Coba lagi beberapa saat lagi.',
      { status, resumableSession: sessionOpt },
    )
  }
  return new GoogleDriveApiError(
    'api_error',
    `Permintaan Google Drive gagal (HTTP ${status})${suffix}`,
    { status, resumableSession: status >= 500 ? sessionOpt : undefined },
  )
}

function parseDriveFile(raw: unknown): GoogleDriveFile | null {
  if (typeof raw !== 'object' || raw === null) return null
  const record = raw as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.name !== 'string') return null
  if (typeof record.mimeType !== 'string') return null

  let sizeBytes: number | null = null
  if (typeof record.size === 'string' && record.size.trim().length > 0) {
    const parsed = Number(record.size)
    if (Number.isFinite(parsed) && parsed >= 0) sizeBytes = parsed
  } else if (typeof record.size === 'number' && Number.isFinite(record.size) && record.size >= 0) {
    sizeBytes = record.size
  }

  const parents = Array.isArray(record.parents)
    ? record.parents.filter((item): item is string => typeof item === 'string')
    : []

  const appProperties: Record<string, string> = {}
  if (typeof record.appProperties === 'object' && record.appProperties !== null) {
    for (const [key, value] of Object.entries(record.appProperties)) {
      if (typeof value === 'string') {
        appProperties[key] = value
      }
    }
  }

  return {
    id: record.id,
    name: record.name,
    mimeType: record.mimeType,
    sizeBytes,
    parents,
    createdTime: typeof record.createdTime === 'string' ? record.createdTime : null,
    modifiedTime: typeof record.modifiedTime === 'string' ? record.modifiedTime : null,
    webViewLink: typeof record.webViewLink === 'string' ? record.webViewLink : null,
    appProperties,
  }
}

function asDriveFolder(file: GoogleDriveFile | null): GoogleDriveFolder | null {
  if (!file || file.mimeType !== DRIVE_FOLDER_MIME_TYPE) return null
  return file as GoogleDriveFolder
}

function requireDriveFileResponse(raw: unknown): GoogleDriveFile {
  const file = parseDriveFile(raw)
  if (!file) {
    throw new GoogleDriveApiError(
      'api_error',
      'Respons file Google Drive tidak valid.',
    )
  }
  return file
}

async function listDriveFilesByQuery(
  queryString: string,
  options: DriveRequestOptions = {},
): Promise<GoogleDriveFile[]> {
  const token = requireAccessToken()
  const files: GoogleDriveFile[] = []
  const seenIds = new Set<string>()
  let pageToken: string | null = null

  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    throwIfAborted(options.signal)

    const url = new URL(DRIVE_FILES_ENDPOINT)
    url.searchParams.set('q', queryString)
    url.searchParams.set('fields', LIST_FIELDS)
    url.searchParams.set('pageSize', '100')
    url.searchParams.set('orderBy', 'createdTime asc')
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken)
    }

    let response: Response
    try {
      response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        ...(options.signal ? { signal: options.signal } : {}),
      })
    } catch (error) {
      if (isAbortError(error) || options.signal?.aborted) {
        throw new GoogleDriveApiError('upload_aborted', 'Permintaan daftar Google Drive dibatalkan.')
      }
      const raw = error instanceof Error ? error.message : String(error)
      throw new GoogleDriveApiError(
        'network_error',
        `Gagal menghubungi Google Drive: ${sanitizeDriveErrorText(raw, [token])}`,
      )
    }

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '')
      throw mapHttpStatusToError(response.status, bodyText, [token])
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new GoogleDriveApiError(
        'api_error',
        'Respons daftar Google Drive tidak dapat dibaca.',
      )
    }

    if (typeof payload !== 'object' || payload === null) {
      throw new GoogleDriveApiError(
        'api_error',
        'Format respons daftar Google Drive tidak valid.',
      )
    }

    const record = payload as Record<string, unknown>
    const rawFiles = Array.isArray(record.files) ? record.files : []
    for (const rawFile of rawFiles) {
      const file = parseDriveFile(rawFile)
      if (!file || seenIds.has(file.id)) continue
      seenIds.add(file.id)
      files.push(file)
    }

    const nextToken =
      typeof record.nextPageToken === 'string' && record.nextPageToken.trim().length > 0
        ? record.nextPageToken.trim()
        : null
    if (!nextToken) {
      return files
    }
    pageToken = nextToken
  }

  throw new GoogleDriveApiError(
    'api_error',
    'Jumlah halaman daftar Google Drive melebihi batas aman.',
  )
}

async function listFoldersByAppType(
  folderType: TreeTrackerFolderType,
  parentFolderId: string | null,
  options: DriveRequestOptions = {},
): Promise<GoogleDriveFolder[]> {
  const qParts = [
    `mimeType = '${DRIVE_FOLDER_MIME_TYPE}'`,
    'trashed = false',
    `appProperties has { key='source' and value='${TREE_TRACKER_APP_SOURCE}' }`,
    `appProperties has { key='folderType' and value='${folderType}' }`,
  ]
  if (parentFolderId) {
    qParts.push(`'${escapeDriveQueryValue(parentFolderId)}' in parents`)
  }

  const allFiles = await listDriveFilesByQuery(qParts.join(' and '), options)
  const folders: GoogleDriveFolder[] = []

  for (const file of allFiles) {
    const folder = asDriveFolder(file)
    if (!folder) continue
    if (
      folder.appProperties.source !== TREE_TRACKER_APP_SOURCE ||
      folder.appProperties.folderType !== folderType
    ) {
      continue
    }
    if (parentFolderId && folder.parents.length > 0 && !folder.parents.includes(parentFolderId)) {
      continue
    }
    folders.push(folder)
  }

  return folders
}

function toFindFolderResult(folders: readonly GoogleDriveFolder[]): FindTreeTrackerFolderResult {
  if (folders.length === 0) {
    return { status: 'not_found', folder: null, folders: [] }
  }
  if (folders.length === 1 && folders[0]) {
    return { status: 'found', folder: folders[0], folders }
  }
  return { status: 'multiple', folder: null, folders }
}

async function createAppFolder(
  name: string,
  folderType: TreeTrackerFolderType,
  parentFolderId: string | null,
  options: DriveRequestOptions = {},
): Promise<GoogleDriveFolder> {
  const token = requireAccessToken()
  throwIfAborted(options.signal)

  const url = new URL(DRIVE_FILES_ENDPOINT)
  url.searchParams.set('fields', FILE_FIELDS)

  const metadata: Record<string, unknown> = {
    name: sanitizeFilename(name),
    mimeType: DRIVE_FOLDER_MIME_TYPE,
    appProperties: {
      source: TREE_TRACKER_APP_SOURCE,
      folderType,
      schemaVersion: TREE_TRACKER_SCHEMA_VERSION,
    },
  }
  if (parentFolderId) {
    metadata.parents = [parentFolderId]
  }

  let response: Response
  try {
    response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(metadata),
      ...(options.signal ? { signal: options.signal } : {}),
    })
  } catch (error) {
    if (isAbortError(error) || options.signal?.aborted) {
      throw new GoogleDriveApiError('upload_aborted', 'Pembuatan folder Google Drive dibatalkan.')
    }
    const raw = error instanceof Error ? error.message : String(error)
    throw new GoogleDriveApiError(
      'network_error',
      `Gagal membuat folder Google Drive: ${sanitizeDriveErrorText(raw, [token])}`,
    )
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    throw mapHttpStatusToError(response.status, bodyText, [token])
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new GoogleDriveApiError(
      'api_error',
      'Respons pembuatan folder Google Drive tidak dapat dibaca.',
    )
  }

  const folder = asDriveFolder(parseDriveFile(payload))
  if (!folder) {
    throw new GoogleDriveApiError(
      'api_error',
      'Respons pembuatan folder Google Drive tidak valid.',
    )
  }

  return folder
}

/**
 * Lists strictly Tree Tracker root export folders (`appProperties.source=tree-tracker`, `folderType=export-root`).
 */
export async function listTreeTrackerFolders(
  options: DriveRequestOptions = {},
): Promise<GoogleDriveFolder[]> {
  return await listFoldersByAppType(TREE_TRACKER_ROOT_FOLDER_TYPE, null, options)
}

/**
 * Finds existing Tree Tracker root export folder(s) without picking arbitrarily on duplicates.
 */
export async function findTreeTrackerFolder(
  options: DriveRequestOptions = {},
): Promise<FindTreeTrackerFolderResult> {
  return toFindFolderResult(await listTreeTrackerFolders(options))
}

/**
 * Reuses a single existing Tree Tracker root folder or creates a new private root folder.
 * Throws `duplicate_folder` when multiple matching root folders already exist.
 */
export async function createTreeTrackerFolder(
  options: CreateTreeTrackerFolderOptions = {},
): Promise<GoogleDriveFolder> {
  const existing = await findTreeTrackerFolder(options)
  if (existing.status === 'found') {
    return existing.folder
  }
  if (existing.status === 'multiple') {
    throw new GoogleDriveApiError(
      'duplicate_folder',
      `Ditemukan ${existing.folders.length} folder Tree Tracker. Pilih salah satu folder tujuan.`,
      { matches: existing.folders },
    )
  }

  const name = options.name?.trim() || TREE_TRACKER_ROOT_FOLDER_NAME
  return await createAppFolder(name, TREE_TRACKER_ROOT_FOLDER_TYPE, null, options)
}

/**
 * Finds existing `Data` (`folderType=data`) and `Foto` (`folderType=photos`) subfolders inside the root folder.
 */
export async function findTreeTrackerSubfolders(
  rootFolderId: string,
  options: DriveRequestOptions = {},
): Promise<TreeTrackerSubfoldersLookup> {
  const trimmedRoot = rootFolderId.trim()
  if (trimmedRoot.length === 0) {
    throw new GoogleDriveApiError('api_error', 'ID folder root Tree Tracker wajib diisi.')
  }

  const [dataFolders, photoFolders] = await Promise.all([
    listFoldersByAppType(TREE_TRACKER_DATA_FOLDER_TYPE, trimmedRoot, options),
    listFoldersByAppType(TREE_TRACKER_PHOTOS_FOLDER_TYPE, trimmedRoot, options),
  ])

  return {
    data: toFindFolderResult(dataFolders),
    photos: toFindFolderResult(photoFolders),
  }
}

/**
 * Reuses or creates private `Data` and `Foto` subfolders inside the given Tree Tracker root folder.
 * Throws `duplicate_folder` if multiple matching `Data` or `Foto` subfolders already exist.
 */
export async function createTreeTrackerSubfolders(
  rootFolderId: string,
  options: DriveRequestOptions = {},
): Promise<TreeTrackerSubfolders> {
  const trimmedRoot = rootFolderId.trim()
  if (trimmedRoot.length === 0) {
    throw new GoogleDriveApiError('api_error', 'ID folder root Tree Tracker wajib diisi.')
  }

  const existing = await findTreeTrackerSubfolders(trimmedRoot, options)

  let dataFolder: GoogleDriveFolder
  if (existing.data.status === 'found') {
    dataFolder = existing.data.folder
  } else if (existing.data.status === 'multiple') {
    throw new GoogleDriveApiError(
      'duplicate_folder',
      `Ditemukan ${existing.data.folders.length} subfolder Data di dalam folder Tree Tracker.`,
      { matches: existing.data.folders },
    )
  } else {
    dataFolder = await createAppFolder(
      TREE_TRACKER_DATA_SUBFOLDER_NAME,
      TREE_TRACKER_DATA_FOLDER_TYPE,
      trimmedRoot,
      options,
    )
  }

  let photosFolder: GoogleDriveFolder
  if (existing.photos.status === 'found') {
    photosFolder = existing.photos.folder
  } else if (existing.photos.status === 'multiple') {
    throw new GoogleDriveApiError(
      'duplicate_folder',
      `Ditemukan ${existing.photos.folders.length} subfolder Foto di dalam folder Tree Tracker.`,
      { matches: existing.photos.folders },
    )
  } else {
    photosFolder = await createAppFolder(
      TREE_TRACKER_PHOTO_SUBFOLDER_NAME,
      TREE_TRACKER_PHOTOS_FOLDER_TYPE,
      trimmedRoot,
      options,
    )
  }

  return {
    data: dataFolder,
    photos: photosFolder,
  }
}

/**
 * Uploads or updates a file using Google Drive API v3 `multipart/related`.
 * On updates (`existingFileId`), omits `parents` because PATCH updates use query params if moved.
 */
export async function uploadDriveMultipart(
  input: UploadDriveMultipartInput,
): Promise<GoogleDriveFile> {
  const token = requireAccessToken()
  throwIfAborted(input.signal)

  const filename = sanitizeFilename(input.filename)
  const mimeType = input.mimeType.trim()
  if (mimeType.length === 0) {
    throw new GoogleDriveApiError('api_error', 'MIME type file wajib diisi.')
  }

  const isUpdate = Boolean(input.existingFileId && input.existingFileId.trim().length > 0)
  const metadata: Record<string, unknown> = {
    name: filename,
    mimeType,
  }
  if (!isUpdate && input.parentFolderId && input.parentFolderId.trim().length > 0) {
    metadata.parents = [input.parentFolderId.trim()]
  }
  if (input.appProperties && Object.keys(input.appProperties).length > 0) {
    metadata.appProperties = { ...input.appProperties }
  }

  const boundary = `tt_boundary_${crypto.randomUUID().replaceAll('-', '')}`
  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
      `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      input.blob,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  )

  const endpoint = isUpdate
    ? `${DRIVE_UPLOAD_ENDPOINT}/${encodeURIComponent(input.existingFileId!.trim())}`
    : DRIVE_UPLOAD_ENDPOINT
  const url = new URL(endpoint)
  url.searchParams.set('uploadType', 'multipart')
  url.searchParams.set('fields', FILE_FIELDS)

  let response: Response
  try {
    response = await fetch(url.toString(), {
      method: isUpdate ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
      ...(input.signal ? { signal: input.signal } : {}),
    })
  } catch (error) {
    if (isAbortError(error) || input.signal?.aborted) {
      throw new GoogleDriveApiError('upload_aborted', 'Unggahan file ke Google Drive dibatalkan.')
    }
    const raw = error instanceof Error ? error.message : String(error)
    throw new GoogleDriveApiError(
      'network_error',
      `Gagal mengunggah file ke Google Drive: ${sanitizeDriveErrorText(raw, [token])}`,
    )
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    throw mapHttpStatusToError(response.status, bodyText, [token])
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new GoogleDriveApiError(
      'api_error',
      'Respons unggahan Google Drive tidak dapat dibaca.',
    )
  }

  return requireDriveFileResponse(payload)
}

function normalizeChunkSize(chunkSizeBytes: number | undefined): number {
  const value = chunkSizeBytes ?? DEFAULT_RESUMABLE_CHUNK_BYTES
  if (
    !Number.isInteger(value) ||
    value < RESUMABLE_CHUNK_ALIGNMENT_BYTES ||
    value % RESUMABLE_CHUNK_ALIGNMENT_BYTES !== 0
  ) {
    throw new GoogleDriveApiError(
      'api_error',
      `Ukuran chunk resumable harus bilangan bulat kelipatan ${RESUMABLE_CHUNK_ALIGNMENT_BYTES} byte.`,
    )
  }
  return value
}

function parseRangeNextOffset(rangeHeader: string | null): number {
  if (!rangeHeader) return 0
  const match = /bytes=\d+-(\d+)/i.exec(rangeHeader.trim())
  if (!match) return 0
  const lastReceived = Number(match[1])
  if (!Number.isFinite(lastReceived) || lastReceived < 0) return 0
  return lastReceived + 1
}

function sendXhrPut(params: {
  url: string
  body: Blob | null
  headers: Record<string, string>
  signal?: AbortSignal | undefined
  onUploadProgress?: ((loaded: number) => void) | undefined
}): Promise<{
  status: number
  responseText: string
  rangeHeader: string | null
}> {
  return new Promise((resolve, reject) => {
    if (params.signal?.aborted) {
      reject(new GoogleDriveApiError('upload_aborted', 'Unggahan file dibatalkan.'))
      return
    }

    const xhr = new XMLHttpRequest()
    let settled = false

    const cleanup = () => {
      if (params.signal) {
        params.signal.removeEventListener('abort', handleAbort)
      }
    }

    const handleAbort = () => {
      xhr.abort()
    }

    xhr.open('PUT', params.url, true)
    for (const [header, value] of Object.entries(params.headers)) {
      xhr.setRequestHeader(header, value)
    }

    if (params.onUploadProgress && xhr.upload) {
      xhr.upload.onprogress = (event: ProgressEvent) => {
        if (event.lengthComputable || event.loaded > 0) {
          params.onUploadProgress?.(event.loaded)
        }
      }
    }

    xhr.onload = () => {
      if (settled) return
      settled = true
      cleanup()
      resolve({
        status: xhr.status,
        responseText: xhr.responseText || '',
        rangeHeader: xhr.getResponseHeader('Range'),
      })
    }

    xhr.onerror = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(
        new GoogleDriveApiError(
          'network_error',
          'Koneksi terputus saat mengunggah file ke Google Drive.',
        ),
      )
    }

    xhr.onabort = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new GoogleDriveApiError('upload_aborted', 'Unggahan file dibatalkan.'))
    }

    if (params.signal) {
      params.signal.addEventListener('abort', handleAbort, { once: true })
    }

    try {
      xhr.send(params.body)
    } catch (err) {
      if (settled) return
      settled = true
      cleanup()
      const raw = err instanceof Error ? err.message : String(err)
      reject(
        new GoogleDriveApiError(
          'network_error',
          `Gagal mengirim data unggahan: ${sanitizeDriveErrorText(raw, [params.url])}`,
        ),
      )
    }
  })
}

async function initiateResumableSession(
  token: string,
  filename: string,
  mimeType: string,
  totalBytes: number,
  parentFolderId: string | null,
  existingFileId: string | null,
  appProperties: Readonly<Record<string, string>> | undefined,
  signal: AbortSignal | undefined,
): Promise<{ session: ResumableUploadSession; sessionUri: string }> {
  const isUpdate = Boolean(existingFileId)
  const endpoint = isUpdate
    ? `${DRIVE_UPLOAD_ENDPOINT}/${encodeURIComponent(existingFileId!)}`
    : DRIVE_UPLOAD_ENDPOINT
  const url = new URL(endpoint)
  url.searchParams.set('uploadType', 'resumable')
  url.searchParams.set('fields', FILE_FIELDS)

  const metadata: Record<string, unknown> = {
    name: filename,
    mimeType,
  }
  if (!isUpdate && parentFolderId) {
    metadata.parents = [parentFolderId]
  }
  if (appProperties && Object.keys(appProperties).length > 0) {
    metadata.appProperties = { ...appProperties }
  }

  let response: Response
  try {
    response = await fetch(url.toString(), {
      method: isUpdate ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(totalBytes),
      },
      body: JSON.stringify(metadata),
      ...(signal ? { signal } : {}),
    })
  } catch (error) {
    if (isAbortError(error) || signal?.aborted) {
      throw new GoogleDriveApiError('upload_aborted', 'Inisiasi unggahan Google Drive dibatalkan.')
    }
    const raw = error instanceof Error ? error.message : String(error)
    throw new GoogleDriveApiError(
      'network_error',
      `Gagal memulai sesi unggahan Google Drive: ${sanitizeDriveErrorText(raw, [token])}`,
    )
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    throw mapHttpStatusToError(response.status, bodyText, [token])
  }

  const locationHeader = response.headers.get('Location')?.trim() ?? ''
  if (!locationHeader.startsWith('https://')) {
    throw new GoogleDriveApiError(
      'api_error',
      'Google Drive tidak mengembalikan lokasi sesi unggahan yang valid.',
    )
  }

  const session: ResumableUploadSession = {
    id: crypto.randomUUID(),
    filename,
    mimeType,
    totalBytes,
    parentFolderId,
    existingFileId,
  }
  resumableSessionUris.set(session, locationHeader)
  return { session, sessionUri: locationHeader }
}

/**
 * Checks the server-side received byte offset of an in-memory resumable session
 * using `Content-Range: bytes *\/TOTAL`. Never exposes the underlying session URI.
 */
export async function queryResumableUploadStatus(
  session: ResumableUploadSession,
  options: DriveRequestOptions = {},
): Promise<ResumableUploadStatusResult> {
  const sessionUri = resumableSessionUris.get(session)
  if (!sessionUri) {
    throw new GoogleDriveApiError(
      'upload_session_expired',
      'Sesi unggah resumable tidak tersedia di memori. Mulai ulang unggahan.',
    )
  }

  let res: { status: number; responseText: string; rangeHeader: string | null }
  try {
    res = await sendXhrPut({
      url: sessionUri,
      body: null,
      headers: {
        'Content-Range': `bytes */${session.totalBytes}`,
      },
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof GoogleDriveApiError) {
      if (error.code === 'upload_aborted') throw error
      throw new GoogleDriveApiError(error.code, sanitizeDriveErrorText(error.message, [sessionUri]), {
        resumableSession: session,
      })
    }
    throw error
  }

  if (res.status === 200 || res.status === 201) {
    resumableSessionUris.delete(session)
    let payload: unknown
    try {
      payload = JSON.parse(res.responseText)
    } catch {
      throw new GoogleDriveApiError(
        'api_error',
        'Respons penyelesaian unggahan Google Drive tidak dapat dibaca.',
      )
    }
    return { status: 'complete', file: requireDriveFileResponse(payload) }
  }

  if (res.status === 308) {
    const uploadedBytes = Math.min(session.totalBytes, parseRangeNextOffset(res.rangeHeader))
    return { status: 'incomplete', uploadedBytes }
  }

  if (res.status === 404 || res.status === 410) {
    resumableSessionUris.delete(session)
  }
  throw mapHttpStatusToError(res.status, res.responseText, [sessionUri], {
    resumableSession: session,
    isResumableUpload: true,
  })
}

function calcPercent(uploadedBytes: number, totalBytes: number): number {
  if (totalBytes <= 0) return 100
  return Math.min(100, Math.round((uploadedBytes / totalBytes) * 100))
}

/**
 * Uploads large files via Google Drive API v3 Resumable Upload using 256 KiB-aligned chunks
 * (default 8 MiB), real XHR byte progress, HTTP 308 handling, AbortSignal, and safe resumption.
 */
export async function uploadDriveResumable(
  input: UploadDriveResumableInput,
): Promise<GoogleDriveFile> {
  const token = requireAccessToken()
  throwIfAborted(input.signal)

  const filename = sanitizeFilename(input.filename)
  const mimeType = input.mimeType.trim()
  if (mimeType.length === 0) {
    throw new GoogleDriveApiError('api_error', 'MIME type file wajib diisi.')
  }

  const chunkSizeBytes = normalizeChunkSize(input.chunkSizeBytes)
  const totalBytes = input.blob.size
  const parentFolderId =
    input.parentFolderId && input.parentFolderId.trim().length > 0
      ? input.parentFolderId.trim()
      : null
  const existingFileId =
    input.existingFileId && input.existingFileId.trim().length > 0
      ? input.existingFileId.trim()
      : null

  let session: ResumableUploadSession
  let sessionUri: string
  let offset = 0

  if (input.resumeSession) {
    const existingUri = resumableSessionUris.get(input.resumeSession)
    if (!existingUri) {
      throw new GoogleDriveApiError(
        'upload_session_expired',
        'Sesi unggah resumable sudah tidak tersedia. Mulai ulang unggahan file ini.',
      )
    }
    if (input.resumeSession.totalBytes !== totalBytes) {
      throw new GoogleDriveApiError(
        'api_error',
        'Ukuran file tidak cocok dengan sesi unggah resumable sebelumnya.',
      )
    }

    session = input.resumeSession
    sessionUri = existingUri
    const statusCheck = await queryResumableUploadStatus(session, { signal: input.signal })
    if (statusCheck.status === 'complete') {
      input.onProgress?.({ uploadedBytes: totalBytes, totalBytes, percent: 100 })
      return statusCheck.file
    }
    offset = statusCheck.uploadedBytes
  } else {
    const initiated = await initiateResumableSession(
      token,
      filename,
      mimeType,
      totalBytes,
      parentFolderId,
      existingFileId,
      input.appProperties,
      input.signal,
    )
    session = initiated.session
    sessionUri = initiated.sessionUri
  }

  if (totalBytes === 0) {
    let emptyRes: { status: number; responseText: string; rangeHeader: string | null }
    try {
      emptyRes = await sendXhrPut({
        url: sessionUri,
        body: input.blob,
        headers: {
          'Content-Type': mimeType,
          'Content-Range': 'bytes */0',
        },
        signal: input.signal,
      })
    } catch (error) {
      if (error instanceof GoogleDriveApiError) {
        if (error.code === 'upload_aborted') {
          resumableSessionUris.delete(session)
          throw error
        }
        throw new GoogleDriveApiError(
          error.code,
          sanitizeDriveErrorText(error.message, [token, sessionUri]),
          { resumableSession: session },
        )
      }
      throw error
    }

    if (emptyRes.status === 200 || emptyRes.status === 201) {
      resumableSessionUris.delete(session)
      input.onProgress?.({ uploadedBytes: 0, totalBytes: 0, percent: 100 })
      let payload: unknown
      try {
        payload = JSON.parse(emptyRes.responseText)
      } catch {
        throw new GoogleDriveApiError(
          'api_error',
          'Respons unggahan Google Drive tidak dapat dibaca.',
        )
      }
      return requireDriveFileResponse(payload)
    }

    if (emptyRes.status === 404 || emptyRes.status === 410) {
      resumableSessionUris.delete(session)
    }
    throw mapHttpStatusToError(emptyRes.status, emptyRes.responseText, [token, sessionUri], {
      resumableSession: session,
      isResumableUpload: true,
    })
  }

  while (offset < totalBytes) {
    if (input.signal?.aborted) {
      resumableSessionUris.delete(session)
      throw new GoogleDriveApiError('upload_aborted', 'Unggahan file dibatalkan.')
    }

    const end = Math.min(offset + chunkSizeBytes, totalBytes)
    const chunk = input.blob.slice(offset, end, mimeType)

    let chunkRes: { status: number; responseText: string; rangeHeader: string | null }
    try {
      chunkRes = await sendXhrPut({
        url: sessionUri,
        body: chunk,
        headers: {
          'Content-Type': mimeType,
          'Content-Range': `bytes ${offset}-${end - 1}/${totalBytes}`,
        },
        signal: input.signal,
        onUploadProgress: (loaded) => {
          const uploadedBytes = Math.min(end, offset + Math.max(0, loaded))
          input.onProgress?.({
            uploadedBytes,
            totalBytes,
            percent: calcPercent(uploadedBytes, totalBytes),
          })
        },
      })
    } catch (error) {
      if (error instanceof GoogleDriveApiError) {
        if (error.code === 'upload_aborted') {
          resumableSessionUris.delete(session)
          throw error
        }
        throw new GoogleDriveApiError(
          error.code,
          sanitizeDriveErrorText(error.message, [token, sessionUri]),
          { resumableSession: session },
        )
      }
      throw error
    }

    if (chunkRes.status === 200 || chunkRes.status === 201) {
      resumableSessionUris.delete(session)
      input.onProgress?.({ uploadedBytes: totalBytes, totalBytes, percent: 100 })
      let payload: unknown
      try {
        payload = JSON.parse(chunkRes.responseText)
      } catch {
        throw new GoogleDriveApiError(
          'api_error',
          'Respons penyelesaian unggahan Google Drive tidak dapat dibaca.',
        )
      }
      return requireDriveFileResponse(payload)
    }

    if (chunkRes.status === 308) {
      const nextOffset = parseRangeNextOffset(chunkRes.rangeHeader)
      if (nextOffset <= offset || nextOffset > totalBytes) {
        throw new GoogleDriveApiError(
          'api_error',
          'Server Google Drive tidak mengonfirmasi kemajuan unggahan (Range tidak valid).',
          { status: 308, resumableSession: session },
        )
      }
      offset = nextOffset
      input.onProgress?.({
        uploadedBytes: offset,
        totalBytes,
        percent: calcPercent(offset, totalBytes),
      })
      continue
    }

    if (chunkRes.status === 404 || chunkRes.status === 410) {
      resumableSessionUris.delete(session)
    }
    throw mapHttpStatusToError(chunkRes.status, chunkRes.responseText, [token, sessionUri], {
      resumableSession: session,
      isResumableUpload: true,
    })
  }

  throw new GoogleDriveApiError(
    'api_error',
    'Unggahan selesai mengirim data namun Google Drive belum mengembalikan konfirmasi akhir.',
    { resumableSession: session },
  )
}

function buildExportDataKey(filename: string, explicitKey?: string): string {
  const raw = (explicitKey?.trim() || filename.trim()).toLowerCase()
  const safe = raw.replace(/[^a-z0-9._-]+/g, '-').slice(0, 80)
  return safe || 'export-file'
}

/**
 * Uploads or updates an Excel/CSV export inside the `Tree Tracker/Data` subfolder.
 * Avoids duplicate files by matching `appProperties.assetType=export-data`, `exportType`, and `exportKey`.
 * Uses multipart for files < 5 MiB and resumable upload for files >= 5 MiB.
 */
export async function uploadExportDataToDrive(
  input: UploadExportDataToDriveInput,
): Promise<GoogleDriveUploadResult> {
  const trimmedParent = input.parentFolderId.trim()
  if (trimmedParent.length === 0) {
    throw new GoogleDriveApiError('api_error', 'ID folder Data wajib diisi.')
  }

  const filename = sanitizeFilename(input.filename)
  const exportKey = buildExportDataKey(filename, input.exportKey)

  const queryString = [
    `mimeType != '${DRIVE_FOLDER_MIME_TYPE}'`,
    'trashed = false',
    `'${escapeDriveQueryValue(trimmedParent)}' in parents`,
    `appProperties has { key='source' and value='${TREE_TRACKER_APP_SOURCE}' }`,
    `appProperties has { key='assetType' and value='${ASSET_TYPE_EXPORT_DATA}' }`,
    `appProperties has { key='exportType' and value='${input.exportType}' }`,
    `appProperties has { key='exportKey' and value='${escapeDriveQueryValue(exportKey)}' }`,
  ].join(' and ')

  const existingMatches = await listDriveFilesByQuery(queryString, { signal: input.signal })
  if (existingMatches.length > 1) {
    throw new GoogleDriveApiError(
      'duplicate_file',
      `Ditemukan ${existingMatches.length} file ekspor ${filename} yang cocok di folder Data.`,
      { matches: existingMatches },
    )
  }

  const existingFile = existingMatches[0] ?? null
  const appProperties: Record<string, string> = {
    source: TREE_TRACKER_APP_SOURCE,
    assetType: ASSET_TYPE_EXPORT_DATA,
    exportType: input.exportType,
    exportKey,
  }

  const useResumable = input.blob.size >= RESUMABLE_UPLOAD_THRESHOLD_BYTES
  const file = useResumable
    ? await uploadDriveResumable({
        blob: input.blob,
        filename,
        mimeType: input.mimeType,
        parentFolderId: trimmedParent,
        appProperties,
        existingFileId: existingFile?.id,
        signal: input.signal,
        onProgress: input.onProgress,
      })
    : await uploadDriveMultipart({
        blob: input.blob,
        filename,
        mimeType: input.mimeType,
        parentFolderId: trimmedParent,
        appProperties,
        existingFileId: existingFile?.id,
        signal: input.signal,
      })

  if (!useResumable) {
    input.onProgress?.({
      uploadedBytes: input.blob.size,
      totalBytes: input.blob.size,
      percent: 100,
    })
  }

  return {
    action: existingFile ? 'updated' : 'created',
    file,
  }
}

/**
 * Derives a safe, deterministic Drive photo filename using tracking code first,
 * falling back to stable tree record ID (never participant name or NIM).
 */
export function buildDrivePhotoFilename(
  trackingCode: string,
  treeId: string,
  photoStoragePath: string,
): string {
  const trimmedCode = trackingCode.trim()
  if (trimmedCode.length > 0) {
    return buildPhotoExportFilename(trimmedCode, photoStoragePath)
  }
  const safeId =
    treeId
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'POHON'
  return buildPhotoExportFilename(safeId, photoStoragePath)
}

function resolvePhotoMimeType(blob: Blob, photoStoragePath: string): string | null {
  const normalizedBlobType = blob.type.trim().toLowerCase()
  if (normalizedBlobType === 'image/jpg') return 'image/jpeg'
  if (ALLOWED_PHOTO_MIMES.has(normalizedBlobType)) return normalizedBlobType

  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(photoStoragePath.trim())
  const ext = extMatch?.[1]?.toLowerCase() ?? ''
  return PHOTO_EXT_TO_MIME[ext] ?? null
}

async function computeBlobSha256Hex(blob: Blob): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null
  try {
    const buffer = await blob.arrayBuffer()
    const digest = await crypto.subtle.digest('SHA-256', buffer)
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
  } catch {
    return null
  }
}

function normalizePhotoConcurrency(concurrency: number | undefined): number {
  const value = concurrency ?? DEFAULT_PHOTO_UPLOAD_CONCURRENCY
  if (
    !Number.isInteger(value) ||
    value < MIN_PHOTO_UPLOAD_CONCURRENCY ||
    value > MAX_PHOTO_UPLOAD_CONCURRENCY
  ) {
    throw new GoogleDriveApiError(
      'api_error',
      `Batas concurrency upload foto harus bilangan bulat antara ${MIN_PHOTO_UPLOAD_CONCURRENCY} dan ${MAX_PHOTO_UPLOAD_CONCURRENCY}.`,
    )
  }
  return value
}

function normalizeMaxRetries(maxRetries: number | undefined): number {
  const value = maxRetries ?? 1
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new GoogleDriveApiError(
      'api_error',
      'Batas retry otomatis harus bilangan bulat antara 0 dan 3.',
    )
  }
  return value
}

function isRetryablePhotoError(error: unknown): boolean {
  if (!(error instanceof GoogleDriveApiError)) return false
  if (error.code === 'network_error' || error.code === 'rate_limited') return true
  if (error.code === 'api_error' && typeof error.status === 'number' && error.status >= 500) {
    return true
  }
  return false
}

function mapFailureReason(error: unknown): {
  reason: PhotoBackupFailureReason
  message: string
} {
  if (error instanceof GoogleDriveApiError) {
    switch (error.code) {
      case 'token_expired':
      case 'auth_required':
        return { reason: 'token_expired', message: error.message }
      case 'permission_denied':
        return { reason: 'permission_denied', message: error.message }
      case 'duplicate_file':
        return { reason: 'duplicate_file', message: error.message }
      case 'rate_limited':
        return { reason: 'rate_limited', message: error.message }
      case 'network_error':
        return { reason: 'network_error', message: error.message }
      case 'upload_aborted':
        return { reason: 'upload_aborted', message: error.message }
      default:
        return { reason: 'api_error', message: error.message }
    }
  }
  const raw = error instanceof Error ? error.message : String(error)
  return {
    reason: 'download_failed',
    message: sanitizeDriveErrorText(raw),
  }
}

/**
 * Lists all Tree Tracker backup photos inside the `Tree Tracker/Foto` folder
 * so repeat backups can skip unchanged records without re-downloading them from Supabase.
 */
export async function listDriveBackupPhotos(
  photoFolderId: string,
  options: DriveRequestOptions = {},
): Promise<Map<string, GoogleDriveFile[]>> {
  const trimmedFolderId = photoFolderId.trim()
  if (trimmedFolderId.length === 0) {
    throw new GoogleDriveApiError('api_error', 'ID folder Foto wajib diisi.')
  }

  const queryString = [
    `mimeType != '${DRIVE_FOLDER_MIME_TYPE}'`,
    'trashed = false',
    `'${escapeDriveQueryValue(trimmedFolderId)}' in parents`,
    `appProperties has { key='source' and value='${TREE_TRACKER_APP_SOURCE}' }`,
    `appProperties has { key='assetType' and value='${ASSET_TYPE_TREE_PHOTO}' }`,
  ].join(' and ')

  const files = await listDriveFilesByQuery(queryString, options)
  const byTreeId = new Map<string, GoogleDriveFile[]>()
  for (const file of files) {
    const treeRecordId = file.appProperties.treeRecordId?.trim() ?? ''
    if (!treeRecordId) continue
    const list = byTreeId.get(treeRecordId)
    if (list) list.push(file)
    else byTreeId.set(treeRecordId, [file])
  }
  return byTreeId
}

/**
 * Adapts TreeRecord[] into direct photo backup items (never creates ZIPs).
 */
export function toDrivePhotoBackupItems(
  records: readonly TreeRecord[],
): DrivePhotoBackupItem[] {
  return records
    .filter((record) => record.photoStoragePath.trim().length > 0)
    .map((record) => ({
      treeId: record.id,
      trackingCode: record.trackingCode,
      photoStoragePath: record.photoStoragePath.trim(),
    }))
}

/**
 * Directly backs up individual tree photos into `Tree Tracker/Foto` with bounded concurrency
 * (default 3, range 1..5). Fetches one photo at a time, uploads it, and releases the Blob
 * immediately to keep browser RAM usage bounded across hundreds or thousands of photos.
 *
 * Duplicate prevention uses `appProperties` (`source`, `assetType=tree-photo`, `treeRecordId`,
 * `photoStoragePath`, and optional `photoSha256`):
 * - Matching `treeRecordId` + identical `photoStoragePath`: skipped without downloading.
 * - Matching `treeRecordId` + different `photoStoragePath`: downloaded, compared by SHA-256,
 *   and updated safely in place when changed.
 * - Multiple matching Drive files or missing path fingerprint metadata: marked as conflict
 *   instead of overwriting blindly.
 */
export async function uploadTreePhotosToDrive(
  items: readonly DrivePhotoBackupItem[],
  options: UploadTreePhotosToDriveOptions,
): Promise<PhotoBackupSummary> {
  const photoFolderId = options.photoFolderId.trim()
  if (photoFolderId.length === 0) {
    throw new GoogleDriveApiError('api_error', 'ID folder Foto wajib diisi.')
  }

  const concurrency = normalizePhotoConcurrency(options.concurrency)
  const maxRetries = normalizeMaxRetries(options.maxRetries)
  const total = items.length

  if (total === 0) {
    return {
      status: 'empty',
      total: 0,
      uploadedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      uploaded: [],
      failed: [],
    }
  }

  requireAccessToken()
  throwIfAborted(options.signal)

  const existingByTreeId = await listDriveBackupPhotos(photoFolderId, {
    signal: options.signal,
  })

  const uploaded: GoogleDriveUploadResult[] = []
  const failed: PhotoBackupFailure[] = []
  let uploadedCount = 0
  let updatedCount = 0
  let skippedCount = 0
  let failedCount = 0
  let processed = 0
  let nextIndex = 0
  let stopQueue = false

  const emitProgress = (currentFilename: string | null, currentFilePercent: number | null) => {
    options.onProgress?.({
      total,
      processed,
      uploadedCount,
      updatedCount,
      skippedCount,
      failedCount,
      currentFilename,
      currentFilePercent,
      percent: Math.min(100, Math.round((processed / total) * 100)),
    })
  }

  emitProgress(null, null)

  async function processSingleItem(item: DrivePhotoBackupItem): Promise<void> {
    const trimmedPath = item.photoStoragePath.trim()
    const filename = buildDrivePhotoFilename(item.trackingCode, item.treeId, trimmedPath)

    if (options.signal?.aborted || stopQueue) {
      return
    }

    const existingMatches = existingByTreeId.get(item.treeId) ?? []
    if (existingMatches.length > 1) {
      failedCount += 1
      failed.push({
        treeId: item.treeId,
        trackingCode: item.trackingCode,
        filename,
        reason: 'duplicate_file',
        errorMessage: `Ditemukan ${existingMatches.length} file backup dengan ID record pohon yang sama di folder Foto.`,
      })
      processed += 1
      emitProgress(filename, null)
      return
    }

    const existingFile = existingMatches[0] ?? null
    if (existingFile) {
      const existingPath = existingFile.appProperties.photoStoragePath?.trim() ?? ''
      if (existingPath.length === 0) {
        failedCount += 1
        failed.push({
          treeId: item.treeId,
          trackingCode: item.trackingCode,
          filename,
          reason: 'conflict',
          errorMessage:
            'File backup sudah ada tetapi metadata jalur foto tidak lengkap sehingga tidak ditimpa otomatis.',
        })
        processed += 1
        emitProgress(filename, null)
        return
      }

      if (existingPath === trimmedPath) {
        skippedCount += 1
        uploaded.push({ action: 'skipped', file: existingFile })
        processed += 1
        emitProgress(filename, 100)
        return
      }
    }

    emitProgress(filename, 0)

    try {
      let blob: Blob
      try {
        blob = await downloadTreePhoto(trimmedPath)
      } catch (downloadErr) {
        const msg = downloadErr instanceof Error ? downloadErr.message : String(downloadErr)
        failedCount += 1
        failed.push({
          treeId: item.treeId,
          trackingCode: item.trackingCode,
          filename,
          reason: 'download_failed',
          errorMessage: sanitizeDriveErrorText(msg),
        })
        processed += 1
        emitProgress(filename, null)
        return
      }

      if (options.signal?.aborted || stopQueue) {
        return
      }

      const mimeType = resolvePhotoMimeType(blob, trimmedPath)
      if (!mimeType) {
        failedCount += 1
        failed.push({
          treeId: item.treeId,
          trackingCode: item.trackingCode,
          filename,
          reason: 'invalid_photo',
          errorMessage: 'Format MIME foto tidak didukung (harus JPEG, PNG, atau WebP).',
        })
        processed += 1
        emitProgress(filename, null)
        return
      }

      const sha256Hex = await computeBlobSha256Hex(blob)
      if (
        existingFile &&
        sha256Hex &&
        existingFile.appProperties.photoSha256 === sha256Hex
      ) {
        skippedCount += 1
        uploaded.push({ action: 'skipped', file: existingFile })
        processed += 1
        emitProgress(filename, 100)
        return
      }

      const appProperties: Record<string, string> = {
        source: TREE_TRACKER_APP_SOURCE,
        assetType: ASSET_TYPE_TREE_PHOTO,
        treeRecordId: item.treeId,
        photoStoragePath: trimmedPath,
      }
      if (sha256Hex) {
        appProperties.photoSha256 = sha256Hex
      }

      const useResumable = blob.size >= RESUMABLE_UPLOAD_THRESHOLD_BYTES
      let resumeSession: ResumableUploadSession | undefined
      let savedFile: GoogleDriveFile | null = null

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        if (options.signal?.aborted || stopQueue) {
          return
        }
        try {
          savedFile = useResumable
            ? await uploadDriveResumable({
                blob,
                filename,
                mimeType,
                parentFolderId: photoFolderId,
                appProperties,
                existingFileId: existingFile?.id,
                signal: options.signal,
                resumeSession,
                onProgress: (p) => emitProgress(filename, p.percent),
              })
            : await uploadDriveMultipart({
                blob,
                filename,
                mimeType,
                parentFolderId: photoFolderId,
                appProperties,
                existingFileId: existingFile?.id,
                signal: options.signal,
              })
          break
        } catch (uploadErr) {
          if (uploadErr instanceof GoogleDriveApiError && uploadErr.resumableSession) {
            resumeSession = uploadErr.resumableSession
          }
          if (uploadErr instanceof GoogleDriveApiError && uploadErr.code === 'token_expired') {
            stopQueue = true
            throw uploadErr
          }
          if (uploadErr instanceof GoogleDriveApiError && uploadErr.code === 'upload_aborted') {
            stopQueue = true
            return
          }
          if (attempt < maxRetries && isRetryablePhotoError(uploadErr)) {
            continue
          }
          throw uploadErr
        }
      }

      if (savedFile) {
        existingByTreeId.set(item.treeId, [savedFile])
        if (existingFile) {
          updatedCount += 1
          uploaded.push({ action: 'updated', file: savedFile })
        } else {
          uploadedCount += 1
          uploaded.push({ action: 'created', file: savedFile })
        }
        processed += 1
        emitProgress(filename, 100)
      }
    } catch (err) {
      if (options.signal?.aborted) {
        stopQueue = true
        return
      }
      const mapped = mapFailureReason(err)
      failedCount += 1
      failed.push({
        treeId: item.treeId,
        trackingCode: item.trackingCode,
        filename,
        reason: mapped.reason,
        errorMessage: mapped.message,
      })
      processed += 1
      emitProgress(filename, null)
    }
  }

  async function worker(): Promise<void> {
    while (true) {
      if (options.signal?.aborted || stopQueue) return
      const index = nextIndex
      nextIndex += 1
      if (index >= total) return
      const item = items[index]
      if (!item) continue
      await processSingleItem(item)
    }
  }

  const workerCount = Math.min(concurrency, total)
  const workers: Promise<void>[] = []
  for (let i = 0; i < workerCount; i += 1) {
    workers.push(worker())
  }
  await Promise.all(workers)

  return {
    status: options.signal?.aborted ? 'cancelled' : 'completed',
    total,
    uploadedCount,
    updatedCount,
    skippedCount,
    failedCount,
    uploaded,
    failed,
  }
}
