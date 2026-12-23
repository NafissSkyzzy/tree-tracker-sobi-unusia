import fernLeftSvg from '@/assets/kv/fern-left.svg'
import fernRightSvg from '@/assets/kv/fern-right.svg'
import radialRaysSvg from '@/assets/kv/radial-rays.svg'
import sparkleSvg from '@/assets/kv/sparkle.svg'
import vineTopLeftSvg from '@/assets/kv/vine-top-left.svg'
import vineTopRightSvg from '@/assets/kv/vine-top-right.svg'

export function TrackingCanopyHero() {
  return (
    <header className="kv-canopy-hero px-4 py-4 sm:px-6 sm:py-5">
      {/* Decorative original FigCraft SOBAT BUMI vector layers kept subtle for code readability. */}
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={680}
        height={680}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[480px] w-[480px] -translate-x-1/2 -translate-y-1/2 select-none object-cover opacity-30 sm:h-[620px] sm:w-[620px]"
      />
      <img
        src={vineTopLeftSvg}
        alt=""
        aria-hidden="true"
        width={132}
        height={108}
        className="pointer-events-none absolute -left-3 -top-2 w-20 select-none opacity-75 sm:w-24"
      />
      <img
        src={vineTopRightSvg}
        alt=""
        aria-hidden="true"
        width={100}
        height={112}
        className="pointer-events-none absolute -right-2 -top-2 w-16 select-none opacity-75 sm:w-20"
      />
      <img
        src={fernLeftSvg}
        alt=""
        aria-hidden="true"
        width={96}
        height={132}
        className="pointer-events-none absolute -bottom-10 -left-4 w-16 select-none opacity-75 sm:w-20"
      />
      <img
        src={fernRightSvg}
        alt=""
        aria-hidden="true"
        width={96}
        height={158}
        className="pointer-events-none absolute -bottom-12 -right-4 w-16 select-none opacity-75 sm:w-20"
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
          <h1 className="kv-tracking-title text-[clamp(1.65rem,6.5vw,2.4rem)] tracking-tight">
            <span className="text-[#fffdeb]">CEK KODE </span>
            <span className="whitespace-nowrap text-[#c9f347]">PELACAKAN</span>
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
          Pantau status verifikasi dokumentasi pohon menggunakan kode unik tanpa login
        </p>
      </div>
    </header>
  )
}
