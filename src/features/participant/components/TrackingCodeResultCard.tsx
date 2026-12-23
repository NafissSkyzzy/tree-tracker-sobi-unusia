import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import type { TrackingCodeLookupResult, TreeStatus } from '@/types'
import { formatDecimalDegrees } from '@/utils/coordinates'

const STATUS_META: Record<
  TreeStatus,
  {
    label: string
    summary: string
    badgeClass: string
    bannerClass: string
    Icon: typeof CheckCircle2
  }
> = {
  verified: {
    label: 'Terverifikasi',
    summary: 'Dokumentasi pohon ini terverifikasi dan tercatat aktif.',
    badgeClass: 'kv-badge-forest',
    bannerClass: 'border-[var(--kv-forest)] bg-[var(--kv-lime-tint)] text-[var(--kv-canopy-deep)]',
    Icon: CheckCircle2,
  },
  pending: {
    label: 'Menunggu Pemeriksaan',
    summary: 'Dokumentasi ini sedang menunggu proses pemeriksaan admin.',
    badgeClass: 'kv-badge-warning',
    bannerClass: 'border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] text-[var(--kv-warning)]',
    Icon: Clock,
  },
  rejected: {
    label: 'Ditolak',
    summary: 'Dokumentasi ini ditolak pada pemeriksaan admin dan tidak tampil di peta publik.',
    badgeClass: 'kv-badge-error',
    bannerClass: 'border-[var(--kv-error-border)] bg-[var(--kv-error-bg)] text-[var(--kv-error)]',
    Icon: XCircle,
  },
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  })
}

export interface TrackingCodeResultCardProps {
  record: TrackingCodeLookupResult
}

export function TrackingCodeResultCard({ record }: TrackingCodeResultCardProps) {
  const statusMeta = STATUS_META[record.status]
  const StatusIcon = statusMeta.Icon

  return (
    <article className="kv-leaf-tile overflow-hidden" aria-label={`Status dokumentasi ${record.trackingCode}`}>
      <div className={`flex items-start gap-3 border-b-2 px-5 py-3.5 ${statusMeta.bannerClass}`}>
        <StatusIcon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" strokeWidth={2.5} />
        <div className="min-w-0 flex-1 space-y-1">
          <span className={`kv-badge ${statusMeta.badgeClass}`}>
            {statusMeta.label}
          </span>
          <p className="text-xs font-bold leading-5">{statusMeta.summary}</p>
        </div>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        <div className="space-y-1.5 border-b border-[var(--kv-border)] pb-4">
          <span className="kv-sticker-tab inline-flex px-2.5 py-0.5 text-[0.6875rem] font-black tracking-wide uppercase">
            Kode Pelacakan
          </span>
          <p className="kv-mono break-all pt-1 text-xl font-medium tracking-wide text-[var(--kv-ink)] sm:text-2xl">
            {record.trackingCode}
          </p>
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Jenis pohon</dt>
            <dd className="kv-display mt-1 text-base font-semibold text-[var(--kv-ink)]">
              {record.speciesCommonName}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Tanggal penanaman</dt>
            <dd className="mt-1 font-bold tabular-nums text-[var(--kv-ink)]">
              {record.plantedAt}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Koordinat GPS</dt>
            <dd className="kv-mono mt-1 break-words text-xs font-medium text-[var(--kv-ink)]">
              {formatDecimalDegrees(record.coordinates.latitude, record.coordinates.longitude)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Akurasi GPS</dt>
            <dd className="kv-mono mt-1 text-xs font-medium text-[var(--kv-ink)]">
              +/- {record.coordinates.accuracyMeters} m
            </dd>
          </div>
          {record.createdAt ? (
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Waktu pencatatan</dt>
              <dd className="kv-mono mt-1 break-words text-xs font-medium text-[var(--kv-ink)]">
                {formatTimestamp(record.createdAt)}
              </dd>
            </div>
          ) : null}
          {record.reviewedAt ? (
            <div className="min-w-0">
              <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">Waktu pemeriksaan</dt>
              <dd className="kv-mono mt-1 break-words text-xs font-medium text-[var(--kv-ink)]">
                {formatTimestamp(record.reviewedAt)}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
    </article>
  )
}
