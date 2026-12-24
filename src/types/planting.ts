export type TreeStatus = 'pending' | 'verified' | 'rejected'

export type TreeSpecies = 'Mahoni' | 'Sengon' | 'Nangka'

export interface Coordinates {
  latitude: number
  longitude: number
  accuracyMeters: number
}

// Full planting record (one tree = one record). Participant PII stays restricted to admins.
export interface TreeRecord {
  id: string
  trackingCode: string
  fullName: string
  nim: string
  studyProgram: string
  speciesCommonName: TreeSpecies
  coordinates: Coordinates
  gpsCapturedAt: string
  plantedAt: string
  photoStoragePath: string
  notes: string | null
  status: TreeStatus
  reviewedBy: string | null
  reviewedAt: string | null
  reviewNote: string | null
  createdAt: string
  updatedAt: string
}

// Strictly non-PII projection safe for public map views (no name, NIM, study program, notes, or photo path).
export interface PublicTreePin {
  id: string
  speciesCommonName: TreeSpecies
  coordinates: Coordinates
  plantedAt: string
  status: TreeStatus
}

// Strictly non-PII projection returned by lookup_tree_by_tracking_code (no reviewNote, notes, PII, or photo path).
export interface TrackingCodeLookupResult {
  trackingCode: string
  speciesCommonName: TreeSpecies
  coordinates: Coordinates
  plantedAt: string
  status: TreeStatus
  reviewedAt: string | null
  createdAt: string
}

export interface SubmitTreeInput {
  fullName: string
  nim: string
  studyProgram: string
  speciesCommonName: TreeSpecies
  coordinates: Coordinates
  gpsCapturedAt: string
  plantedAt: string
  photoStoragePath: string
  notes?: string | null | undefined
  clientRequestId?: string | null | undefined
  photoSha256?: string | null | undefined
}

export interface SubmitTreeResult {
  trackingCode: string
  status: TreeStatus
  createdAt: string
}
