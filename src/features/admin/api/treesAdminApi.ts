import { requireSupabaseClient } from '@/lib/supabase'
import type { Database, TreeRecord, TreeSpecies, TreeStatus } from '@/types'

type TreeRow = Database['public']['Tables']['trees']['Row']

export type AdminReviewStatus = Extract<TreeStatus, 'verified' | 'rejected'>

export interface AdminTreeStats {
  totalTrees: number
  verifiedTrees: number
  rejectedTrees: number
  uniqueParticipants: number
}

export interface AdminSetTreeStatusResult {
  id: string
  trackingCode: string
  status: TreeStatus
  reviewedBy: string | null
  reviewedAt: string | null
  reviewNote: string | null
  updatedAt: string
}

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

// Minimal projection for analytics; nim is converted to an opaque key before returning.
const TREE_ANALYTICS_COLUMNS =
  'species_common_name, study_program, planted_at, status, nim' as const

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

// Requires an authenticated admin session; RLS restricts SELECT on public.trees to public.is_admin().
export async function getAdminTrees(): Promise<TreeRecord[]> {
  const client = requireSupabaseClient()
  const { data, error } = await client
    .from('trees')
    .select(TREE_SELECT_COLUMNS)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Gagal memuat data pohon: ${sanitizeErrorMessage(error.message)}`)
  }

  return data.map(mapTreeRow)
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
    .limit(safeLimit)

  if (error) {
    throw new Error(`Gagal memuat data pohon terbaru: ${sanitizeErrorMessage(error.message)}`)
  }

  return data.map(mapTreeRow)
}

// Computes summary metrics from auto-verified submissions (no pending-first assumption).
export async function getAdminTreeStats(): Promise<AdminTreeStats> {
  const client = requireSupabaseClient()
  const { data, error } = await client.from('trees').select('status, nim')

  if (error) {
    throw new Error(`Gagal memuat statistik pohon: ${sanitizeErrorMessage(error.message)}`)
  }

  let verifiedTrees = 0
  let rejectedTrees = 0
  const uniqueNims = new Set<string>()

  for (const row of data) {
    if (row.status === 'verified') verifiedTrees += 1
    if (row.status === 'rejected') rejectedTrees += 1

    const normalizedNim = row.nim.trim().toUpperCase()
    if (normalizedNim.length > 0) {
      uniqueNims.add(normalizedNim)
    }
  }

  return {
    totalTrees: data.length,
    verifiedTrees,
    rejectedTrees,
    uniqueParticipants: uniqueNims.size,
  }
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

// Fetches strictly non-PII analytics rows; raw NIMs are collapsed into opaque in-memory keys.
export async function getAdminAnalyticsRows(): Promise<AdminAnalyticsRow[]> {
  const client = requireSupabaseClient()
  const { data, error } = await client
    .from('trees')
    .select(TREE_ANALYTICS_COLUMNS)
    .order('planted_at', { ascending: true })

  if (error) {
    throw new Error(`Gagal memuat data analisis pohon: ${sanitizeErrorMessage(error.message)}`)
  }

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
export async function getAdminParticipantRecords(): Promise<AdminParticipantTreeRecord[]> {
  const client = requireSupabaseClient()
  const { data, error } = await client
    .from('trees')
    .select(TREE_PARTICIPANT_COLUMNS)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Gagal memuat data peserta: ${sanitizeErrorMessage(error.message)}`)
  }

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
