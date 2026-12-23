import fernLeftSvg from '@/assets/kv/fern-left.svg'
import fernRightSvg from '@/assets/kv/fern-right.svg'
import radialRaysSvg from '@/assets/kv/radial-rays.svg'
import sparkleSvg from '@/assets/kv/sparkle.svg'
import vineTopLeftSvg from '@/assets/kv/vine-top-left.svg'
import vineTopRightSvg from '@/assets/kv/vine-top-right.svg'

export function MapCanopyHero() {
  return (
    <header className="kv-canopy-hero px-4 py-4 sm:px-6 sm:py-5">
      {/* Decorative FigCraft SOBAT BUMI vector accents stay strictly inside the hero, never over the map. */}
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={680}
        height={680}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[480px] w-[480px] -translate-x-1/2 -translate-y-1/2 select-none object-cover opacity-30 sm:h-[680px] sm:w-[680px]"
      />
      <img
        src={vineTopLeftSvg}
        alt=""
        aria-hidden="true"
        width={132}
        height={108}
        className="pointer-events-none absolute -left-3 -top-2 w-20 select-none opacity-75 sm:w-28"
      />
      <img
        src={vineTopRightSvg}
        alt=""
        aria-hidden="true"
        width={100}
        height={112}
        className="pointer-events-none absolute -right-2 -top-2 w-16 select-none opacity-75 sm:w-22"
      />
      <img
        src={fernLeftSvg}
        alt=""
        aria-hidden="true"
        width={96}
        height={132}
        className="pointer-events-none absolute -bottom-10 -left-4 w-16 select-none opacity-75 sm:w-24"
      />
      <img
        src={fernRightSvg}
        alt=""
        aria-hidden="true"
        width={96}
        height={158}
        className="pointer-events-none absolute -bottom-12 -right-4 w-16 select-none opacity-75 sm:w-24"
      />

      <div className="relative z-10 flex w-full flex-col items-center text-center">
        <span className="kv-event-pill inline-flex max-w-full flex-wrap items-center justify-center px-3.5 py-1 text-[0.6875rem] font-extrabold tracking-[0.05em] uppercase">
          AKSI SOBAT BUMI • UNUSIA 2026
        </span>

        <div className="mt-2.5 flex w-full items-center justify-center px-1">
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={20}
            height={20}
            className="pointer-events-none mr-1.5 mb-3 hidden h-4 w-4 shrink-0 select-none sm:block"
          />
          <h1 className="kv-map-title text-[clamp(1.75rem,6.6vw,2.5rem)] tracking-tight">
            <span className="text-[#fffdeb]">PETA </span>
            <span className="whitespace-nowrap text-[#c9f347]">PENANAMAN</span>
          </h1>
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={22}
            height={22}
            className="pointer-events-none ml-1.5 mt-3 hidden h-4 w-4 shrink-0 select-none sm:block"
          />
        </div>

        <p className="mt-2 max-w-md rounded-xl bg-[#113f1c]/75 px-3 py-1 text-xs font-bold leading-5 text-[#fffdeb] sm:max-w-none sm:whitespace-nowrap">
          Sebaran pohon terverifikasi non-PII • Dapat diakses tanpa login
        </p>
      </div>
    </header>
  )
}
