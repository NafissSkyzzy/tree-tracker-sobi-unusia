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

// Maximum acceptable horizontal GPS accuracy in meters; adjust if field conditions require it.
export const MAX_GPS_ACCURACY_METERS = 30
