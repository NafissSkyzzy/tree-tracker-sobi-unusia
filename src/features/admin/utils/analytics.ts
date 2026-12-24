import type { AdminAnalyticsRow } from '@/features/admin/api/treesAdminApi'
import {
  STUDY_PROGRAM_OPTIONS,
  TREE_SPECIES_OPTIONS,
} from '@/features/participant/constants/formOptions'
import { SPECIES_MARKER_COLORS } from '@/features/plantings/constants/mapStyles'
import type { TreeSpecies, TreeStatus } from '@/types'
import { getJakartaYearMonth } from '@/utils/date'

export type AnalyticsPeriod =
  | 'all'
  | 'this_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'this_year'

export const ANALYTICS_PERIOD_OPTIONS: readonly { value: AnalyticsPeriod; label: string }[] = [
  { value: 'all', label: 'Semua waktu' },
  { value: 'this_month', label: 'Bulan ini' },
  { value: 'last_3_months', label: '3 bulan terakhir' },
  { value: 'last_6_months', label: '6 bulan terakhir' },
  { value: 'this_year', label: 'Tahun ini' },
]

export interface SpeciesDatum {
  species: TreeSpecies
  count: number
  fill: string
}

export interface StudyProgramDatum {
  studyProgram: string
  count: number
}

export interface MonthlyDatum {
  monthKey: string
  label: string
  count: number
}

export interface StatusDatum {
  status: TreeStatus
  label: string
  count: number
  sharePercent: number
  fill: string
}

export interface AnalyticsSummary {
  totalTrees: number
  verifiedTrees: number
  rejectedTrees: number
  pendingTrees: number
  uniqueParticipants: number
  speciesData: readonly SpeciesDatum[]
  studyProgramData: readonly StudyProgramDatum[]
  monthlyData: readonly MonthlyDatum[]
  statusData: readonly StatusDatum[]
  rangeLabel: string
}

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const

const MAX_CONTIGUOUS_MONTHS = 24

function toMonthIndex(year: number, month: number): number {
  return year * 12 + (month - 1)
}

function fromMonthIndex(index: number): { year: number; month: number } {
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return { year, month }
}

function formatMonthKey(index: number): string {
  const { year, month } = fromMonthIndex(index)
  return `${year}-${String(month).padStart(2, '0')}`
}

function formatMonthLabel(index: number): string {
  const { year, month } = fromMonthIndex(index)
  const shortName = MONTH_SHORT_ID[month - 1] ?? String(month)
  return `${shortName} ${year}`
}

// Parse YYYY-MM-DD as calendar integers to avoid UTC timezone drift.
export function parsePlantedMonthIndex(plantedAt: string): number | null {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(plantedAt)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null
  }

  return toMonthIndex(year, month)
}

export function getPeriodBounds(
  period: AnalyticsPeriod,
  referenceDate: Date = new Date(),
): { start: number; end: number } | null {
  const { year: currentYear, month: currentMonth } = getJakartaYearMonth(referenceDate)
  const currentIndex = toMonthIndex(currentYear, currentMonth)

  switch (period) {
    case 'all':
      return null
    case 'this_month':
      return { start: currentIndex, end: currentIndex }
    case 'last_3_months':
      return { start: currentIndex - 2, end: currentIndex }
    case 'last_6_months':
      return { start: currentIndex - 5, end: currentIndex }
    case 'this_year':
      return { start: toMonthIndex(currentYear, 1), end: currentIndex }
  }
}

export function buildAnalyticsSummary(
  rows: readonly AdminAnalyticsRow[],
  period: AnalyticsPeriod,
  referenceDate: Date = new Date(),
): AnalyticsSummary {
  const bounds = getPeriodBounds(period, referenceDate)
  const filteredRows: Array<{ row: AdminAnalyticsRow; monthIndex: number | null }> = []

  for (const row of rows) {
    const monthIndex = parsePlantedMonthIndex(row.plantedAt)
    if (bounds !== null) {
      if (monthIndex === null || monthIndex < bounds.start || monthIndex > bounds.end) {
        continue
      }
    }
    filteredRows.push({ row, monthIndex })
  }

  let verifiedTrees = 0
  let rejectedTrees = 0
  let pendingTrees = 0
  const participantKeys = new Set<string>()
  const speciesCounts = new Map<TreeSpecies, number>()
  const studyProgramCounts = new Map<string, number>()
  const monthlyCounts = new Map<number, number>()

  for (const species of TREE_SPECIES_OPTIONS) {
    speciesCounts.set(species, 0)
  }
  for (const program of STUDY_PROGRAM_OPTIONS) {
    studyProgramCounts.set(program, 0)
  }

  let minMonthIndex: number | null = null
  let maxMonthIndex: number | null = null

  for (const { row, monthIndex } of filteredRows) {
    if (row.status === 'verified') verifiedTrees += 1
    if (row.status === 'rejected') rejectedTrees += 1
    if (row.status === 'pending') pendingTrees += 1

    if (row.participantKey.length > 0) {
      participantKeys.add(row.participantKey)
    }

    speciesCounts.set(
      row.speciesCommonName,
      (speciesCounts.get(row.speciesCommonName) ?? 0) + 1,
    )
    studyProgramCounts.set(
      row.studyProgram,
      (studyProgramCounts.get(row.studyProgram) ?? 0) + 1,
    )

    if (monthIndex !== null) {
      monthlyCounts.set(monthIndex, (monthlyCounts.get(monthIndex) ?? 0) + 1)
      if (minMonthIndex === null || monthIndex < minMonthIndex) minMonthIndex = monthIndex
      if (maxMonthIndex === null || monthIndex > maxMonthIndex) maxMonthIndex = monthIndex
    }
  }

  const totalTrees = filteredRows.length

  const speciesData: SpeciesDatum[] = TREE_SPECIES_OPTIONS.map((species) => ({
    species,
    count: speciesCounts.get(species) ?? 0,
    fill: SPECIES_MARKER_COLORS[species].fill,
  }))

  const studyProgramOrder = new Map<string, number>(
    STUDY_PROGRAM_OPTIONS.map((program, index) => [program, index]),
  )
  const studyProgramData: StudyProgramDatum[] = Array.from(studyProgramCounts.entries())
    .map(([studyProgram, count]) => ({ studyProgram, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      const indexA = studyProgramOrder.get(a.studyProgram) ?? Number.MAX_SAFE_INTEGER
      const indexB = studyProgramOrder.get(b.studyProgram) ?? Number.MAX_SAFE_INTEGER
      return indexA - indexB
    })

  const monthlyData: MonthlyDatum[] = []
  if (bounds !== null) {
    for (let idx = bounds.start; idx <= bounds.end; idx += 1) {
      monthlyData.push({
        monthKey: formatMonthKey(idx),
        label: formatMonthLabel(idx),
        count: monthlyCounts.get(idx) ?? 0,
      })
    }
  } else if (minMonthIndex !== null && maxMonthIndex !== null) {
    const span = maxMonthIndex - minMonthIndex + 1
    if (span <= MAX_CONTIGUOUS_MONTHS) {
      for (let idx = minMonthIndex; idx <= maxMonthIndex; idx += 1) {
        monthlyData.push({
          monthKey: formatMonthKey(idx),
          label: formatMonthLabel(idx),
          count: monthlyCounts.get(idx) ?? 0,
        })
      }
    } else {
      const sortedIndices = Array.from(monthlyCounts.keys()).sort((a, b) => a - b)
      for (const idx of sortedIndices) {
        monthlyData.push({
          monthKey: formatMonthKey(idx),
          label: formatMonthLabel(idx),
          count: monthlyCounts.get(idx) ?? 0,
        })
      }
    }
  }

  const percentOf = (count: number): number =>
    totalTrees > 0 ? Math.round((count / totalTrees) * 1000) / 10 : 0

  const statusData: StatusDatum[] = [
    {
      status: 'verified',
      label: 'Terverifikasi',
      count: verifiedTrees,
      sharePercent: percentOf(verifiedTrees),
      fill: '#174e35',
    },
    {
      status: 'rejected',
      label: 'Ditolak',
      count: rejectedTrees,
      sharePercent: percentOf(rejectedTrees),
      fill: '#8c2d19',
    },
  ]

  if (pendingTrees > 0) {
    statusData.push({
      status: 'pending',
      label: 'Menunggu Pemeriksaan',
      count: pendingTrees,
      sharePercent: percentOf(pendingTrees),
      fill: '#7a4f01',
    })
  }

  let rangeLabel = 'Seluruh periode tercatat'
  if (bounds !== null) {
    rangeLabel =
      bounds.start === bounds.end
        ? formatMonthLabel(bounds.start)
        : `${formatMonthLabel(bounds.start)} s.d. ${formatMonthLabel(bounds.end)}`
  } else if (minMonthIndex !== null && maxMonthIndex !== null) {
    rangeLabel =
      minMonthIndex === maxMonthIndex
        ? formatMonthLabel(minMonthIndex)
        : `${formatMonthLabel(minMonthIndex)} s.d. ${formatMonthLabel(maxMonthIndex)}`
  }

  return {
    totalTrees,
    verifiedTrees,
    rejectedTrees,
    pendingTrees,
    uniqueParticipants: participantKeys.size,
    speciesData,
    studyProgramData,
    monthlyData,
    statusData,
    rangeLabel,
  }
}
