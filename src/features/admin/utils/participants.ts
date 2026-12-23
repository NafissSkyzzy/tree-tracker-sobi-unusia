import type { AdminParticipantTreeRecord } from '@/features/admin/api/treesAdminApi'

export interface ParticipantSummary {
  nimKey: string
  fullName: string
  nim: string
  studyProgram: string
  nameVariants: readonly string[]
  studyProgramVariants: readonly string[]
  totalTrees: number
  verifiedTrees: number
  rejectedTrees: number
  pendingTrees: number
  latestCreatedAt: string
  trees: readonly AdminParticipantTreeRecord[]
}

export interface ParticipantAggregateStats {
  totalParticipants: number
  totalTrees: number
  verifiedTrees: number
  rejectedTrees: number
  pendingTrees: number
}

export function normalizeNimKey(nim: string): string {
  return nim.trim().toUpperCase()
}

// Groups planting records by normalized NIM (records arrive sorted by created_at DESC).
// The most recent record provides the displayed primary name and study program.
export function groupRecordsByParticipant(records: readonly AdminParticipantTreeRecord[]): {
  participants: ParticipantSummary[]
  stats: ParticipantAggregateStats
} {
  const byNim = new Map<
    string,
    {
      nimKey: string
      fullName: string
      nim: string
      studyProgram: string
      nameSet: Set<string>
      programSet: Set<string>
      verifiedTrees: number
      rejectedTrees: number
      pendingTrees: number
      latestCreatedAt: string
      trees: AdminParticipantTreeRecord[]
    }
  >()

  let verifiedTotal = 0
  let rejectedTotal = 0
  let pendingTotal = 0

  for (const record of records) {
    if (record.status === 'verified') verifiedTotal += 1
    if (record.status === 'rejected') rejectedTotal += 1
    if (record.status === 'pending') pendingTotal += 1

    const trimmedNim = record.nim.trim()
    const normalized = normalizeNimKey(trimmedNim)
    const nimKey = normalized.length > 0 ? normalized : `RECORD:${record.id}`
    const trimmedName = record.fullName.trim()
    const trimmedProgram = record.studyProgram.trim()

    let group = byNim.get(nimKey)
    if (!group) {
      group = {
        nimKey,
        fullName: trimmedName,
        nim: trimmedNim,
        studyProgram: trimmedProgram,
        nameSet: new Set<string>(),
        programSet: new Set<string>(),
        verifiedTrees: 0,
        rejectedTrees: 0,
        pendingTrees: 0,
        latestCreatedAt: record.createdAt,
        trees: [],
      }
      byNim.set(nimKey, group)
    } else if (Date.parse(record.createdAt) > Date.parse(group.latestCreatedAt)) {
      group.fullName = trimmedName
      group.nim = trimmedNim
      group.studyProgram = trimmedProgram
      group.latestCreatedAt = record.createdAt
    }

    if (trimmedName.length > 0) group.nameSet.add(trimmedName)
    if (trimmedProgram.length > 0) group.programSet.add(trimmedProgram)
    if (record.status === 'verified') group.verifiedTrees += 1
    if (record.status === 'rejected') group.rejectedTrees += 1
    if (record.status === 'pending') group.pendingTrees += 1
    group.trees.push(record)
  }

  const participants: ParticipantSummary[] = Array.from(byNim.values())
    .map((group) => ({
      nimKey: group.nimKey,
      fullName: group.fullName,
      nim: group.nim,
      studyProgram: group.studyProgram,
      nameVariants: Array.from(group.nameSet),
      studyProgramVariants: Array.from(group.programSet),
      totalTrees: group.trees.length,
      verifiedTrees: group.verifiedTrees,
      rejectedTrees: group.rejectedTrees,
      pendingTrees: group.pendingTrees,
      latestCreatedAt: group.latestCreatedAt,
      trees: [...group.trees].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      ),
    }))
    .sort((a, b) => {
      if (b.totalTrees !== a.totalTrees) return b.totalTrees - a.totalTrees
      const timeDiff = Date.parse(b.latestCreatedAt) - Date.parse(a.latestCreatedAt)
      if (timeDiff !== 0) return timeDiff
      return a.fullName.localeCompare(b.fullName, 'id')
    })

  return {
    participants,
    stats: {
      totalParticipants: participants.length,
      totalTrees: records.length,
      verifiedTrees: verifiedTotal,
      rejectedTrees: rejectedTotal,
      pendingTrees: pendingTotal,
    },
  }
}
