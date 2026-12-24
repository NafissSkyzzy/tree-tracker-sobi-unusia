import { ArrowRight, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, DataTable, PageHeader, type TableColumn } from '@/components/ui'
import {
  getAdminRecentTrees,
  getAdminTreeStats,
  type AdminTreeStats,
} from '@/features/admin/api/treesAdminApi'
import { AdminKpiGrid, type AdminKpiItem } from '@/features/admin/components/AdminKpiGrid'
import { ADMIN_LOAD_STATUS_META, TREE_STATUS_META } from '@/features/admin/constants/statusMeta'
import { useAdminQuery } from '@/features/admin/hooks/useAdminQuery'
import type { TreeRecord } from '@/types'

const RECENT_SUBMISSIONS_LIMIT = 10

interface OverviewData {
  stats: AdminTreeStats | null
  recentTrees: TreeRecord[]
}

const INITIAL_OVERVIEW_DATA: OverviewData = {
  stats: null,
  recentTrees: [],
}

async function fetchOverviewData(): Promise<OverviewData> {
  const [stats, recentTrees] = await Promise.all([
    getAdminTreeStats(),
    getAdminRecentTrees(RECENT_SUBMISSIONS_LIMIT),
  ])
  return { stats, recentTrees }
}

const RECENT_COLUMNS: readonly TableColumn<TreeRecord>[] = [
  {
    key: 'trackingCode',
    header: 'Kode Pelacakan',
    cell: (row) => <span className="font-mono text-xs font-medium text-ink">{row.trackingCode}</span>,
  },
  {
    key: 'species',
    header: 'Jenis Pohon',
    cell: (row) => <span className="font-semibold text-ink">{row.speciesCommonName}</span>,
  },
  {
    key: 'participant',
    header: 'Peserta',
    cell: (row) => <span className="text-ink-secondary">{row.fullName}</span>,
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
]

export function AdminOverviewPage() {
  const { status, data, errorMessage, refresh } = useAdminQuery(
    fetchOverviewData,
    INITIAL_OVERVIEW_DATA,
    'Gagal memuat data ringkasan.',
  )

  const syncBadge = ADMIN_LOAD_STATUS_META[status]

  const kpiItems: AdminKpiItem[] = [
    {
      label: 'Total Pohon',
      value: data.stats?.totalTrees ?? null,
    },
    {
      label: 'Terverifikasi',
      value: data.stats?.verifiedTrees ?? null,
      tone: 'forest',
    },
    {
      label: 'Ditolak',
      value: data.stats?.rejectedTrees ?? null,
      tone: 'error',
    },
    {
      label: 'Peserta Unik',
      value: data.stats?.uniqueParticipants ?? null,
    },
  ]

  if (data.stats && data.stats.pendingTrees > 0) {
    kpiItems.splice(3, 0, {
      label: 'Menunggu Pemeriksaan',
      value: data.stats.pendingTrees,
      tone: 'warning',
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        actions={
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
        }
      />

      <AdminKpiGrid
        ariaLabel="Ringkasan statistik pohon"
        items={kpiItems}
        status={status}
      />

      <section aria-labelledby="recent-trees-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="recent-trees-heading" className="text-base font-semibold text-ink">
              Dokumentasi Terbaru
            </h2>
            {status !== 'synced' ? (
              <Badge tone={syncBadge.tone} shape={syncBadge.shape}>
                {syncBadge.label}
              </Badge>
            ) : null}
          </div>

          <Link
            to="/admin/review"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-forest no-underline underline-offset-4 hover:underline"
          >
            <span>Lihat semua</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" strokeWidth={2} />
          </Link>
        </div>

        <DataTable
          caption="Daftar sepuluh dokumentasi pohon terbaru"
          columns={RECENT_COLUMNS}
          rows={data.recentTrees}
          getRowKey={(row) => row.id}
          isLoading={status === 'loading'}
          loadingLabel="Memuat dokumentasi terbaru..."
          errorMessage={status === 'error' ? errorMessage : null}
          errorAction={
            <Button variant="secondary" onClick={refresh}>
              Coba lagi
            </Button>
          }
          emptyTitle="Belum ada data"
          emptyDescription="Dokumentasi pohon yang dikirim peserta akan muncul di sini."
        />
      </section>
    </div>
  )
}
