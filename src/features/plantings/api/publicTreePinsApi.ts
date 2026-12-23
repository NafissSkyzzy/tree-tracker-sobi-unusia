import { requireSupabaseClient } from '@/lib/supabase'
import type { PublicTreePin } from '@/types'

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
}

function isValidCoordinate(lat: number, lng: number, accuracy: number): boolean {
  return (
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180 &&
    Number.isFinite(accuracy) &&
    accuracy >= 0
  )
}

// Fetches strictly non-PII verified tree pins through RPC get_public_tree_pins.
// Never queries public.trees directly and never returns participant or admin identity fields.
export async function getPublicTreePins(): Promise<PublicTreePin[]> {
  const client = requireSupabaseClient()
  const { data, error } = await client.rpc('get_public_tree_pins')

  if (error) {
    throw new Error(`Gagal memuat titik peta pohon: ${sanitizeErrorMessage(error.message)}`)
  }

  const pins: PublicTreePin[] = []

  for (const row of data) {
    // Defense in depth: guarantee only verified rows with finite coordinates are rendered.
    if (row.status !== 'verified') continue
    if (!isValidCoordinate(row.latitude, row.longitude, row.accuracy_meters)) continue

    pins.push({
      id: row.id,
      speciesCommonName: row.species_common_name,
      coordinates: {
        latitude: row.latitude,
        longitude: row.longitude,
        accuracyMeters: row.accuracy_meters,
      },
      plantedAt: row.planted_at,
      status: row.status,
    })
  }

  return pins
}
