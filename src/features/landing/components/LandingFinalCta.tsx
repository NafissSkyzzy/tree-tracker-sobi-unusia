import { Link } from 'react-router-dom'
import fernLeftSvg from '@/assets/kv/fern-left.svg'
import fernRightSvg from '@/assets/kv/fern-right.svg'
import radialRaysSvg from '@/assets/kv/radial-rays.svg'

export function LandingFinalCta() {
  return (
    <section
      id="ajak"
      aria-labelledby="final-cta-heading"
      className="tt-forest-band px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
    >
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={960}
        height={960}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 select-none object-cover opacity-22 sm:h-[820px] sm:w-[820px]"
      />
      <img
        src={fernLeftSvg}
        alt=""
        aria-hidden="true"
        width={247}
        height={339}
        className="pointer-events-none absolute -bottom-10 -left-6 w-20 select-none opacity-65 sm:w-32 sm:opacity-80 lg:w-40"
      />
      <img
        src={fernRightSvg}
        alt=""
        aria-hidden="true"
        width={243}
        height={404}
        className="pointer-events-none absolute -bottom-12 -right-6 w-20 select-none opacity-65 sm:w-32 sm:opacity-80 lg:w-40"
      />

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center">
        <span className="tt-sticker-tab">Mari Jaga Bersama</span>

        <h2
          id="final-cta-heading"
          className="tt-event-headline mt-4 text-[clamp(1.6rem,5.4vw,3.25rem)]"
        >
          <span className="tt-event-headline-line tt-headline-cream">
            Satu aksi hari ini,
          </span>
          <span className="tt-event-headline-line tt-headline-lime">
            untuk bumi di masa depan.
          </span>
        </h2>

        <p className="mt-4 max-w-xl text-[0.9375rem] font-semibold leading-[1.6] text-[#e8f4e5] sm:text-base">
          Pelajari rangkaian Aksi Sobat Bumi UNUSIA 2026 atau pantau perkembangan pohon yang telah
          ditanam di Hutan Kota Bomang.
        </p>

        <div className="mt-7 flex w-full max-w-[300px] flex-col items-stretch justify-center gap-2.5 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:gap-4">
          <a href="#tentang" className="tt-cta-lime w-full sm:w-auto sm:px-6 sm:py-3.5 sm:text-base">
            Kenali Kegiatan
          </a>
          <a href="#tracking" className="tt-cta-cream w-full sm:w-auto sm:px-6 sm:py-3.5 sm:text-base">
            Cek Tracking
          </a>
        </div>

        <Link
          to="/participant/new"
          className="mt-4 inline-flex min-h-[44px] items-center rounded-lg px-3 text-sm font-bold text-[#c9f347] underline underline-offset-4 hover:text-[#fffdeb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
        >
          Catat pohon yang sudah ditanam
        </Link>
      </div>
    </section>
  )
}
