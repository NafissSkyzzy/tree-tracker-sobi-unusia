import type { Workbook, Worksheet } from 'exceljs'
import {
  fetchAllTreesForExport,
  type ExportTreesFilter,
  type FetchAllTreesOptions,
} from '@/features/admin/api/exportAdminApi'
import { TREE_STATUS_META } from '@/features/admin/constants/statusMeta'
import { groupRecordsByParticipant } from '@/features/admin/utils/participants'
import {
  escapeCsvField,
  escapeCsvTextIdentifier,
  formatSpreadsheetTextCell,
  sanitizeSpreadsheetText,
  withUtf8Bom,
} from '@/features/admin/utils/spreadsheetSanitize'
import {
  STUDY_PROGRAM_OPTIONS,
  TREE_SPECIES_OPTIONS,
} from '@/features/participant/constants/formOptions'
import type { TreeRecord, TreeSpecies, TreeStatus } from '@/types'

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const CSV_MIME_TYPE = 'text/csv;charset=utf-8'

export const DATA_POHON_SHEET_NAME = 'Data Pohon'
export const REKAP_PESERTA_SHEET_NAME = 'Rekap Peserta'
export const RINGKASAN_SHEET_NAME = 'Ringkasan'

const PHOTO_ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp'])
const ISO_DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const CRLF = '\r\n'

// Palette aligned with .admin-theme / DESIGN.md (forest green, cream, muted border, ink).
const COLOR_HEADER_BG = 'FF174E35'
const COLOR_HEADER_TEXT = 'FFFFFDEB'
const COLOR_SECTION_BG = 'FFE6EFEA'
const COLOR_SECTION_TEXT = 'FF174E35'
const COLOR_BORDER = 'FFD4D9D2'
const COLOR_INK = 'FF141A16'
const COLOR_MUTED = 'FF536057'

const WIB_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

export const TREE_EXPORT_HEADERS = [
  'No.',
  'Tracking Code',
  'Nama Peserta',
  'NIM',
  'Program Studi',
  'Jenis Pohon',
  'Latitude',
  'Longitude',
  'Akurasi GPS (meter)',
  'Waktu Pengambilan GPS',
  'Tanggal Penanaman',
  'Nama File Foto',
  'Catatan',
  'Status',
  'Pemeriksa',
  'Waktu Pemeriksaan',
  'Catatan Pemeriksaan',
  'Dibuat Pada',
  'Diperbarui Pada',
] as const

const PARTICIPANT_RECAP_HEADERS = [
  'No.',
  'Nama Peserta',
  'NIM',
  'Program Studi',
  'Total Pohon',
  'Terverifikasi',
  'Ditolak',
  'Menunggu Pemeriksaan',
  'Mahoni',
  'Sengon',
  'Nangka',
  'Variasi Nama',
  'Variasi Program Studi',
] as const

const DATA_POHON_COLUMN_WIDTHS = [
  6, 21, 26, 18, 24, 14, 14, 14, 19, 25, 18, 26, 36, 21, 38, 25, 32, 25, 25,
] as const

const REKAP_PESERTA_COLUMN_WIDTHS = [
  6, 26, 18, 24, 13, 14, 11, 22, 11, 11, 11, 30, 30,
] as const

export interface ExportGeneratedResult {
  blob: Blob
  rowCount: number
}

export interface SpreadsheetExportOptions {
  reviewerNames?: Readonly<Record<string, string>> | ReadonlyMap<string, string> | undefined
}

function isReviewerMap(
  value: Readonly<Record<string, string>> | ReadonlyMap<string, string>,
): value is ReadonlyMap<string, string> {
  return value instanceof Map
}

function resolveReviewerLabel(
  reviewedBy: string | null | undefined,
  reviewerNames?: Readonly<Record<string, string>> | ReadonlyMap<string, string> | undefined,
): string {
  if (!reviewedBy) return ''
  const id = reviewedBy.trim()
  if (!id) return ''
  if (!reviewerNames) return id
  if (isReviewerMap(reviewerNames)) {
    return reviewerNames.get(id) ?? id
  }
  if (id in reviewerNames) {
    const resolved = reviewerNames[id]?.trim()
    if (resolved) return resolved
  }
  return id
}

type ExcelJsNamespace = { Workbook: typeof Workbook }

function resolveExcelJsNamespace(mod: unknown): ExcelJsNamespace {
  if (typeof mod === 'object' && mod !== null) {
    if ('Workbook' in mod && typeof mod.Workbook === 'function') {
      return mod as ExcelJsNamespace
    }
    if ('default' in mod) {
      const def = mod.default
      if (
        typeof def === 'object' &&
        def !== null &&
        'Workbook' in def &&
        typeof def.Workbook === 'function'
      ) {
        return def as ExcelJsNamespace
      }
    }
  }
  throw new Error('Modul ExcelJS gagal dimuat.')
}

async function createWorkbook(): Promise<Workbook> {
  // Dynamic import keeps exceljs out of the initial application bundle.
  const loaded = await import('exceljs')
  const { Workbook: WorkbookCtor } = resolveExcelJsNamespace(loaded)
  return new WorkbookCtor()
}

/**
 * Formats an ISO timestamp string into unambiguous WIB (Asia/Jakarta, UTC+7).
 * Example output: "2026-05-01 09:15:30 WIB".
 */
export function formatTimestampWib(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return sanitizeSpreadsheetText(iso)
  }

  const parts = WIB_FORMATTER.formatToParts(date)
  const getPart = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? ''

  const rawHour = getPart('hour')
  const hour = rawHour === '24' ? '00' : rawHour
  return `${getPart('year')}-${getPart('month')}-${getPart('day')} ${hour}:${getPart('minute')}:${getPart('second')} WIB`
}

function parsePlantedDateUtc(dateStr: string): Date | null {
  const match = ISO_DATE_ONLY_PATTERN.exec(dateStr.trim())
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date
}

/**
 * Builds the deterministic filename shared by Excel, CSV, and the upcoming photo ZIP exporter.
 * Uses the sanitized tracking code and actual image extension from photoStoragePath when available.
 */
export function buildPhotoExportFilename(
  trackingCode: string,
  photoStoragePath: string,
): string {
  const trimmedCode = trackingCode.trim().toUpperCase()
  const safeCode =
    trimmedCode.replace(/[^A-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'POHON'

  const trimmedPath = photoStoragePath.trim()
  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(trimmedPath)
  const rawExt = extMatch?.[1]?.toLowerCase() ?? ''
  if (PHOTO_ALLOWED_EXTENSIONS.has(rawExt)) {
    return `${safeCode}.${rawExt}`
  }

  return trimmedPath.length > 0 ? safeCode : ''
}

function getStatusLabel(status: TreeStatus): string {
  return TREE_STATUS_META[status]?.label ?? status
}

function styleHeaderRow(sheet: Worksheet, rowIndex: number, columnCount: number): void {
  const row = sheet.getRow(rowIndex)
  row.height = 26
  for (let col = 1; col <= columnCount; col += 1) {
    const cell = row.getCell(col)
    cell.font = { bold: true, color: { argb: COLOR_HEADER_TEXT }, size: 11 }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLOR_HEADER_BG },
    }
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
    cell.border = {
      top: { style: 'thin', color: { argb: COLOR_HEADER_BG } },
      left: { style: 'thin', color: { argb: COLOR_BORDER } },
      bottom: { style: 'medium', color: { argb: COLOR_HEADER_BG } },
      right: { style: 'thin', color: { argb: COLOR_BORDER } },
    }
  }
}

function styleSubHeaderRow(sheet: Worksheet, rowIndex: number, columnCount: number): void {
  const row = sheet.getRow(rowIndex)
  row.height = 22
  for (let col = 1; col <= columnCount; col += 1) {
    const cell = row.getCell(col)
    cell.font = { bold: true, color: { argb: COLOR_SECTION_TEXT }, size: 10.5 }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLOR_SECTION_BG },
    }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
    cell.border = {
      top: { style: 'thin', color: { argb: COLOR_BORDER } },
      bottom: { style: 'thin', color: { argb: COLOR_BORDER } },
      left: { style: 'thin', color: { argb: COLOR_BORDER } },
      right: { style: 'thin', color: { argb: COLOR_BORDER } },
    }
  }
}

function applyBodyCellBorder(sheet: Worksheet, rowIndex: number, columnCount: number): void {
  const row = sheet.getRow(rowIndex)
  for (let col = 1; col <= columnCount; col += 1) {
    const cell = row.getCell(col)
    cell.border = {
      bottom: { style: 'thin', color: { argb: COLOR_BORDER } },
      left: { style: 'thin', color: { argb: COLOR_BORDER } },
      right: { style: 'thin', color: { argb: COLOR_BORDER } },
    }
  }
}

function setColumnWidths(sheet: Worksheet, widths: readonly number[]): void {
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width
  })
}

function populateDataPohonSheet(
  workbook: Workbook,
  data: readonly TreeRecord[],
  reviewerNames?: SpreadsheetExportOptions['reviewerNames'],
): void {
  const sheet = workbook.addWorksheet(DATA_POHON_SHEET_NAME, {
    views: [{ state: 'frozen', ySplit: 1 }],
  })

  sheet.addRow([...TREE_EXPORT_HEADERS])
  styleHeaderRow(sheet, 1, TREE_EXPORT_HEADERS.length)
  setColumnWidths(sheet, DATA_POHON_COLUMN_WIDTHS)

  data.forEach((record, index) => {
    const trackingCell = formatSpreadsheetTextCell(record.trackingCode)
    const nimCell = formatSpreadsheetTextCell(record.nim)
    const photoFilenameCell = formatSpreadsheetTextCell(
      buildPhotoExportFilename(record.trackingCode, record.photoStoragePath),
    )
    const reviewerCell = formatSpreadsheetTextCell(
      resolveReviewerLabel(record.reviewedBy, reviewerNames),
    )
    const plantedDate = parsePlantedDateUtc(record.plantedAt)

    const row = sheet.addRow([
      index + 1,
      trackingCell.value,
      sanitizeSpreadsheetText(record.fullName),
      nimCell.value,
      sanitizeSpreadsheetText(record.studyProgram),
      sanitizeSpreadsheetText(record.speciesCommonName),
      Number.isFinite(record.coordinates.latitude) ? record.coordinates.latitude : null,
      Number.isFinite(record.coordinates.longitude) ? record.coordinates.longitude : null,
      Number.isFinite(record.coordinates.accuracyMeters)
        ? record.coordinates.accuracyMeters
        : null,
      formatTimestampWib(record.gpsCapturedAt),
      plantedDate ?? sanitizeSpreadsheetText(record.plantedAt),
      photoFilenameCell.value,
      sanitizeSpreadsheetText(record.notes),
      getStatusLabel(record.status),
      reviewerCell.value,
      formatTimestampWib(record.reviewedAt),
      sanitizeSpreadsheetText(record.reviewNote),
      formatTimestampWib(record.createdAt),
      formatTimestampWib(record.updatedAt),
    ])

    row.alignment = { vertical: 'middle' }
    row.getCell(1).numFmt = '0'
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(2).numFmt = trackingCell.numberFormat
    row.getCell(4).numFmt = nimCell.numberFormat
    row.getCell(7).numFmt = '0.000000'
    row.getCell(8).numFmt = '0.000000'
    row.getCell(9).numFmt = '0.00'
    row.getCell(10).numFmt = '@'
    row.getCell(11).numFmt = plantedDate ? 'yyyy-mm-dd' : '@'
    row.getCell(12).numFmt = photoFilenameCell.numberFormat
    row.getCell(13).alignment = { vertical: 'middle', wrapText: true }
    row.getCell(15).numFmt = reviewerCell.numberFormat
    row.getCell(16).numFmt = '@'
    row.getCell(17).alignment = { vertical: 'middle', wrapText: true }
    row.getCell(18).numFmt = '@'
    row.getCell(19).numFmt = '@'

    applyBodyCellBorder(sheet, row.number, TREE_EXPORT_HEADERS.length)
  })

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, data.length + 1), column: TREE_EXPORT_HEADERS.length },
  }
}

function populateRekapPesertaSheet(
  workbook: Workbook,
  participants: ReturnType<typeof groupRecordsByParticipant>['participants'],
): void {
  const sheet = workbook.addWorksheet(REKAP_PESERTA_SHEET_NAME, {
    views: [{ state: 'frozen', ySplit: 1 }],
  })

  sheet.addRow([...PARTICIPANT_RECAP_HEADERS])
  styleHeaderRow(sheet, 1, PARTICIPANT_RECAP_HEADERS.length)
  setColumnWidths(sheet, REKAP_PESERTA_COLUMN_WIDTHS)

  participants.forEach((participant, index) => {
    let mahoniCount = 0
    let sengonCount = 0
    let nangkaCount = 0

    for (const tree of participant.trees) {
      if (tree.speciesCommonName === 'Mahoni') mahoniCount += 1
      else if (tree.speciesCommonName === 'Sengon') sengonCount += 1
      else if (tree.speciesCommonName === 'Nangka') nangkaCount += 1
    }

    const nimCell = formatSpreadsheetTextCell(participant.nim)
    const nameVariantsText =
      participant.nameVariants.length > 1 ? participant.nameVariants.join('; ') : ''
    const programVariantsText =
      participant.studyProgramVariants.length > 1
        ? participant.studyProgramVariants.join('; ')
        : ''

    const row = sheet.addRow([
      index + 1,
      sanitizeSpreadsheetText(participant.fullName),
      nimCell.value,
      sanitizeSpreadsheetText(participant.studyProgram),
      participant.totalTrees,
      participant.verifiedTrees,
      participant.rejectedTrees,
      participant.pendingTrees,
      mahoniCount,
      sengonCount,
      nangkaCount,
      sanitizeSpreadsheetText(nameVariantsText),
      sanitizeSpreadsheetText(programVariantsText),
    ])

    row.alignment = { vertical: 'middle' }
    row.getCell(1).numFmt = '0'
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(3).numFmt = nimCell.numberFormat
    for (let col = 5; col <= 11; col += 1) {
      const cell = row.getCell(col)
      cell.numFmt = '#,##0'
      cell.alignment = { vertical: 'middle', horizontal: 'right' }
    }
    row.getCell(12).alignment = { vertical: 'middle', wrapText: true }
    row.getCell(13).alignment = { vertical: 'middle', wrapText: true }

    applyBodyCellBorder(sheet, row.number, PARTICIPANT_RECAP_HEADERS.length)
  })

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: {
      row: Math.max(1, participants.length + 1),
      column: PARTICIPANT_RECAP_HEADERS.length,
    },
  }
}

function addSummarySectionRows(
  sheet: Worksheet,
  sectionTitle: string,
  labelHeader: string,
  entries: readonly { label: string; count: number }[],
  total: number,
): void {
  const titleRow = sheet.addRow([sectionTitle, '', ''])
  sheet.mergeCells(titleRow.number, 1, titleRow.number, 3)
  styleSubHeaderRow(sheet, titleRow.number, 3)

  const headerRow = sheet.addRow([labelHeader, 'Jumlah', 'Persentase'])
  styleHeaderRow(sheet, headerRow.number, 3)
  headerRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' }
  headerRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' }

  for (const entry of entries) {
    const share = total > 0 ? entry.count / total : 0
    const row = sheet.addRow([sanitizeSpreadsheetText(entry.label), entry.count, share])
    row.alignment = { vertical: 'middle' }
    row.getCell(2).numFmt = '#,##0'
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(3).numFmt = '0.0%'
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' }
    applyBodyCellBorder(sheet, row.number, 3)
  }

  sheet.addRow(['', '', ''])
}

function populateRingkasanSheet(
  workbook: Workbook,
  data: readonly TreeRecord[],
  stats: ReturnType<typeof groupRecordsByParticipant>['stats'],
): void {
  const sheet = workbook.addWorksheet(RINGKASAN_SHEET_NAME)
  setColumnWidths(sheet, [34, 16, 16])

  const titleRow = sheet.addRow(['Ringkasan Export Tree Tracker', '', ''])
  sheet.mergeCells(titleRow.number, 1, titleRow.number, 3)
  titleRow.height = 28
  titleRow.getCell(1).font = { bold: true, size: 14, color: { argb: COLOR_HEADER_TEXT } }
  titleRow.getCell(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: COLOR_HEADER_BG },
  }
  titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' }

  const noteRow = sheet.addRow([
    'Seluruh angka dihitung dari data hasil filter export.',
    '',
    '',
  ])
  sheet.mergeCells(noteRow.number, 1, noteRow.number, 3)
  noteRow.height = 20
  noteRow.getCell(1).font = { italic: true, size: 10, color: { argb: COLOR_MUTED } }
  noteRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' }

  sheet.addRow(['', '', ''])

  const overviewTitle = sheet.addRow(['Statistik Utama', '', ''])
  sheet.mergeCells(overviewTitle.number, 1, overviewTitle.number, 2)
  styleSubHeaderRow(sheet, overviewTitle.number, 2)

  const overviewHeader = sheet.addRow(['Indikator', 'Jumlah'])
  styleHeaderRow(sheet, overviewHeader.number, 2)
  overviewHeader.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' }

  const totalRow = sheet.addRow(['Total Catatan Pohon', data.length])
  totalRow.getCell(1).font = { bold: true, color: { argb: COLOR_INK } }
  totalRow.getCell(2).numFmt = '#,##0'
  totalRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' }
  applyBodyCellBorder(sheet, totalRow.number, 2)

  const uniqueParticipantsRow = sheet.addRow([
    'Total Peserta Unik (berdasarkan NIM)',
    stats.totalParticipants,
  ])
  uniqueParticipantsRow.getCell(1).font = { bold: true, color: { argb: COLOR_INK } }
  uniqueParticipantsRow.getCell(2).numFmt = '#,##0'
  uniqueParticipantsRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' }
  applyBodyCellBorder(sheet, uniqueParticipantsRow.number, 2)

  sheet.addRow(['', '', ''])

  const totalTrees = data.length
  addSummarySectionRows(
    sheet,
    'Berdasarkan Status',
    'Status',
    [
      { label: getStatusLabel('verified'), count: stats.verifiedTrees },
      { label: getStatusLabel('rejected'), count: stats.rejectedTrees },
      { label: getStatusLabel('pending'), count: stats.pendingTrees },
    ],
    totalTrees,
  )

  const speciesCounts = new Map<TreeSpecies, number>()
  for (const species of TREE_SPECIES_OPTIONS) {
    speciesCounts.set(species, 0)
  }
  const programCounts = new Map<string, number>()
  for (const program of STUDY_PROGRAM_OPTIONS) {
    programCounts.set(program, 0)
  }

  for (const record of data) {
    speciesCounts.set(
      record.speciesCommonName,
      (speciesCounts.get(record.speciesCommonName) ?? 0) + 1,
    )
    const programKey = record.studyProgram.trim() || '(Tidak diisi)'
    programCounts.set(programKey, (programCounts.get(programKey) ?? 0) + 1)
  }

  addSummarySectionRows(
    sheet,
    'Berdasarkan Jenis Pohon',
    'Jenis Pohon',
    Array.from(speciesCounts.entries()).map(([label, count]) => ({ label, count })),
    totalTrees,
  )

  const officialProgramOrder = new Map<string, number>(
    STUDY_PROGRAM_OPTIONS.map((program, idx) => [program, idx]),
  )
  const programEntries = Array.from(programCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      const idxA = officialProgramOrder.get(a.label) ?? Number.MAX_SAFE_INTEGER
      const idxB = officialProgramOrder.get(b.label) ?? Number.MAX_SAFE_INTEGER
      if (idxA !== idxB) return idxA - idxB
      return a.label.localeCompare(b.label, 'id')
    })

  addSummarySectionRows(
    sheet,
    'Berdasarkan Program Studi',
    'Program Studi',
    programEntries,
    totalTrees,
  )
}

/**
 * Generates an Excel workbook (.xlsx) Blob with 3 sheets:
 * "Data Pohon", "Rekap Peserta", and "Ringkasan".
 * Loads exceljs lazily via dynamic import.
 */
export async function generateTreesExcel(
  data: readonly TreeRecord[],
  options: SpreadsheetExportOptions = {},
): Promise<Blob> {
  const workbook = await createWorkbook()
  workbook.creator = 'TREE TRACKER'
  workbook.created = new Date()

  const { participants, stats } = groupRecordsByParticipant(data)

  populateDataPohonSheet(workbook, data, options.reviewerNames)
  populateRekapPesertaSheet(workbook, participants)
  populateRingkasanSheet(workbook, data, stats)

  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer], { type: XLSX_MIME_TYPE })
}

/**
 * Builds RFC 4180 CSV content prefixed with UTF-8 BOM from tree records.
 * Columns and photo filenames match Sheet 1 ("Data Pohon") of the Excel export.
 */
export function buildTreesCsvContent(
  data: readonly TreeRecord[],
  options: SpreadsheetExportOptions = {},
): string {
  const lines: string[] = [
    TREE_EXPORT_HEADERS.map((header) => escapeCsvField(header)).join(','),
  ]

  data.forEach((record, index) => {
    const photoFilename = buildPhotoExportFilename(
      record.trackingCode,
      record.photoStoragePath,
    )
    const fields = [
      escapeCsvField(index + 1),
      escapeCsvTextIdentifier(record.trackingCode),
      escapeCsvField(record.fullName),
      escapeCsvTextIdentifier(record.nim),
      escapeCsvField(record.studyProgram),
      escapeCsvField(record.speciesCommonName),
      escapeCsvField(record.coordinates.latitude),
      escapeCsvField(record.coordinates.longitude),
      escapeCsvField(record.coordinates.accuracyMeters),
      escapeCsvField(formatTimestampWib(record.gpsCapturedAt)),
      escapeCsvField(record.plantedAt),
      escapeCsvTextIdentifier(photoFilename),
      escapeCsvField(record.notes),
      escapeCsvField(getStatusLabel(record.status)),
      escapeCsvTextIdentifier(resolveReviewerLabel(record.reviewedBy, options.reviewerNames)),
      escapeCsvField(formatTimestampWib(record.reviewedAt)),
      escapeCsvField(record.reviewNote),
      escapeCsvField(formatTimestampWib(record.createdAt)),
      escapeCsvField(formatTimestampWib(record.updatedAt)),
    ]
    lines.push(fields.join(','))
  })

  return withUtf8Bom(lines.join(CRLF))
}

/**
 * Generates a UTF-8 BOM CSV Blob matching Sheet 1 ("Data Pohon") of the Excel export.
 */
export function generateTreesCsv(
  data: readonly TreeRecord[],
  options: SpreadsheetExportOptions = {},
): Blob {
  return new Blob([buildTreesCsvContent(data, options)], { type: CSV_MIME_TYPE })
}

/**
 * Thin orchestration helper that loads rows via fetchAllTreesForExport() and generates a CSV Blob.
 */
export async function fetchAndGenerateTreesCsv(
  filter: ExportTreesFilter = {},
  options: FetchAllTreesOptions & SpreadsheetExportOptions = {},
): Promise<ExportGeneratedResult> {
  const rows = await fetchAllTreesForExport(filter, options)
  return { blob: generateTreesCsv(rows, options), rowCount: rows.length }
}

/**
 * Thin orchestration helper that loads rows via fetchAllTreesForExport() and generates an Excel Blob.
 */
export async function fetchAndGenerateTreesExcel(
  filter: ExportTreesFilter = {},
  options: FetchAllTreesOptions & SpreadsheetExportOptions = {},
): Promise<ExportGeneratedResult> {
  const rows = await fetchAllTreesForExport(filter, options)
  return { blob: await generateTreesExcel(rows, options), rowCount: rows.length }
}

/**
 * Triggers a browser file download for a generated export Blob and cleans up the object URL.
 */
export function downloadExportFile(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') {
    throw new Error('Unduhan file hanya dapat dijalankan di browser.')
  }

  const trimmedName = filename.trim()
  if (trimmedName.length === 0) {
    throw new Error('Nama file export wajib diisi.')
  }

  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = trimmedName
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl)
  }, 1000)
}
