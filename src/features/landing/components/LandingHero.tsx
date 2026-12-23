import { Link } from 'react-router-dom'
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
import { StickerDisplayWordmark } from './StickerDisplayWordmark'

export function LandingHero() {
  return (
    <section
      id="beranda"
      aria-label="Tree Tracker Sobat Bumi"
      className="tt-hero px-4 pb-20 pt-10 sm:px-6 sm:pb-24 sm:pt-12 lg:px-8 lg:pb-28 lg:pt-14"
    >
      {/* Subtle 12-ray sunburst from FigCraft Banner 4:2 */}
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={1200}
        height={1200}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 select-none object-cover opacity-35 sm:h-[1120px] sm:w-[1120px] lg:h-[1440px] lg:w-[1440px]"
      />

      {/* Canopy silhouettes & tropical corner foliage strictly framing edges */}
      <img
        src={canopyTopLeftSvg}
        alt=""
        aria-hidden="true"
        width={463}
        height={309}
        className="pointer-events-none absolute -left-8 -top-6 hidden w-56 select-none opacity-80 sm:block lg:w-72"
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
        className="pointer-events-none absolute -left-4 -top-2 w-24 select-none opacity-90 sm:w-40 lg:w-52"
      />
      <img
        src={vineTopRightSvg}
        alt=""
        aria-hidden="true"
        width={197}
        height={223}
        className="pointer-events-none absolute -right-3 -top-2 w-20 select-none opacity-90 sm:w-32 lg:w-40"
      />
      <img
        src={bananaLeftSvg}
        alt=""
        aria-hidden="true"
        width={192}
        height={543}
        className="pointer-events-none absolute -bottom-16 -left-8 w-20 select-none opacity-90 sm:-left-6 sm:w-28 lg:w-36"
      />
      <img
        src={bananaRightSvg}
        alt=""
        aria-hidden="true"
        width={207}
        height={605}
        className="pointer-events-none absolute -bottom-16 -right-8 w-20 select-none opacity-90 sm:-right-6 sm:w-28 lg:w-40"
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
        className="pointer-events-none absolute -bottom-8 left-0 hidden w-48 select-none opacity-80 lg:block xl:w-64"
      />
      <img
        src={cornerLeavesRightSvg}
        alt=""
        aria-hidden="true"
        width={462}
        height={292}
        className="pointer-events-none absolute -bottom-8 right-0 hidden w-52 select-none opacity-80 lg:block xl:w-72"
      />

      <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center text-center">
        {/* Official UNUSIA & Pertamina Foundation white logos from FigCraft SOBAT BUMI */}
        <div className="mb-6 flex flex-wrap items-center justify-center gap-5 sm:mb-8 sm:gap-7">
          <img
            src={logoUnusiaWhite}
            alt="Logo Universitas Nahdlatul Ulama Indonesia"
            width={459}
            height={97}
            fetchPriority="high"
            className="h-7 w-auto object-contain sm:h-9"
          />
          <span className="h-6 w-px bg-[#fffdeb]/35" aria-hidden="true" />
          <img
            src={logoPertaminaFoundationWhite}
            alt="Logo Pertamina Foundation"
            width={384}
            height={103}
            fetchPriority="high"
            className="h-7 w-auto object-contain sm:h-9"
          />
        </div>

        {/* Two-layer SVG display sticker (1 of max 2 per page) */}
        <div className="relative flex w-full items-center justify-center">
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={46}
            height={46}
            className="pointer-events-none mr-2 mb-10 hidden h-8 w-8 shrink-0 select-none md:block"
          />
          <StickerDisplayWordmark />
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={46}
            height={46}
            className="pointer-events-none ml-2 mt-12 hidden h-9 w-9 shrink-0 select-none md:block"
          />
        </div>

        {/* Ribbon adapted from FigCraft Banner 4:2 node 1159 */}
        <p className="tt-ribbon tt-display mt-5 inline-flex max-w-full flex-wrap items-center justify-center px-5 py-2 text-[0.8125rem] font-bold tracking-[0.04em] uppercase sm:mt-6 sm:px-7 sm:py-2.5 sm:text-base">
          AKSI SOBAT BUMI &middot; UNUSIA 2026
        </p>

        <p className="mt-5 max-w-2xl rounded-2xl bg-[#113f1c]/80 px-4 py-2.5 text-[0.9375rem] font-bold leading-relaxed text-[#fffdeb] sm:text-base">
          Peta terbuka dan dokumentasi penanaman pohon berbasis foto lapangan serta koordinat GPS
          perangkat, tanpa perlu membuat akun.
        </p>

        <div className="mt-7 flex w-full flex-col items-stretch justify-center gap-3 sm:mt-8 sm:w-auto sm:flex-row sm:items-center sm:gap-4">
          <Link to="/participant/new" className="tt-cta-lime px-6 py-3.5 text-base">
            Dokumentasikan Pohon
          </Link>
          <a href="#peta" className="tt-cta-cream px-6 py-3.5 text-base">
            Lihat Peta Penanaman
          </a>
        </div>
      </div>
    </section>
  )
}
