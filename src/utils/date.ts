export function formatDateTimeId(
  iso: string,
  timeStyle: 'short' | 'medium' = 'short',
): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle,
  })
}
