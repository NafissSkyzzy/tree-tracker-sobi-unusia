import { useCallback, useMemo, useState } from 'react'
import { CheckCircle2, RefreshCw, Search, X } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  FormField,
  Input,
  PageHeader,
  Tabs,
  type TableColumn,
} from '@/components/ui'
import {
  getAdminDisplayNames,
  getAdminTrees,
  type AdminDisplayNameMap,
  type AdminSetTreeStatusResult,
} from '@/features/admin/api/treesAdminApi'
import { TreeReviewDetailDrawer } from '@/features/admin/components/TreeReviewDetailDrawer'
import { ADMIN_LOAD_STATUS_META, TREE_STATUS_META } from '@/features/admin/constants/statusMeta'
import { useAdminQuery } from '@/features/admin/hooks/useAdminQuery'
import type { TreeRecord, TreeStatus } from '@/types'

type QueueFilter = 'all' | TreeStatus

interface ReviewPageData {
  trees: TreeRecord[]
  reviewerNames: AdminDisplayNameMap
}

const INITIAL_REVIEW_DATA: ReviewPageData = {
  trees: [],
  reviewerNames: {},
}

async function fetchReviewPageData(): Promise<ReviewPageData> {
  const [treesResult, namesResult] = await Promise.allSettled([
    getAdminTrees(),
    getAdminDisplayNames(),
  ])

  if (treesResult.status === 'rejected') {
    throw treesResult.reason
  }

  return {
    trees: treesResult.value,
    reviewerNames: namesResult.status === 'fulfilled' ? namesResult.value : {},
  }
}

const FILTER_LABELS: Record<QueueFilter, string> = {
  all: 'Semua',
  verified: 'Terverifikasi',
  rejected: 'Ditolak',
  pending: 'Menunggu Pemeriksaan',
}

export function AdminReviewPage() {
  const {
    status,
    data: reviewData,
    errorMessage,
    refresh,
    setData: setReviewData,
  } = useAdminQuery(
    fetchReviewPageData,
    INITIAL_REVIEW_DATA,
    'Gagal memuat daftar dokumentasi pohon.',
  )
  const trees = reviewData.trees
  const reviewerNames = reviewData.reviewerNames

  const [filter, setFilter] = useState<QueueFilter>('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const counts = useMemo(() => {
    let verified = 0
    let rejected = 0
    let pending = 0

    for (const row of trees) {
      if (row.status === 'verified') verified += 1
      if (row.status === 'rejected') rejected += 1
      if (row.status === 'pending') pending += 1
    }

    return {
      total: trees.length,
      verified,
      rejected,
      pending,
    }
  }, [trees])

  const filterTabs = useMemo(() => {
    const base: Array<{ value: QueueFilter; label: string }> = [
      { value: 'all', label: `Semua (${counts.total})` },
      { value: 'verified', label: `Terverifikasi (${counts.verified})` },
      { value: 'rejected', label: `Ditolak (${counts.rejected})` },
    ]
    if (counts.pending > 0 || filter === 'pending') {
      base.push({ value: 'pending', label: `Menunggu Pemeriksaan (${counts.pending})` })
    }
    return base
  }, [counts, filter])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return trees.filter((row) => {
      if (filter !== 'all' && row.status !== filter) return false
      if (!q) return true
      return (
        row.trackingCode.toLowerCase().includes(q) ||
        row.fullName.toLowerCase().includes(q) ||
        row.nim.toLowerCase().includes(q) ||
        row.studyProgram.toLowerCase().includes(q) ||
        row.speciesCommonName.toLowerCase().includes(q)
      )
    })
  }, [trees, filter, search])

  const selectedRecord = useMemo(
    () => (selectedId ? trees.find((row) => row.id === selectedId) ?? null : null),
    [trees, selectedId],
  )

  const handleCloseDrawer = useCallback(() => setSelectedId(null), [])

  const handleStatusUpdated = useCallback(
    (updated: AdminSetTreeStatusResult) => {
      setReviewData((prev) => ({
        ...prev,
        trees: prev.trees.map((row) =>
          row.id === updated.id
            ? {
                ...row,
                status: updated.status,
                reviewedBy: updated.reviewedBy,
                reviewedAt: updated.reviewedAt,
                reviewNote: updated.reviewNote,
                updatedAt: updated.updatedAt,
              }
            : row,
        ),
      }))

      const statusText = TREE_STATUS_META[updated.status].label
      setFeedback(`Status ${updated.trackingCode} diubah menjadi ${statusText}.`)
    },
    [setReviewData],
  )

  const columns = useMemo<readonly TableColumn<TreeRecord>[]>(
    () => [
      {
        key: 'trackingCode',
        header: 'Kode Pelacakan',
        cell: (row) => (
          <span className="font-mono text-xs font-medium text-ink">{row.trackingCode}</span>
        ),
      },
      { key: 'fullName', header: 'Nama Peserta', cell: (row) => row.fullName },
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
        key: 'species',
        header: 'Jenis Pohon',
        cell: (row) => <span className="font-semibold text-ink">{row.speciesCommonName}</span>,
      },
      {
        key: 'plantedAt',
        header: 'Tanggal Tanam',
        cell: (row) => <span className="tabular-nums text-ink-secondary">{row.plantedAt}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        cell: (row) => {
          const meta = TREE_STATUS_META[row.status]
          return (
            <Badge tone={meta.tone} shape={meta.shape}>
              {meta.label}
            </Badge>
          )
        },
      },
      {
        key: 'action',
        header: 'Aksi',
        align: 'right',
        cell: (row) => (
          <Button
            variant="secondary"
            aria-label={`Lihat detail ${row.trackingCode}`}
            onClick={() => setSelectedId(row.id)}
          >
            Detail
          </Button>
        ),
      },
    ],
    [],
  )

  const syncBadge = ADMIN_LOAD_STATUS_META[status]
  const hasCustomFilter = filter !== 'all' || search.trim().length > 0

  function handleReset() {
    setFilter('all')
    setSearch('')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dokumentasi Pohon"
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

      {feedback ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-forest/30 bg-lime-tint px-3.5 py-2 text-sm font-semibold text-forest"
        >
          <span className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2.25} />
            <span className="truncate">{feedback}</span>
          </span>
          <Button
            variant="ghost"
            iconOnly
            aria-label="Tutup pesan"
            onClick={() => setFeedback(null)}
            className="text-forest hover:bg-forest-tint"
          >
            <X className="h-4 w-4" aria-hidden="true" strokeWidth={2} />
          </Button>
        </div>
      ) : null}

      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="w-full lg:max-w-sm">
            <FormField id="admin-review-search" label="Cari dokumentasi">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  strokeWidth={1.75}
                />
                <Input
                  id="admin-review-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari kode, nama, NIM, atau jenis pohon"
                  className="pl-9"
                />
              </div>
            </FormField>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              ariaLabel="Filter status dokumentasi"
              items={filterTabs}
              value={filter}
              onChange={setFilter}
              className="border-b-0"
            />
            {hasCustomFilter ? (
              <Button variant="ghost" onClick={handleReset} className="text-xs font-semibold">
                Atur ulang
              </Button>
            ) : null}
          </div>
        </div>

        <DataTable
          caption="Daftar dokumentasi pohon"
          columns={columns}
          rows={filteredRows}
          getRowKey={(row) => row.id}
          isLoading={status === 'loading'}
          loadingLabel="Memuat dokumentasi pohon..."
          errorMessage={status === 'error' ? errorMessage : null}
          errorAction={
            <Button variant="secondary" onClick={refresh}>
              Coba lagi
            </Button>
          }
          emptyTitle="Belum ada data"
          emptyDescription={
            hasCustomFilter
              ? `Tidak ada data pada filter "${FILTER_LABELS[filter]}"${search.trim() ? ` dengan kata kunci "${search.trim()}"` : ''}.`
              : 'Belum ada dokumentasi pohon yang tercatat.'
          }
          emptyAction={
            hasCustomFilter ? (
              <Button variant="secondary" onClick={handleReset}>
                Atur ulang
              </Button>
            ) : undefined
          }
        />
      </div>

      <TreeReviewDetailDrawer
        record={selectedRecord}
        reviewerNames={reviewerNames}
        onClose={handleCloseDrawer}
        onStatusUpdated={handleStatusUpdated}
      />
    </div>
  )
}
