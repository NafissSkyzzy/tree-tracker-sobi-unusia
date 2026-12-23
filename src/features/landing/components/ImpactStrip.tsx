import { useMemo } from 'react'
import { FileCheck2, MapPin, Sprout } from 'lucide-react'
import type { PublicTreePin } from '@/types'

export type LandingDataStatus = 'loading' | 'synced' | 'error'

export interface ImpactStripProps {
  status: LandingDataStatus
  pins: readonly PublicTreePin[]
  errorMessage: string | null
  onRetry: () => void
}

export function ImpactStrip({ status, pins, errorMessage, onRetry }: ImpactStripProps) {
  const locationClusterCount = useMemo(() => {
    const clusters = new Set<string>()
    for (const pin of pins) {
      clusters.add(
        `${pin.coordinates.latitude.toFixed(3)},${pin.coordinates.longitude.toFixed(3)}`,
      )
    }
    return clusters.size
  }, [pins])

  const renderMetric = (value: number) => {
    if (status === 'loading') return '...'
    if (status === 'error') return '-'
    return value.toLocaleString('id-ID')
  }

  const items = [
    {
      label: 'Total Pohon',
      value: renderMetric(pins.length),
      caption:
        status === 'synced'
          ? 'Tercatat dan tampil di peta publik'
          : status === 'loading'
            ? 'Memuat data terkini...'
            : 'Data belum dapat dimuat',
      icon: Sprout,
    },
    {
      label: 'Dokumentasi',
      value: renderMetric(pins.length),
      caption:
        status === 'synced'
          ? 'Satu pohon untuk satu catatan'
          : status === 'loading'
            ? 'Memuat data terkini...'
            : 'Data belum dapat dimuat',
      icon: FileCheck2,
    },
    {
      label: 'Lokasi Penanaman',
      value: renderMetric(locationClusterCount),
      caption:
        status === 'synced'
          ? locationClusterCount > 0
            ? 'Area titik GPS (radius sekitar 110 m)'
            : 'Belum ada titik GPS tercatat'
          : status === 'loading'
            ? 'Memuat data terkini...'
            : 'Data belum dapat dimuat',
      icon: MapPin,
    },
  ] as const

  return (
    <section
      aria-label="Ringkasan capaian penanaman"
      aria-busy={status === 'loading'}
      className="relative z-20 mx-auto -mt-10 max-w-6xl px-4 sm:-mt-12 sm:px-6 lg:px-8"
    >
      <dl className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-5">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="tt-leaf-tile flex items-center gap-4 px-5 py-4 sm:px-6 sm:py-5">
              <span className="tt-icon-disc" aria-hidden="true">
                <Icon className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <div className="min-w-0">
                <dt className="text-xs font-extrabold tracking-[0.04em] uppercase text-[#37523b]">
                  {item.label}
                </dt>
                <dd className="tt-display mt-0.5 text-[clamp(1.75rem,3vw,2.25rem)] font-bold leading-none text-[#123d1b] tabular-nums">
                  {item.value}
                </dd>
                <p className="mt-1 text-xs font-bold leading-snug text-[#435e47]">
                  {item.caption}
                </p>
              </div>
            </div>
          )
        })}
      </dl>

      {status === 'error' ? (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-[#d49588] bg-[#fbece8] px-4 py-3 text-sm font-bold text-[#8c2d19] sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{errorMessage ?? 'Gagal memuat ringkasan data pohon saat ini.'}</span>
          <button type="button" onClick={onRetry} className="tt-btn-outline shrink-0">
            Coba lagi
          </button>
        </div>
      ) : null}
    </section>
  )
}
