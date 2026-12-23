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
          ? 'Tampil di peta publik'
          : status === 'loading'
            ? 'Memuat data...'
            : 'Belum dapat dimuat',
      icon: Sprout,
    },
    {
      label: 'Dokumentasi',
      value: renderMetric(pins.length),
      caption:
        status === 'synced'
          ? '1 pohon = 1 catatan'
          : status === 'loading'
            ? 'Memuat data...'
            : 'Belum dapat dimuat',
      icon: FileCheck2,
    },
    {
      label: 'Lokasi Penanaman',
      value: renderMetric(locationClusterCount),
      caption:
        status === 'synced'
          ? locationClusterCount > 0
            ? 'Area GPS (~110 m)'
            : 'Belum ada titik GPS'
          : status === 'loading'
            ? 'Memuat data...'
            : 'Belum dapat dimuat',
      icon: MapPin,
    },
  ] as const

  return (
    <section
      aria-label="Ringkasan capaian penanaman"
      aria-busy={status === 'loading'}
      className="relative z-20 mx-auto -mt-6 max-w-6xl px-3 sm:-mt-10 sm:px-6 md:-mt-12 lg:px-8"
    >
      <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:gap-5">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.label}
              className="tt-leaf-tile flex items-center gap-3 px-3.5 py-2.5 sm:items-start sm:gap-3.5 sm:px-4 sm:py-4 lg:items-center lg:gap-4 lg:px-6 lg:py-5"
            >
              <span className="tt-icon-disc" aria-hidden="true">
                <Icon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.25} />
              </span>

              <div className="min-w-0 flex-1 sm:flex sm:flex-col">
                <dt className="text-[0.6875rem] font-extrabold leading-tight tracking-[0.03em] uppercase text-[#37523b] sm:text-xs sm:tracking-[0.04em]">
                  {item.label}
                </dt>
                <dd className="tt-display mt-1 hidden text-[clamp(1.75rem,3vw,2.25rem)] font-bold leading-none text-[#123d1b] tabular-nums sm:block">
                  {item.value}
                </dd>
                <p className="mt-0.5 text-xs font-bold leading-snug text-[#435e47] sm:mt-1">
                  {item.caption}
                </p>
              </div>

              <dd className="tt-display shrink-0 text-[1.625rem] font-bold leading-none text-[#123d1b] tabular-nums sm:hidden">
                {item.value}
              </dd>
            </div>
          )
        })}
      </dl>

      {status === 'error' ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-2.5 rounded-2xl border-2 border-[#d49588] bg-[#fbece8] px-4 py-3 text-xs font-bold text-[#8c2d19] sm:mt-4 sm:flex-row sm:items-center sm:justify-between sm:text-sm"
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
