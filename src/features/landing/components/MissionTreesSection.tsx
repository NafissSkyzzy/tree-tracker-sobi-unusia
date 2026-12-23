import radialRaysSvg from '@/assets/kv/radial-rays.svg'
import { CONFIRMED_SPECIES, EVENT_INFO } from '../constants/eventContent'
import type { PublicTreePin } from '@/types'
import type { LandingDataStatus } from './ImpactStrip'

export interface MissionTreesSectionProps {
  status: LandingDataStatus
  pins: readonly PublicTreePin[]
}

export function MissionTreesSection({ status, pins }: MissionTreesSectionProps) {
  const target = EVENT_INFO.treeTarget
  const documentedCount = status === 'synced' ? pins.length : null
  const progressPercent =
    documentedCount !== null ? Math.min(100, (documentedCount / target) * 100) : 0

  return (
    <section
      id="misi-600"
      aria-labelledby="misi-600-heading"
      className="tt-forest-band scroll-mt-16 px-4 py-14 sm:scroll-mt-20 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
    >
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={1000}
        height={1000}
        className="pointer-events-none absolute -right-40 top-1/2 h-[640px] w-[640px] -translate-y-1/2 select-none object-cover opacity-20 sm:h-[900px] sm:w-[900px]"
      />

      <div className="relative z-10 mx-auto max-w-6xl">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-12">
          {/* Monumental 600 target highlight */}
          <div className="space-y-4 sm:space-y-5">
            <span className="tt-sticker-tab">Target Utama</span>

            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 sm:gap-5">
  <span className="tt-display text-[clamp(4.5rem,17vw,8.5rem)] font-bold leading-none tracking-[-0.04em] text-[#c9f347] tabular-nums">
    {target}
  </span>

  <h2
    id="misi-600-heading"
    className="tt-display text-[clamp(1.25rem,3.5vw,2.5rem)] font-bold leading-[1.08] text-[#fffdeb] uppercase"
  >
    <span className="block">Pohon</span>
    <span className="block">Akan Ditanam</span>
  </h2>
</div>

            <p className="max-w-lg text-[0.9375rem] font-semibold leading-[1.65] text-[#e8f4e5] sm:text-base">
              Setiap bibit yang ditanam di Hutan Kota Bomang diharapkan tumbuh menjadi naungan,
              memperkuat daya serap air tanah, memperbaiki kualitas udara sekitar, dan memperkaya
              ekosistem hijau lokal.
            </p>

            {/* Real progress bar tied directly to actual public tree pins */}
            <div className="rounded-2xl border border-[#80b949]/65 bg-[#113f1c]/90 p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-extrabold text-[#fffdeb]">
                  Perkembangan dokumentasi saat ini
                </span>
                <span className="tt-mono text-xs font-medium text-[#c9f347] tabular-nums sm:text-sm">
                  {status === 'loading'
                    ? 'Memuat data...'
                    : status === 'error'
                      ? 'Belum dapat dimuat'
                      : `${documentedCount} / ${target} pohon`}
                </span>
              </div>
              <div
                className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-[#0b2a1c]"
                role="progressbar"
                aria-label="Progres dokumentasi terhadap target 600 pohon"
                aria-valuemin={0}
                aria-valuemax={target}
                aria-valuenow={documentedCount ?? 0}
              >
                <div
                  className="h-full rounded-full bg-[#c9f347] transition-[width] duration-300"
                  style={{ width: `${Math.max(documentedCount ? 2 : 0, progressPercent)}%` }}
                />
              </div>
              <p className="mt-2 text-xs font-semibold leading-5 text-[#c8ddaa]">
                {status === 'synced'
                  ? `Menampilkan jumlah pohon yang sudah terverifikasi (${progressPercent.toFixed(1)}% dari target ${target} pohon).`
                  : status === 'loading'
                    ? 'Sedang mengambil jumlah dokumentasi terbaru.'
                    : 'Jumlah dokumentasi belum tersedia sementara.'}
              </p>
            </div>
          </div>

          {/* Confirmed tree species & concise ecological benefits */}
          <div className="space-y-3.5 sm:space-y-4">
            <h3 className="tt-display text-xl font-bold text-[#fffdeb] sm:text-2xl">
              Jenis pohon yang ditanam
            </h3>
            <div className="space-y-3">
              {CONFIRMED_SPECIES.map((species) => (
                <article
                  key={species.name}
                  className="tt-species-card p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white ring-1 ring-[#123d1b]/40"
                        style={{ backgroundColor: species.swatchColor }}
                      />
                      <h4 className="tt-display text-lg font-bold text-[#123d1b] sm:text-xl">
                        {species.name}
                      </h4>
                    </div>
                    <span className="rounded-full bg-[#eef8d2] px-2.5 py-0.5 text-[0.6875rem] font-extrabold text-[#164f20] sm:text-xs">
                      {species.roleLabel}
                    </span>
                  </div>
                  <p className="mt-2 text-[0.875rem] font-semibold leading-[1.58] text-[#37523b] sm:text-[0.9375rem]">
                    {species.benefit}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
