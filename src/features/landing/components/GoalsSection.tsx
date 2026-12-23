import { EVENT_GOALS } from '../constants/eventContent'

export function GoalsSection() {
  return (
    <section
      id="tujuan"
      aria-labelledby="tujuan-heading"
      className="tt-forest-band scroll-mt-16 px-4 py-12 sm:scroll-mt-20 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
    >
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <span className="tt-sticker-tab">Tujuan Kegiatan</span>
            <h2
              id="tujuan-heading"
              className="tt-display text-[clamp(1.625rem,3.4vw,2.375rem)] font-bold leading-[1.12] text-[#fffdeb]"
            >
              Harapan yang ingin diwujudkan bersama
            </h2>
          </div>
          <p className="max-w-md text-sm font-semibold leading-relaxed text-[#e8f4e5] sm:text-[0.9375rem]">
            Lebih dari sekadar menanam bibit, kegiatan ini mengajak peserta menumbuhkan kepedulian
            yang bertahan lama.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5">
          {EVENT_GOALS.map((goal) => (
            <article key={goal.number} className="tt-goal-card flex gap-4 p-5 sm:p-6">
              <span className="tt-step-num" aria-hidden="true">
                {goal.number}
              </span>
              <div className="min-w-0 space-y-1.5">
                <h3 className="tt-display text-lg font-bold leading-snug text-[#fffdeb] sm:text-xl">
                  {goal.title}
                </h3>
                <p className="text-[0.875rem] font-semibold leading-[1.6] text-[#e8f4e5] sm:text-[0.9375rem]">
                  {goal.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
