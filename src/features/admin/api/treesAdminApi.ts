import { requireSupabaseClient } from '@/lib/supabase'
import type { Database, TreeRecord, TreeSpecies, TreeStatus } from '@/types'

type TreeRow = Omit<
  Database['public']['Tables']['trees']['Row'],
  'client_request_id' | 'request_fingerprint'
>

export type AdminReviewStatus = Extract<TreeStatus, 'verified' | 'rejected'>

export interface AdminTreeStats {
  totalTrees: number
  verifiedTrees: number
  rejectedTrees: number
  pendingTrees: number
  uniqueParticipants: number
}

export type AdminDisplayNameMap = Record<string, string>

export interface AdminSetTreeStatusResult {
  id: string
  trackingCode: string
  status: TreeStatus
  reviewedBy: string | null
  reviewedAt: string | null
  reviewNote: string | null
  updatedAt: string
}

export const ADMIN_PAGE_SIZE = 500
const MAX_ADMIN_PAGES = 1000
const TREE_PHOTOS_BUCKET = 'tree-photos'
const DEFAULT_SIGNED_URL_TTL_SECONDS = 300
const MIN_SIGNED_URL_TTL_SECONDS = 60
const MAX_SIGNED_URL_TTL_SECONDS = 3600
const DEFAULT_RECENT_TREES_LIMIT = 10
const MAX_RECENT_TREES_LIMIT = 100
const MAX_REVIEW_NOTE_LENGTH = 1000

const PHOTO_PATH_PATTERN =
  /^submissions\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$/

// String literal keeps PostgREST TypeScript column inference intact.
const TREE_SELECT_COLUMNS =
  'id, tracking_code, full_name, nim, study_program, species_common_name, latitude, longitude, accuracy_meters, gps_captured_at, planted_at, photo_storage_path, notes, status, reviewed_by, reviewed_at, review_note, created_at, updated_at' as const

// Minimal projection for analytics; id is used strictly for pagination dedup and nim is collapsed to an opaque key.
const TREE_ANALYTICS_COLUMNS =
  'id, species_common_name, study_program, planted_at, status, nim' as const

// Minimal projection for admin participant directory (omits notes, GPS, photo paths, and review audit fields).
const TREE_PARTICIPANT_COLUMNS =
  'id, tracking_code, full_name, nim, study_program, species_common_name, planted_at, status, created_at' as const

export interface AdminAnalyticsRow {
  speciesCommonName: TreeSpecies
  studyProgram: string
  plantedAt: string
  status: TreeStatus
  participantKey: string
}

export interface AdminParticipantTreeRecord {
  id: string
  trackingCode: string
  fullName: string
  nim: string
  studyProgram: string
  speciesCommonName: TreeSpecies
  plantedAt: string
  status: TreeStatus
  createdAt: string
}

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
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

function normalizeLimit(limit: number): number {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RECENT_TREES_LIMIT) {
    throw new Error(`Batas data harus berupa bilangan bulat antara 1 dan ${MAX_RECENT_TREES_LIMIT}.`)
  }
  return limit
}

function normalizeTtl(expiresInSeconds: number): number {
  if (
    !Number.isInteger(expiresInSeconds) ||
    expiresInSeconds < MIN_SIGNED_URL_TTL_SECONDS ||
    expiresInSeconds > MAX_SIGNED_URL_TTL_SECONDS
  ) {
    throw new Error(
      `Masa berlaku signed URL harus berupa bilangan bulat antara ${MIN_SIGNED_URL_TTL_SECONDS} dan ${MAX_SIGNED_URL_TTL_SECONDS} detik.`,
    )
  }
  return expiresInSeconds
}

async function fetchAllAdminPages<TRow extends { id: string }>(
  label: string,
  fetchPage: (rangeFrom: number, rangeTo: number, pageIndex: number) => Promise<TRow[]>,
): Promise<TRow[]> {
  const collected: TRow[] = []
  const seenIds = new Set<string>()

  for (let pageIndex = 0; pageIndex < MAX_ADMIN_PAGES; pageIndex += 1) {
    const rangeFrom = pageIndex * ADMIN_PAGE_SIZE
    const rangeTo = rangeFrom + ADMIN_PAGE_SIZE - 1
    const pageRows = await fetchPage(rangeFrom, rangeTo, pageIndex)

    for (const row of pageRows) {
      if (seenIds.has(row.id)) continue
      seenIds.add(row.id)
      collected.push(row)
    }

    if (pageRows.length < ADMIN_PAGE_SIZE) {
      return collected
    }
  }

  throw new Error(
    `Jumlah ${label} melebihi batas aman ${MAX_ADMIN_PAGES * ADMIN_PAGE_SIZE} baris.`,
  )
}

function toSafeCount(value: unknown, fieldName: string): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Statistik ${fieldName} dari server tidak valid.`)
  }
  return Math.trunc(parsed)
}

// Requires an authenticated admin session; RLS restricts SELECT on public.trees to public.is_admin().
// Uses deterministic 500-row .range() pagination ordered by (created_at DESC, id DESC) with dedup.
export async function getAdminTrees(): Promise<TreeRecord[]> {
  const client = requireSupabaseClient()
  const rows = await fetchAllAdminPages('data pohon', async (rangeFrom, rangeTo, pageIndex) => {
    const { data, error } = await client
      .from('trees')
      .select(TREE_SELECT_COLUMNS)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(rangeFrom, rangeTo)

    if (error) {
      throw new Error(
        `Gagal memuat halaman ${pageIndex + 1} data pohon: ${sanitizeErrorMessage(error.message)}`,
      )
    }
    return data ?? []
  })

  return rows.map(mapTreeRow)
}

export async function getAdminRecentTrees(
  limit: number = DEFAULT_RECENT_TREES_LIMIT,
): Promise<TreeRecord[]> {
  const safeLimit = normalizeLimit(limit)
  const client = requireSupabaseClient()
  const { data, error } = await client
    .from('trees')
    .select(TREE_SELECT_COLUMNS)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(safeLimit)

  if (error) {
    throw new Error(`Gagal memuat data pohon terbaru: ${sanitizeErrorMessage(error.message)}`)
  }

  return data.map(mapTreeRow)
}

// Server-side KPI aggregation via RPC get_admin_tree_stats (bypasses PostgREST 1,000-row cap).
export async function getAdminTreeStats(): Promise<AdminTreeStats> {
  const client = requireSupabaseClient()
  const { data, error } = await client.rpc('get_admin_tree_stats')

  if (error) {
    throw new Error(`Gagal memuat statistik pohon: ${sanitizeErrorMessage(error.message)}`)
  }

  const row = data?.[0]
  if (!row) {
    throw new Error('RPC get_admin_tree_stats tidak mengembalikan data statistik.')
  }

  return {
    totalTrees: toSafeCount(row.total_trees, 'total_trees'),
    verifiedTrees: toSafeCount(row.verified_trees, 'verified_trees'),
    rejectedTrees: toSafeCount(row.rejected_trees, 'rejected_trees'),
    pendingTrees: toSafeCount(row.pending_trees, 'pending_trees'),
    uniqueParticipants: toSafeCount(row.unique_participants, 'unique_participants'),
  }
}

// Least-privilege admin display name directory via RPC get_admin_display_names (id + display_name only).
export async function getAdminDisplayNames(): Promise<AdminDisplayNameMap> {
  const client = requireSupabaseClient()
  const { data, error } = await client.rpc('get_admin_display_names')

  if (error) {
    throw new Error(`Gagal memuat daftar pemeriksa: ${sanitizeErrorMessage(error.message)}`)
  }

  const map: AdminDisplayNameMap = {}
  for (const row of data ?? []) {
    const id = row.id?.trim()
    const displayName = row.display_name?.trim()
    if (id && displayName) {
      map[id] = displayName
    }
  }
  return map
}

// Generates a short-lived signed URL from the private tree-photos bucket (requires admin SELECT policy).
export async function getAdminTreePhotoUrl(
  photoStoragePath: string,
  expiresInSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS,
): Promise<string> {
  const trimmedPath = photoStoragePath.trim()
  if (!PHOTO_PATH_PATTERN.test(trimmedPath)) {
    throw new Error('Format path foto Storage tidak valid.')
  }

  const ttl = normalizeTtl(expiresInSeconds)
  const client = requireSupabaseClient()
  const { data, error } = await client.storage
    .from(TREE_PHOTOS_BUCKET)
    .createSignedUrl(trimmedPath, ttl)

  if (error || !data?.signedUrl) {
    throw new Error(
      `Gagal membuat tautan foto sementara: ${sanitizeErrorMessage(error?.message || 'Signed URL tidak dikembalikan.')}`,
    )
  }

  return data.signedUrl
}

// All status mutations must pass through RPC admin_set_tree_status so reviewed_by/reviewed_at are server-assigned.
export async function adminSetTreeStatus(
  treeId: string,
  status: AdminReviewStatus,
  reviewNote?: string | null,
): Promise<AdminSetTreeStatusResult> {
  const trimmedId = treeId.trim()
  if (trimmedId.length === 0) {
    throw new Error('ID dokumentasi pohon wajib diisi.')
  }

  if (status !== 'verified' && status !== 'rejected') {
    throw new Error('Status pemeriksaan hanya boleh verified atau rejected.')
  }

  const normalizedNote = reviewNote?.trim() ? reviewNote.trim() : null
  if (status === 'rejected' && !normalizedNote) {
    throw new Error('Alasan penolakan wajib diisi saat mengubah status menjadi Ditolak.')
  }
  if (normalizedNote && normalizedNote.length > MAX_REVIEW_NOTE_LENGTH) {
    throw new Error(`Catatan pemeriksaan maksimal ${MAX_REVIEW_NOTE_LENGTH} karakter.`)
  }

  const client = requireSupabaseClient()
  const { data, error } = await client.rpc('admin_set_tree_status', {
    p_tree_id: trimmedId,
    p_status: status,
    p_review_note: normalizedNote,
  })

  if (error) {
    throw new Error(`Gagal memperbarui status pohon: ${sanitizeErrorMessage(error.message)}`)
  }

  const updated = data?.[0]
  if (!updated) {
    throw new Error('RPC admin_set_tree_status tidak mengembalikan data terbaru.')
  }

  return {
    id: updated.id,
    trackingCode: updated.tracking_code,
    status: updated.status,
    reviewedBy: updated.reviewed_by,
    reviewedAt: updated.reviewed_at,
    reviewNote: updated.review_note,
    updatedAt: updated.updated_at,
  }
}

// Fetches strictly non-PII analytics rows via deterministic 500-row pagination;
// raw NIMs are collapsed into opaque in-memory keys and row IDs are used strictly for dedup.
export async function getAdminAnalyticsRows(): Promise<AdminAnalyticsRow[]> {
  const client = requireSupabaseClient()
  const data = await fetchAllAdminPages(
    'data analisis pohon',
    async (rangeFrom, rangeTo, pageIndex) => {
      const { data: pageData, error } = await client
        .from('trees')
        .select(TREE_ANALYTICS_COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(rangeFrom, rangeTo)

      if (error) {
        throw new Error(
          `Gagal memuat halaman ${pageIndex + 1} data analisis pohon: ${sanitizeErrorMessage(error.message)}`,
        )
      }
      return pageData ?? []
    },
  )

  const keyByNormalizedNim = new Map<string, string>()

  return data.map((row) => {
    const normalizedNim = row.nim.trim().toUpperCase()
    let participantKey = ''

    if (normalizedNim.length > 0) {
      const existing = keyByNormalizedNim.get(normalizedNim)
      if (existing) {
        participantKey = existing
      } else {
        participantKey = `p-${keyByNormalizedNim.size + 1}`
        keyByNormalizedNim.set(normalizedNim, participantKey)
      }
    }

    return {
      speciesCommonName: row.species_common_name,
      studyProgram: row.study_program,
      plantedAt: row.planted_at,
      status: row.status,
      participantKey,
    }
  })
}

// Requires an authenticated admin session; RLS restricts SELECT on public.trees to public.is_admin().
// Uses deterministic 500-row .range() pagination ordered by (created_at DESC, id DESC) with dedup.
export async function getAdminParticipantRecords(): Promise<AdminParticipantTreeRecord[]> {
  const client = requireSupabaseClient()
  const data = await fetchAllAdminPages(
    'data peserta',
    async (rangeFrom, rangeTo, pageIndex) => {
      const { data: pageData, error } = await client
        .from('trees')
        .select(TREE_PARTICIPANT_COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(rangeFrom, rangeTo)

      if (error) {
        throw new Error(
          `Gagal memuat halaman ${pageIndex + 1} data peserta: ${sanitizeErrorMessage(error.message)}`,
        )
      }
      return pageData ?? []
    },
  )

  return data.map((row) => ({
    id: row.id,
    trackingCode: row.tracking_code,
    fullName: row.full_name,
    nim: row.nim,
    studyProgram: row.study_program,
    speciesCommonName: row.species_common_name,
    plantedAt: row.planted_at,
    status: row.status,
    createdAt: row.created_at,
  }))
}
