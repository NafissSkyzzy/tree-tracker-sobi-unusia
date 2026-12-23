import { Link } from 'react-router-dom'
import { BrandMark } from '@/components/ui'
import { EVENT_INFO } from '../constants/eventContent'

export function LandingFooter() {
  return (
    <footer className="tt-footer">
      <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex flex-col gap-7 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-sm space-y-2.5">
            <div className="inline-flex items-center gap-2">
              <BrandMark
                showWordmark={false}
                className="text-[#c9f347] [&_svg]:h-5 [&_svg]:w-5 [&_svg]:text-[#c9f347]"
              />
              <span className="tt-display text-base font-bold tracking-[0.03em] text-[#fffdeb]">
                Aksi Sobat Bumi <span className="text-[#c9f347]">UNUSIA 2026</span>
              </span>
            </div>
            <p className="text-[0.8125rem] font-semibold leading-relaxed text-[#e8f4e5] sm:text-sm">
              Halaman informasi resmi dan pemantauan penanaman 600 pohon di {EVENT_INFO.venueName},{' '}
              {EVENT_INFO.venueArea}.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:flex sm:gap-14">
            <nav aria-label="Bagian halaman" className="space-y-1.5">
              <h2 className="tt-display text-xs font-bold tracking-[0.04em] uppercase text-[#c9f347] sm:text-sm">
                Acara
              </h2>
              <ul className="space-y-0.5 text-[0.8125rem] font-bold sm:text-sm">
                <li>
                  <a
                    href="#tentang"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#fffdeb] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Tentang
                  </a>
                </li>
                <li>
                  <a
                    href="#misi-600"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#fffdeb] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Misi 600 Pohon
                  </a>
                </li>
                <li>
                  <a
                    href="#rundown"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#fffdeb] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Rundown
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Layanan pemantauan" className="space-y-1.5">
              <h2 className="tt-display text-xs font-bold tracking-[0.04em] uppercase text-[#c9f347] sm:text-sm">
                Tree Tracker
              </h2>
              <ul className="space-y-0.5 text-[0.8125rem] font-bold sm:text-sm">
                <li>
                  <a
                    href="#tracking"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#fffdeb] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Pantau Jejak
                  </a>
                </li>
                <li>
                  <Link
                    to="/participant/records"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#fffdeb] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Cek Kode Pelacakan
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/login"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#c8ddaa] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Masuk Pengelola
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        {/* Official social identity strip (partner red #C50200 reserved strictly for Pertamina Foundation per DESIGN.md). */}
        <div className="mt-8 flex flex-col items-center gap-2 border-t border-[#80b949]/30 pt-5 sm:mt-10 sm:gap-2.5 sm:pt-6">
          <p className="rounded-md bg-[#fffdeb] px-3.5 py-1 text-xs font-extrabold tracking-[0.02em] text-[#c50200]">
            {EVENT_INFO.instagramHandle}
          </p>
          <ul
            aria-label="Kanal resmi Pertamina Foundation"
            className="tt-partner-strip flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-md px-4 py-1.5 text-center text-[0.6875rem] font-extrabold leading-snug sm:text-xs"
          >
            <li>Instagram: {EVENT_INFO.pertaminaInstagram}</li>
            <li>X: {EVENT_INFO.pertaminaX}</li>
            <li>{EVENT_INFO.pertaminaWebsite}</li>
          </ul>
        </div>
      </div>
    </footer>
  )
}
