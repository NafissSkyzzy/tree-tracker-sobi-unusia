import type { TreeSpecies } from '@/types'

export const TREE_SPECIES_OPTIONS: readonly TreeSpecies[] = ['Mahoni', 'Sengon', 'Nangka']

export const STUDY_PROGRAM_OPTIONS: readonly string[] = [
  'Hukum Keluarga Islam',
  'Ilmu Hukum',
  'Ekonomi Syariah',
  'Akuntansi',
  'PAI',
  'Tadris',
  'PGMI',
  'PGPAUD',
  'Teknik Informatika',
  'Teknologi AgroIndustri',
  'Psikologi',
]

export const ALLOWED_PHOTO_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

export const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024
// Edge Function `submit-tree` enforces a 3 MB ceiling on the uploaded (compressed) photo.
export const MAX_UPLOAD_PHOTO_SIZE_BYTES = 3 * 1024 * 1024

// Maximum acceptable horizontal GPS accuracy in meters; adjust if field conditions require it.
export const MAX_GPS_ACCURACY_METERS = 30

// Fixed event planting date bounds synchronized across frontend, API, table CHECK, and submit_tree (WIB).
export const PLANTED_AT_MIN_DATE = '2026-01-01'
export const PLANTED_AT_MAX_DATE = '2026-12-28'
export const PLANTED_AT_MIN_TIMESTAMP_ISO = '2026-01-01T00:00:00+07:00'
