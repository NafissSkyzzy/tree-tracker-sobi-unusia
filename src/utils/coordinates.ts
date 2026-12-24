export type CoordinateFormat = 'DD' | 'DMS'

export function formatDecimalDegrees(lat: number, lng: number, precision = 4): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '-'
  const latHemisphere = lat >= 0 ? 'N' : 'S'
  const lngHemisphere = lng >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(precision)}° ${latHemisphere}, ${Math.abs(lng).toFixed(precision)}° ${lngHemisphere}`
}

function toDmsPart(value: number, positive: string, negative: string): string {
  if (!Number.isFinite(value)) return '-'
  const direction = value >= 0 ? positive : negative
  // Round to tenths of an arcsecond before decomposing so seconds/minutes carry cleanly (never 60.0").
  const totalTenths = Math.round(Math.abs(value) * 36000)
  const degrees = Math.floor(totalTenths / 36000)
  const remainingTenths = totalTenths % 36000
  const minutes = Math.floor(remainingTenths / 600)
  const seconds = ((remainingTenths % 600) / 10).toFixed(1)
  return `${degrees}° ${String(minutes).padStart(2, '0')}' ${seconds.padStart(4, '0')}" ${direction}`
}

export function formatCoordinates(
  lat: number,
  lng: number,
  format: CoordinateFormat = 'DD',
): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '-'
  if (format === 'DMS') {
    return `${toDmsPart(lat, 'N', 'S')}, ${toDmsPart(lng, 'E', 'W')}`
  }
  return formatDecimalDegrees(lat, lng)
}
