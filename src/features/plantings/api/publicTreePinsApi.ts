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

export const PUBLIC_PINS_PAGE_SIZE = 500
const MAX_PUBLIC_PINS_PAGES = 1000

// Fetches strictly non-PII verified tree pins through paginated RPC get_public_tree_pins.
// Loops 500 rows at a time ordered deterministically server-side (created_at DESC, id DESC) with dedup.
// Never queries public.trees directly and never returns participant or admin identity fields.
export async function getPublicTreePins(): Promise<PublicTreePin[]> {
  const client = requireSupabaseClient()
  const pins: PublicTreePin[] = []
  const seenIds = new Set<string>()

  for (let pageIndex = 0; pageIndex < MAX_PUBLIC_PINS_PAGES; pageIndex += 1) {
    const offset = pageIndex * PUBLIC_PINS_PAGE_SIZE
    const { data, error } = await client.rpc('get_public_tree_pins', {
      p_limit: PUBLIC_PINS_PAGE_SIZE,
      p_offset: offset,
    })

    if (error) {
      throw new Error(
        `Gagal memuat halaman ${pageIndex + 1} titik peta pohon: ${sanitizeErrorMessage(error.message)}`,
      )
    }

    const pageRows = data ?? []
    for (const row of pageRows) {
      if (seenIds.has(row.id)) continue
      seenIds.add(row.id)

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

    if (pageRows.length < PUBLIC_PINS_PAGE_SIZE) {
      return pins
    }
  }

  throw new Error(
    `Jumlah titik peta pohon melebihi batas aman ${MAX_PUBLIC_PINS_PAGES * PUBLIC_PINS_PAGE_SIZE} baris.`,
  )
}
