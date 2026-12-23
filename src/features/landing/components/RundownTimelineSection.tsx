import { Clock } from 'lucide-react'
import { RUNDOWN_ITEMS } from '../constants/eventContent'

export function RundownTimelineSection() {
  return (
    <section
      id="rundown"
      aria-labelledby="rundown-heading"
      className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:scroll-mt-20 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start lg:gap-12">
        <div className="space-y-3 sm:space-y-4">
          <span className="tt-sticker-tab">Rundown Acara</span>
          <h2
            id="rundown-heading"
            className="tt-display text-[clamp(1.625rem,3.4vw,2.375rem)] font-bold leading-[1.12] text-[#123d1b]"
          >
            Rangkaian kegiatan hari pelaksanaan
          </h2>
          <p className="text-[0.9375rem] font-semibold leading-[1.65] text-[#37523b] sm:text-base">
            Kegiatan dibagi dalam tiga agenda utama yang dilaksanakan secara berurutan di lokasi
            acara.
          </p>

          <div className="flex items-start gap-2.5 rounded-2xl border border-[#c7a35a] bg-[#fbf3e1] p-3.5 text-xs font-bold leading-5 text-[#7a4f01] sm:text-sm">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2.25} />
            <span>
              Informasi jam pelaksanaan lengkap akan diperbarui menjelang 28 Desember 2026.
            </span>
          </div>
        </div>

        {/* Vertical editorial timeline rail */}
        <ol className="relative space-y-4 pl-12 sm:space-y-5 sm:pl-14">
          <span
            aria-hidden="true"
            className="absolute bottom-5 left-[18px] top-5 w-[3px] rounded-full bg-[#72ac3d]/60 sm:left-[21px]"
          />

          {RUNDOWN_ITEMS.map((item) => (
            <li key={item.order} className="relative">
              <span
                aria-hidden="true"
                className="tt-step-num absolute -left-12 top-3 sm:-left-14 sm:top-3.5"
              >
                {item.order}
              </span>
              <div className="tt-panel-cream p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="tt-display text-lg font-bold leading-snug text-[#123d1b] sm:text-xl">
                    {item.title}
                  </h3>
                  <span className="tt-mono rounded-full border border-[#c8ddaa] bg-[#f4f7ee] px-2.5 py-0.5 text-[0.6875rem] font-medium text-[#435e47] sm:text-xs">
                    {item.timeLabel ?? 'Waktu menyusul'}
                  </span>
                </div>
                <p className="mt-2 text-[0.875rem] font-semibold leading-[1.6] text-[#37523b] sm:text-[0.9375rem]">
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
