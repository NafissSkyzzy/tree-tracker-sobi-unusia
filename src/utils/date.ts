export const JAKARTA_TIME_ZONE = 'Asia/Jakarta'

const ISO_DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const JAKARTA_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: JAKARTA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function formatDateTimeId(
  iso: string,
  timeStyle: 'short' | 'medium' = 'short',
): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle,
    timeZone: JAKARTA_TIME_ZONE,
  })
}

/**
 * Returns today's YYYY-MM-DD calendar date in Asia/Jakarta (WIB, UTC+7)
 * regardless of the host device timezone.
 */
export function getJakartaTodayIso(referenceDate: Date = new Date()): string {
  const parts = JAKARTA_DATE_FORMATTER.formatToParts(referenceDate)
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970'
  const month = parts.find((part) => part.type === 'month')?.value ?? '01'
  const day = parts.find((part) => part.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

/**
 * Returns the calendar year and 1-based month in Asia/Jakarta (WIB, UTC+7)
 * regardless of the host device timezone.
 */
export function getJakartaYearMonth(referenceDate: Date = new Date()): {
  year: number
  month: number
} {
  const parts = JAKARTA_DATE_FORMATTER.formatToParts(referenceDate)
  const year = Number(parts.find((part) => part.type === 'year')?.value ?? '0')
  const month = Number(parts.find((part) => part.type === 'month')?.value ?? '0')
  return { year, month }
}

/**
 * Validates a YYYY-MM-DD calendar date against fixed inclusive bounds without
 * local-timezone drift (identical across browser, Node, and PostgreSQL DATE checks).
 */
export function isValidPlantedDateInRange(
  dateStr: string,
  minDate: string,
  maxDate: string,
): boolean {
  const trimmed = dateStr.trim()
  const match = ISO_DATE_ONLY_PATTERN.exec(trimmed)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false
  }

  return trimmed >= minDate && trimmed <= maxDate
}
