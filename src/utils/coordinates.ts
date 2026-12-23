export type CoordinateFormat = 'DD' | 'DMS'

export function formatDecimalDegrees(lat: number, lng: number, precision = 4): string {
  const latHemisphere = lat >= 0 ? 'N' : 'S'
  const lngHemisphere = lng >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(precision)}° ${latHemisphere}, ${Math.abs(lng).toFixed(precision)}° ${lngHemisphere}`
}

function toDmsPart(value: number, positive: string, negative: string): string {
  const direction = value >= 0 ? positive : negative
  const abs = Math.abs(value)
  const degrees = Math.floor(abs)
  const minutesFloat = (abs - degrees) * 60
  const minutes = Math.floor(minutesFloat)
  const seconds = ((minutesFloat - minutes) * 60).toFixed(1)
  return `${degrees}° ${String(minutes).padStart(2, '0')}' ${seconds.padStart(4, '0')}" ${direction}`
}

export function formatCoordinates(
  lat: number,
  lng: number,
  format: CoordinateFormat = 'DD',
): string {
  if (format === 'DMS') {
    return `${toDmsPart(lat, 'N', 'S')}, ${toDmsPart(lng, 'E', 'W')}`
  }
  return formatDecimalDegrees(lat, lng)
}
