import { useCallback, useMemo, useState } from 'react'
import { RefreshCw, Search, X } from 'lucide-react'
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
        cell: (row) => <span className="font-bold text-ink">{row.fullName}</span>,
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
        cell: (row) => (
          <span className="inline-flex min-w-[2rem] items-center justify-end font-bold tabular-nums text-ink">
            {row.totalTrees}
          </span>
        ),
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
            className="px-3.5 text-xs font-bold"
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

  const kpiItems = [
    { label: 'Peserta Unik', value: stats.totalParticipants, tone: 'default' as const },
    { label: 'Total Pohon', value: stats.totalTrees, tone: 'default' as const },
    { label: 'Terverifikasi', value: stats.verifiedTrees, tone: 'forest' as const },
    { label: 'Ditolak', value: stats.rejectedTrees, tone: 'error' as const },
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

      {/* Compact single-strip KPI summary with hairline dividers */}
      <section aria-label="Ringkasan peserta dan pohon" aria-busy={status === 'loading'}>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-surface)] border border-border bg-border sm:grid-cols-4">
          {kpiItems.map((item) => {
            const displayValue =
              status === 'loading'
                ? 'Memuat'
                : status === 'error'
                  ? '-'
                  : item.value.toLocaleString('id-ID')

            const valueClass =
              status !== 'synced'
                ? 'text-sm font-semibold text-ink-muted'
                : item.tone === 'forest'
                  ? 'text-xl font-bold text-forest sm:text-2xl'
                  : item.tone === 'error'
                    ? 'text-xl font-bold text-status-error sm:text-2xl'
                    : 'text-xl font-bold text-ink sm:text-2xl'

            return (
              <div
                key={item.label}
                className="flex flex-col justify-between bg-surface px-4 py-3 sm:px-5 sm:py-3.5"
              >
                <dt className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-muted">
                  <span className="truncate">{item.label}</span>
                  {item.tone === 'forest' ? (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full bg-lime-bright ring-1 ring-forest"
                    />
                  ) : item.tone === 'error' ? (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full bg-status-error"
                    />
                  ) : null}
                </dt>
                <dd className={`mt-1 leading-tight tabular-nums ${valueClass}`}>
                  {displayValue}
                </dd>
              </div>
            )
          })}
        </dl>
      </section>

      {/* Unified search-first toolbar: dominant search row + compact filter row */}
      <section
        aria-label="Pencarian dan filter peserta"
        className="overflow-hidden rounded-[var(--radius-surface)] border border-border bg-surface"
      >
        <div className="p-3.5 sm:p-4">
          <FormField id="participants-search" label="Cari nama atau NIM">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted"
                strokeWidth={2}
              />
              <Input
                id="participants-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ketik nama peserta atau NIM..."
                className="min-h-[46px] bg-canvas/50 pl-10 pr-11 text-[0.9375rem] font-semibold focus:bg-surface"
              />
              {query.length > 0 ? (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => setQuery('')}
                  className="absolute right-0.5 top-1/2 inline-flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" strokeWidth={2} />
                </button>
              ) : null}
            </div>
          </FormField>
        </div>

        <div className="flex flex-col gap-3 border-t border-border bg-canvas/45 px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:px-4">
          <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
            <FormField
              id="participants-study-program"
              label="Program Studi"
              className="sm:w-56"
            >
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

            <FormField
              id="participants-status-filter"
              label="Status"
              className="sm:w-52"
            >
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
          </div>

          {hasFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
              {status === 'synced' ? (
                <p className="text-xs font-semibold text-ink-secondary tabular-nums">
                  {filteredParticipants.length} dari {participants.length} peserta
                </p>
              ) : null}
              <Button
                variant="ghost"
                onClick={handleResetFilters}
                className="text-xs font-bold text-forest hover:bg-lime-tint"
              >
                Atur ulang
              </Button>
            </div>
          ) : null}
        </div>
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
