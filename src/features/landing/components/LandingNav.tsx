import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { BrandMark } from '@/components/ui'

const NAV_ITEMS = [
  { href: '#peta', label: 'Peta' },
  { href: '#daftar-pohon', label: 'Daftar Pohon' },
  { href: '#tentang', label: 'Tentang' },
] as const

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (menuOpen) {
      wasOpenRef.current = true
      closeButtonRef.current?.focus()
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          setMenuOpen(false)
        }
      }
      window.addEventListener('keydown', onKeyDown)
      return () => {
        window.removeEventListener('keydown', onKeyDown)
      }
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false
      triggerRef.current?.focus()
    }
    return undefined
  }, [menuOpen])

  return (
    <header className="tt-nav sticky top-0 z-40">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#beranda"
          aria-label="Tree Tracker, kembali ke atas"
          className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
        >
          <BrandMark
            className="text-[#c9f347] [&_svg]:text-[#c9f347]"
            wordmarkClassName="tt-display text-[0.95rem] font-bold tracking-[0.06em] text-[#fffdeb]"
          />
        </a>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href} className="tt-nav-link">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            to="/participant/new"
            className="tt-cta-lime hidden min-h-[44px] px-4 py-2 text-sm sm:inline-flex"
          >
            Dokumentasikan Pohon
          </Link>

          <button
            ref={triggerRef}
            type="button"
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#95d43a]/70 bg-[#174b21] px-3 text-sm font-extrabold text-[#fffdeb] transition-colors hover:bg-[#205929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347] md:hidden"
          >
            {menuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
            )}
            <span>Menu</span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div
          id="landing-mobile-menu"
          className="border-t border-[#95d43a]/30 bg-[#113f1c] px-4 pb-5 pt-3 md:hidden"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="tt-display text-xs font-bold tracking-[0.06em] uppercase text-[#c9f347]">
              Navigasi
            </span>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Tutup menu navigasi"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#fffdeb] hover:bg-[#205929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
            >
              <X className="h-5 w-5" aria-hidden="true" strokeWidth={2.25} />
            </button>
          </div>
          <nav aria-label="Navigasi mobile" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[48px] items-center rounded-xl px-3.5 text-base font-extrabold text-[#fffdeb] no-underline hover:bg-[#205929] hover:text-[#c9f347] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
              >
                {item.label}
              </a>
            ))}
            <Link
              to="/participant/new"
              onClick={() => setMenuOpen(false)}
              className="tt-cta-lime mt-3 w-full"
            >
              Dokumentasikan Pohon
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  )
}
