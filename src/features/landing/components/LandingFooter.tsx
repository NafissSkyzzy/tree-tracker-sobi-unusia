import { Link } from 'react-router-dom'
import logoPertaminaFoundationWhite from '@/assets/kv/logo-pertamina-foundation-white.png'
import logoUnusiaWhite from '@/assets/kv/logo-unusia-white.png'
import { BrandMark } from '@/components/ui'

export function LandingFooter() {
  return (
    <footer className="tt-footer">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-sm space-y-3">
            <BrandMark
              className="text-[#c9f347] [&_svg]:text-[#c9f347]"
              wordmarkClassName="tt-display text-base font-bold tracking-[0.06em] text-[#fffdeb]"
            />
            <p className="text-sm font-semibold leading-6 text-[#e8f4e5]">
              Dokumentasi penanaman pohon digital Aksi Sobat Bumi UNUSIA 2026. Setiap titik yang
              tampil di halaman ini berasal dari catatan terverifikasi.
            </p>
          </div>

          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-12">
            <nav aria-label="Tautan cepat" className="space-y-2.5">
              <h2 className="tt-display text-sm font-bold tracking-[0.04em] uppercase text-[#c9f347]">
                Navigasi
              </h2>
              <ul className="space-y-0.5 text-sm font-bold">
                <li>
                  <Link
                    to="/participant/new"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#fffdeb] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Dokumentasikan Pohon
                  </Link>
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
                    to="/map"
                    className="inline-flex min-h-[44px] items-center rounded-md px-1 text-[#fffdeb] no-underline hover:text-[#c9f347] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                  >
                    Peta Layar Penuh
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

            <div className="space-y-3">
              <h2 className="tt-display text-sm font-bold tracking-[0.04em] uppercase text-[#c9f347]">
                Penyelenggara
              </h2>
              <div className="flex flex-wrap items-center gap-5">
                <img
                  src={logoUnusiaWhite}
                  alt="Logo Universitas Nahdlatul Ulama Indonesia"
                  width={459}
                  height={97}
                  loading="lazy"
                  className="h-7 w-auto object-contain"
                />
                <img
                  src={logoPertaminaFoundationWhite}
                  alt="Logo Pertamina Foundation"
                  width={384}
                  height={103}
                  loading="lazy"
                  className="h-7 w-auto object-contain"
                />
              </div>
              <p className="text-xs font-semibold text-[#c8ddaa]">
                Aksi Sobat Bumi &middot; Universitas Nahdlatul Ulama Indonesia 2026
              </p>
            </div>
          </div>
        </div>

        {/* Official social identity strip echoing FigCraft SOSIALISASI & PENDAFTARAN PESERTA.
            Partner red #C50200 is strictly reserved for Pertamina Foundation identity per DESIGN.md. */}
        <div className="mt-10 flex flex-col items-center gap-2.5 border-t border-[#80b949]/30 pt-6">
          <p className="rounded-md bg-[#fffdeb] px-3.5 py-1 text-xs font-extrabold tracking-[0.02em] text-[#c50200]">
            @sobatbumi_unusia
          </p>
          <p className="tt-partner-strip flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-md px-4 py-1.5 text-center text-xs font-extrabold">
            <span>Instagram: pertamina.foundation</span>
            <span aria-hidden="true">&middot;</span>
            <span>X: pertaminapf</span>
            <span aria-hidden="true">&middot;</span>
            <span>pertaminafoundation.org</span>
          </p>
        </div>
      </div>
    </footer>
  )
}
