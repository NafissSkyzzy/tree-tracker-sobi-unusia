import { Calendar, MapPin } from 'lucide-react'
import bananaLeftSvg from '@/assets/kv/banana-left.svg'
import bananaRightSvg from '@/assets/kv/banana-right.svg'
import canopyTopLeftSvg from '@/assets/kv/canopy-top-left.svg'
import canopyTopRightSvg from '@/assets/kv/canopy-top-right.svg'
import cornerLeavesLeftSvg from '@/assets/kv/corner-leaves-left.svg'
import cornerLeavesRightSvg from '@/assets/kv/corner-leaves-right.svg'
import fernLeftSvg from '@/assets/kv/fern-left.svg'
import fernRightSvg from '@/assets/kv/fern-right.svg'
import logoPertaminaFoundationWhite from '@/assets/kv/logo-pertamina-foundation-white.png'
import logoUnusiaWhite from '@/assets/kv/logo-unusia-white.png'
import radialRaysSvg from '@/assets/kv/radial-rays.svg'
import sparkleSvg from '@/assets/kv/sparkle.svg'
import vineTopLeftSvg from '@/assets/kv/vine-top-left.svg'
import vineTopRightSvg from '@/assets/kv/vine-top-right.svg'
import { EVENT_INFO } from '../constants/eventContent'
import heroPlantingIllustrationWebp from '@/assets/kv/hero-planting-illustration.webp'

const TRANSPARENT_PIXEL_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export function LandingHero() {
  return (
    <section
      id="beranda"
      aria-label="Aksi Sobat Bumi UNUSIA 2026"
      className="tt-hero flex min-h-[calc(100svh-3.5rem)] flex-col justify-start px-4 pt-14 pb-10 sm:px-6 sm:py-8 lg:min-h-[calc(100svh-4rem)] lg:items-center lg:justify-center lg:px-8 lg:py-12"
    >
      {/* Subtle 12-ray sunburst from FigCraft Banner 4:2 */}
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={1200}
        height={1200}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 select-none object-cover opacity-25 sm:h-[1120px] sm:w-[1120px] sm:opacity-35 lg:h-[1440px] lg:w-[1440px]"
      />

      {/* Original FigCraft tropical canopy foliage strictly framing outer corners */}
      <img
        src={canopyTopLeftSvg}
        alt=""
        aria-hidden="true"
        width={463}
        height={309}
        className="pointer-events-none absolute -left-8 -top-6 hidden w-52 select-none opacity-80 sm:block lg:w-72"
      />
      <img
        src={canopyTopRightSvg}
        alt=""
        aria-hidden="true"
        width={133}
        height={241}
        className="pointer-events-none absolute -right-4 -top-2 hidden w-24 select-none opacity-80 sm:block lg:w-32"
      />
      <img
        src={vineTopLeftSvg}
        alt=""
        aria-hidden="true"
        width={302}
        height={246}
        className="pointer-events-none absolute -left-3 -top-2 w-16 select-none opacity-75 sm:-left-4 sm:w-36 sm:opacity-90 lg:w-48"
      />
      <img
        src={vineTopRightSvg}
        alt=""
        aria-hidden="true"
        width={197}
        height={223}
        className="pointer-events-none absolute -right-2 -top-2 w-14 select-none opacity-75 sm:-right-3 sm:w-28 sm:opacity-90 lg:w-40"
      />
      <img
        src={bananaLeftSvg}
        alt=""
        aria-hidden="true"
        width={192}
        height={543}
        className="pointer-events-none absolute -bottom-10 -left-7 w-14 select-none opacity-65 sm:-bottom-16 sm:-left-6 sm:w-28 sm:opacity-90 lg:w-36"
      />
      <img
        src={bananaRightSvg}
        alt=""
        aria-hidden="true"
        width={207}
        height={605}
        className="pointer-events-none absolute -bottom-10 -right-7 w-14 select-none opacity-65 sm:-bottom-16 sm:-right-6 sm:w-28 sm:opacity-90 lg:w-40"
      />
      <img
        src={fernLeftSvg}
        alt=""
        aria-hidden="true"
        width={247}
        height={339}
        className="pointer-events-none absolute -bottom-10 left-0 hidden w-28 select-none opacity-85 md:block lg:w-40"
      />
      <img
        src={fernRightSvg}
        alt=""
        aria-hidden="true"
        width={243}
        height={404}
        className="pointer-events-none absolute -bottom-12 right-0 hidden w-28 select-none opacity-85 md:block lg:w-40"
      />
      <img
        src={cornerLeavesLeftSvg}
        alt=""
        aria-hidden="true"
        width={404}
        height={220}
        className="pointer-events-none absolute -bottom-8 left-0 hidden w-44 select-none opacity-80 lg:block xl:w-64"
      />
      <img
        src={cornerLeavesRightSvg}
        alt=""
        aria-hidden="true"
        width={462}
        height={292}
        className="pointer-events-none absolute -bottom-8 right-0 hidden w-48 select-none opacity-80 lg:block xl:w-72"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-col items-center text-center lg:scale-[1.02]">
        {/* Official UNUSIA & Pertamina Foundation white transparent logos */}
        <div className="mb-5 flex flex-nowrap items-center justify-center gap-3.5 sm:mb-7 sm:gap-7 lg:mb-10 lg:gap-9">
          <img
            src={logoUnusiaWhite}
            alt="Logo Universitas Nahdlatul Ulama Indonesia"
            width={459}
            height={97}
            fetchPriority="high"
            className="h-7 w-auto max-w-[44%] object-contain sm:h-8 sm:max-w-none lg:h-11"
          />
          <span className="h-4 w-px shrink-0 bg-[#fffdeb]/40 sm:h-6" aria-hidden="true" />
          <img
            src={logoPertaminaFoundationWhite}
            alt="Logo Pertamina Foundation"
            width={384}
            height={103}
            fetchPriority="high"
            className="h-5 w-auto max-w-[40%] object-contain sm:h-8 sm:max-w-none lg:h-11"
          />
        </div>

        {/* Mobile-only planting illustration (0 B fetched on desktop >= 1024px) */}
        <div className="my-3 flex w-full justify-center lg:hidden">
          <picture className="flex w-full justify-center">
            <source
              media="(max-width: 1023px)"
              srcSet={heroPlantingIllustrationWebp}
              type="image/webp"
              width={1020}
              height={667}
            />
            <img
              src={TRANSPARENT_PIXEL_DATA_URI}
              alt=""
              aria-hidden="true"
              width={1020}
              height={667}
              decoding="async"
              fetchPriority="high"
              className="h-auto w-full max-w-[340px] object-contain"
            />
          </picture>
        </div>

        {/* Double-stroke Fredoka sticker headline */}
        <div className="relative flex w-full items-center justify-center">
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={46}
            height={46}
            className="pointer-events-none mr-3 mb-10 hidden h-7 w-7 shrink-0 select-none md:block"
          />
          <h1 className="tt-event-headline">
            <span className="tt-event-headline-line tt-headline-cream">
              AKSI SOBAT BUMI
            </span>
            <span className="tt-event-headline-line tt-headline-lime">
              UNUSIA 2026
            </span>
          </h1>
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={46}
            height={46}
            className="pointer-events-none ml-3 mt-12 hidden h-8 w-8 shrink-0 select-none md:block"
          />
        </div>

        <p className="mt-5 w-full max-w-md text-sm font-bold leading-[1.6] text-[#fffdeb] sm:mt-6 sm:max-w-2xl sm:text-[1.0625rem] sm:leading-[1.6] lg:mt-8 lg:max-w-4xl lg:text-xl lg:leading-relaxed">
          Aksi nyata kepedulian lingkungan melalui kegiatan penanaman pohon bersama mahasiswa dan
          komunitas Sobat Bumi UNUSIA untuk menghadirkan ruang hijau yang lebih sehat.
        </p>

        {/* Key event metadata pills */}
        <ul
          aria-label="Waktu dan lokasi acara"
          className="mt-6 flex w-full flex-wrap items-center justify-center gap-2 sm:mt-7 sm:gap-2.5 lg:mt-9"
        >
          <li className="tt-hero-fact min-w-0 gap-1.5 px-3 py-1.5 text-xs tracking-normal sm:gap-2 sm:px-3.5 sm:py-2 sm:text-xs lg:gap-2.5 lg:px-5 lg:py-3 lg:text-sm">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#c9f347]" aria-hidden="true" strokeWidth={2.25} />
            <span>28 DES 2026</span>
          </li>
          <li className="tt-hero-fact min-w-0 max-w-full gap-1.5 whitespace-normal px-3 py-1.5 text-center text-xs tracking-normal sm:gap-2 sm:whitespace-nowrap sm:px-3.5 sm:py-2 sm:text-xs lg:gap-2.5 lg:px-5 lg:py-3 lg:text-sm">
            <MapPin
              className="h-3.5 w-3.5 shrink-0 text-[#c9f347]"
              aria-hidden="true"
              strokeWidth={2.25}
            />
            <span>
              {`${EVENT_INFO.venueName}, ${EVENT_INFO.venueArea}`.toUpperCase()}
            </span>
          </li>
        </ul>

        <div className="mt-7 flex w-full flex-wrap items-center justify-center gap-3 sm:mt-9 sm:gap-4 lg:mt-10">
          <a
            href="#tentang"
            className="tt-cta-lime min-h-[44px] rounded-xl px-4 py-2.5 text-sm sm:min-h-[48px] sm:gap-2 sm:px-5 sm:py-3 lg:min-h-[52px] lg:px-6 lg:py-3.5 lg:text-base"
          >
            <span>Kenali Aksi Kami</span>
            <svg viewBox="0 0 40 40" className="h-4 w-4 shrink-0 lg:h-5 lg:w-5" aria-hidden="true">
              <circle cx="20" cy="20" r="20" fill="#123d1b" />
              <path d="M11 20h17m-7-8 8 8-8 8" fill="none" stroke="#fffdeb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>

          <a
            href="#tracking"
            className="tt-cta-cream min-h-[44px] rounded-xl px-4 py-2.5 text-sm sm:min-h-[48px] sm:gap-2 sm:px-5 sm:py-3 lg:min-h-[52px] lg:px-6 lg:py-3.5 lg:text-base"
          >
            <span>Cek Tracking</span>
            <svg viewBox="0 0 40 40" className="h-4 w-4 shrink-0 lg:h-5 lg:w-5" aria-hidden="true">
              <circle cx="20" cy="20" r="20" fill="#123d1b" />
              <path d="M11 20h17m-7-8 8 8-8 8" fill="none" stroke="#fffdeb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
        </div>
      </div>
    </section>
  )
}
