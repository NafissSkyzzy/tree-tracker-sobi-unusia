import { useCallback, useMemo, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  FormField,
  Input,
  PageHeader,
  Select,
  type TableColumn,
} from '@/components/ui'
import {
  getAdminParticipantRecords,
  type AdminParticipantTreeRecord,
} from '@/features/admin/api/treesAdminApi'
import { AdminKpiGrid, type AdminKpiItem } from '@/features/admin/components/AdminKpiGrid'
import { ParticipantDetailDrawer } from '@/features/admin/components/ParticipantDetailDrawer'
import { ADMIN_LOAD_STATUS_META } from '@/features/admin/constants/statusMeta'
import { useAdminQuery } from '@/features/admin/hooks/useAdminQuery'
import {
  groupRecordsByParticipant,
  type ParticipantSummary,
} from '@/features/admin/utils/participants'
import { STUDY_PROGRAM_OPTIONS } from '@/features/participant/constants/formOptions'

type StatusFilter = 'all' | 'has_verified' | 'has_rejected' | 'has_pending'

const INITIAL_RECORDS: AdminParticipantTreeRecord[] = []

export function AdminParticipantsPage() {
  const { status, data: records, errorMessage, refresh } = useAdminQuery(
    getAdminParticipantRecords,
    INITIAL_RECORDS,
    'Gagal memuat data peserta.',
  )

  const [query, setQuery] = useState('')
  const [studyProgramFilter, setStudyProgramFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [selectedNimKey, setSelectedNimKey] = useState<string | null>(null)

  const { participants, stats } = useMemo(
    () => groupRecordsByParticipant(records),
    [records],
  )

  const filteredParticipants = useMemo(() => {
    const q = query.trim().toLowerCase()
    return participants.filter((participant) => {
      if (
        studyProgramFilter !== 'all' &&
        !participant.studyProgramVariants.includes(studyProgramFilter)
      ) {
        return false
      }
      if (statusFilter === 'has_verified' && participant.verifiedTrees === 0) return false
      if (statusFilter === 'has_rejected' && participant.rejectedTrees === 0) return false
      if (statusFilter === 'has_pending' && participant.pendingTrees === 0) return false
      if (!q) return true

      return (
        participant.nim.toLowerCase().includes(q) ||
        participant.nameVariants.some((name) => name.toLowerCase().includes(q))
      )
    })
  }, [participants, query, studyProgramFilter, statusFilter])

  const selectedParticipant = useMemo(
    () =>
      selectedNimKey
        ? participants.find((item) => item.nimKey === selectedNimKey) ?? null
        : null,
    [participants, selectedNimKey],
  )

  const handleCloseDrawer = useCallback(() => setSelectedNimKey(null), [])

  const handleResetFilters = useCallback(() => {
    setQuery('')
    setStudyProgramFilter('all')
    setStatusFilter('all')
  }, [])

  const columns = useMemo<readonly TableColumn<ParticipantSummary>[]>(
    () => [
      {
        key: 'fullName',
        header: 'Nama Peserta',
        cell: (row) => <span className="font-semibold text-ink">{row.fullName}</span>,
      },
      {
        key: 'nim',
        header: 'NIM',
        cell: (row) => <span className="font-mono text-xs text-ink-secondary">{row.nim}</span>,
      },
      {
        key: 'studyProgram',
        header: 'Program Studi',
        cell: (row) => <span className="text-ink-secondary">{row.studyProgram}</span>,
      },
      {
        key: 'totalTrees',
        header: 'Total Pohon',
        align: 'right',
        cell: (row) => <span className="font-bold tabular-nums text-ink">{row.totalTrees}</span>,
      },
      {
        key: 'action',
        header: 'Aksi',
        align: 'right',
        cell: (row) => (
          <Button
            variant="secondary"
            aria-label={`Lihat detail ${row.fullName} (${row.nim})`}
            onClick={() => setSelectedNimKey(row.nimKey)}
          >
            Detail
          </Button>
        ),
      },
    ],
    [],
  )

  const hasFilter =
    query.trim().length > 0 || studyProgramFilter !== 'all' || statusFilter !== 'all'
  const syncBadge = ADMIN_LOAD_STATUS_META[status]

  const kpiItems: readonly AdminKpiItem[] = [
    { label: 'Peserta Unik', value: stats.totalParticipants },
    { label: 'Total Pohon', value: stats.totalTrees },
    { label: 'Terverifikasi', value: stats.verifiedTrees, tone: 'forest' },
    { label: 'Ditolak', value: stats.rejectedTrees, tone: 'error' },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Peserta"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {status !== 'synced' ? (
              <Badge tone={syncBadge.tone} shape={syncBadge.shape}>
                {syncBadge.label}
              </Badge>
            ) : null}
            <Button
              variant="secondary"
              isLoading={status === 'loading'}
              onClick={refresh}
            >
              <RefreshCw
                className={`h-4 w-4 ${status === 'loading' ? 'animate-spin' : ''}`}
                aria-hidden="true"
                strokeWidth={1.75}
              />
              <span>{status === 'loading' ? 'Memuat...' : 'Muat Ulang'}</span>
            </Button>
          </div>
        }
      />

      <AdminKpiGrid
        ariaLabel="Ringkasan peserta dan pohon"
        items={kpiItems}
        status={status}
      />

      <section
        aria-label="Pencarian dan filter peserta"
        className="space-y-3 rounded-[var(--radius-surface)] border border-border bg-surface p-3.5 sm:p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_13rem_auto] lg:items-end">
          <FormField id="participants-search" label="Cari peserta">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
              />
              <Input
                id="participants-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nama atau NIM"
                className="pl-9"
              />
            </div>
          </FormField>

          <FormField id="participants-study-program" label="Program Studi">
            <Select
              id="participants-study-program"
              value={studyProgramFilter}
              onChange={(event) => setStudyProgramFilter(event.target.value)}
            >
              <option value="all">Semua program studi</option>
              {STUDY_PROGRAM_OPTIONS.map((program) => (
                <option key={program} value={program}>
                  {program}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="participants-status-filter" label="Status">
            <Select
              id="participants-status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            >
              <option value="all">Semua status</option>
              <option value="has_verified">Memiliki Terverifikasi</option>
              <option value="has_rejected">Memiliki Ditolak</option>
              {stats.pendingTrees > 0 || statusFilter === 'has_pending' ? (
                <option value="has_pending">Memiliki Menunggu Pemeriksaan</option>
              ) : null}
            </Select>
          </FormField>

          {hasFilter ? (
            <Button variant="ghost" onClick={handleResetFilters} className="w-full sm:w-auto">
              Atur ulang
            </Button>
          ) : null}
        </div>

        {status === 'synced' && hasFilter ? (
          <p className="border-t border-border pt-2.5 text-xs font-medium text-ink-muted tabular-nums">
            Menampilkan {filteredParticipants.length} dari {participants.length} peserta
          </p>
        ) : null}
      </section>

      <DataTable
        caption="Daftar peserta"
        columns={columns}
        rows={filteredParticipants}
        getRowKey={(row) => row.nimKey}
        isLoading={status === 'loading'}
        loadingLabel="Memuat data peserta..."
        errorMessage={status === 'error' ? errorMessage : null}
        errorAction={
          <Button variant="secondary" onClick={refresh}>
            Coba lagi
          </Button>
        }
        emptyTitle="Belum ada data"
        emptyDescription={
          hasFilter
            ? 'Tidak ada peserta yang cocok dengan filter aktif.'
            : 'Belum ada peserta yang tercatat.'
        }
        emptyAction={
          hasFilter ? (
            <Button variant="secondary" onClick={handleResetFilters}>
              Atur ulang
            </Button>
          ) : undefined
        }
      />

      <ParticipantDetailDrawer
        participant={selectedParticipant}
        onClose={handleCloseDrawer}
      />
    </div>
  )
}
