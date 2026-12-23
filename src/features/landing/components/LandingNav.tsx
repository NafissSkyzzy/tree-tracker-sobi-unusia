import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Menu, X } from 'lucide-react'
import { BrandMark } from '@/components/ui'

const NAV_ITEMS = [
  { href: '#tentang', label: 'Tentang' },
  { href: '#misi-600', label: 'Misi 600' },
  { href: '#informasi-acara', label: 'Acara' },
  { href: '#rundown', label: 'Rundown' },
  { href: '#tracking', label: 'Tracking' },
] as const

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const drawerRef = useRef<HTMLDivElement | null>(null)
  const wasOpenRef = useRef(false)

  // Close drawer automatically if screen widens to desktop inline nav.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => {
      mq.removeEventListener('change', onChange)
    }
  }, [])

  // Lock background scroll, manage focus trap, and handle Escape cleanly.
  useEffect(() => {
    if (menuOpen) {
      wasOpenRef.current = true
      const prevOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      // Wait for visibility to flip to visible so focus lands reliably inside the dialog.
      const focusTimer = window.setTimeout(() => {
        closeButtonRef.current?.focus()
      }, 40)

      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          setMenuOpen(false)
          return
        }
        if (event.key !== 'Tab' || !drawerRef.current) return
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled])',
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (!first || !last) return

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }

      window.addEventListener('keydown', onKeyDown)
      return () => {
        window.clearTimeout(focusTimer)
        document.body.style.overflow = prevOverflow
        window.removeEventListener('keydown', onKeyDown)
      }
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false
      triggerRef.current?.focus()
    }
    return undefined
  }, [menuOpen])

  const closeMenu = () => setMenuOpen(false)

  return (
    <>
      <header className="tt-nav sticky top-0 z-40">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-3 px-3.5 sm:min-h-16 sm:px-6 lg:px-8">
          <a
            href="#beranda"
            aria-label="Aksi Sobat Bumi UNUSIA 2026, kembali ke atas"
            className="inline-flex min-h-[44px] min-w-0 shrink items-center gap-2 rounded-lg no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
          >
            <BrandMark
              showWordmark={false}
              className="text-[#c9f347] [&_svg]:h-5 [&_svg]:w-5 [&_svg]:text-[#c9f347] sm:[&_svg]:h-[22px] sm:[&_svg]:w-[22px]"
            />
            <span className="tt-display truncate text-[0.875rem] font-bold tracking-[0.03em] text-[#fffdeb] sm:text-[0.95rem]">
              Sobat Bumi <span className="text-[#c9f347]">UNUSIA</span>
            </span>
          </a>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => (
              <a key={item.href} href={item.href} className="tt-nav-link">
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <a
              href="#tracking"
              className="tt-cta-lime hidden min-h-[44px] px-4 py-2 text-xs sm:inline-flex lg:text-sm"
            >
              Cek Tracking
            </a>

            <button
              ref={triggerRef}
              type="button"
              aria-expanded={menuOpen}
              aria-controls="landing-overlay-nav"
              aria-label="Buka menu navigasi"
              onClick={() => setMenuOpen(true)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#95d43a]/75 bg-[#174b21] px-3 text-xs font-extrabold text-[#fffdeb] transition-colors hover:bg-[#205929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347] sm:text-sm lg:hidden"
            >
              <Menu className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2.25} />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>

      {createPortal(
        <div className="tt-landing-overlay">
          <div
            className="tt-overlay-backdrop"
            data-open={menuOpen ? 'true' : 'false'}
            aria-hidden="true"
            onClick={closeMenu}
          />
          <div
            ref={drawerRef}
            id="landing-overlay-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            aria-hidden={!menuOpen}
            data-open={menuOpen ? 'true' : 'false'}
            className="tt-overlay-drawer"
          >
            <div className="flex min-h-14 items-center justify-between border-b border-[#95d43a]/30 px-4">
              <span className="tt-display text-sm font-bold tracking-[0.04em] uppercase text-[#c9f347]">
                Navigasi
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                tabIndex={menuOpen ? 0 : -1}
                onClick={closeMenu}
                aria-label="Tutup menu navigasi"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#95d43a]/50 bg-[#174b21] text-[#fffdeb] transition-colors hover:bg-[#205929] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
              >
                <X className="h-5 w-5" aria-hidden="true" strokeWidth={2.25} />
              </button>
            </div>

            <nav aria-label="Navigasi menu" className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 py-4">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={closeMenu}
                  className="flex min-h-[48px] items-center rounded-xl px-3.5 text-base font-extrabold text-[#fffdeb] no-underline transition-colors hover:bg-[#205929] hover:text-[#c9f347] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
                >
                  {item.label}
                </a>
              ))}

              <div className="mt-5 border-t border-[#95d43a]/25 pt-5">
                <a
                  href="#tracking"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={closeMenu}
                  className="tt-cta-lime w-full"
                >
                  Cek Tracking
                </a>
                <a
                  href="#tentang"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={closeMenu}
                  className="tt-cta-cream mt-2.5 w-full"
                >
                  Kenali Aksi Kami
                </a>
              </div>
            </nav>

            <div className="border-t border-[#95d43a]/25 px-4 py-4 text-xs font-bold text-[#c8ddaa]">
              <p className="text-[#fffdeb]">Aksi Sobat Bumi UNUSIA 2026</p>
              <p className="mt-0.5">28 Desember 2026 &middot; Hutan Kota Bomang</p>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
