import { useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Tabs,
} from '@/components/ui'
import {
  getAdminAnalyticsRows,
  type AdminAnalyticsRow,
} from '@/features/admin/api/treesAdminApi'
import { AnalyticsCharts } from '@/features/admin/components/AnalyticsCharts'
import { ADMIN_LOAD_STATUS_META } from '@/features/admin/constants/statusMeta'
import { useAdminQuery } from '@/features/admin/hooks/useAdminQuery'
import {
  ANALYTICS_PERIOD_OPTIONS,
  buildAnalyticsSummary,
  type AnalyticsPeriod,
} from '@/features/admin/utils/analytics'

const INITIAL_ROWS: AdminAnalyticsRow[] = []

export function AdminAnalyticsPage() {
  const { status, data: rows, errorMessage, refresh } = useAdminQuery(
    getAdminAnalyticsRows,
    INITIAL_ROWS,
    'Gagal memuat data analitik.',
  )
  const [period, setPeriod] = useState<AnalyticsPeriod>('all')

  const summary = useMemo(() => buildAnalyticsSummary(rows, period), [rows, period])
  const syncBadge = ADMIN_LOAD_STATUS_META[status]
  const activePeriodLabel =
    ANALYTICS_PERIOD_OPTIONS.find((item) => item.value === period)?.label ?? period

  return (
    <div className="space-y-5">
      <PageHeader
        title="Analitik"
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

      <div className="flex flex-col gap-2 border-b border-border pb-0 sm:flex-row sm:items-end sm:justify-between">
        <Tabs
          ariaLabel="Pilih periode analitik"
          items={ANALYTICS_PERIOD_OPTIONS}
          value={period}
          onChange={setPeriod}
          className="border-b-0"
        />
        {status === 'synced' && summary.totalTrees > 0 ? (
          <p className="pb-2.5 text-xs font-medium text-ink-muted tabular-nums">
            {summary.rangeLabel}
          </p>
        ) : null}
      </div>

      {status === 'loading' ? (
        <Card padding="none">
          <LoadingState
            label="Memuat grafik analitik..."
            className="border-0 bg-transparent"
          />
        </Card>
      ) : status === 'error' ? (
        <ErrorState
          title="Gagal memuat analitik"
          message={errorMessage ?? 'Terjadi gangguan saat memuat data analitik.'}
          action={
            <Button variant="secondary" onClick={refresh}>
              Coba lagi
            </Button>
          }
        />
      ) : summary.totalTrees === 0 ? (
        <EmptyState
          title={
            rows.length === 0
              ? 'Belum ada data'
              : `Belum ada data pada "${activePeriodLabel}"`
          }
          description={
            rows.length === 0
              ? 'Grafik akan tampil setelah dokumentasi pohon tercatat.'
              : `Tidak ada dokumentasi pohon pada rentang ${summary.rangeLabel}.`
          }
          action={
            rows.length > 0 && period !== 'all' ? (
              <Button variant="secondary" onClick={() => setPeriod('all')}>
                Semua waktu
              </Button>
            ) : (
              <Button variant="secondary" onClick={refresh}>
                Muat Ulang
              </Button>
            )
          }
        />
      ) : (
        <AnalyticsCharts summary={summary} />
      )}
    </div>
  )
}
