import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { BrandMark, Button, Drawer } from '@/components/ui'
import { cn } from '@/lib/cn'

const PUBLIC_NAV = [
  { to: '/', label: 'Beranda', end: true },
  { to: '/participant', label: 'Peserta', end: false },
  { to: '/admin', label: 'Admin', end: false },
  { to: '/design-system', label: 'Sistem Desain', end: false },
] as const

export interface AppShellProps {
  children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center no-underline"
            aria-label="Beranda Tree Tracker"
          >
            <BrandMark />
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'relative inline-flex min-h-[44px] items-center px-3 text-sm font-medium no-underline transition-colors duration-150',
                    isActive
                      ? 'text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-forest'
                      : 'text-ink-muted hover:text-ink',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <Button
            variant="secondary"
            className="md:hidden"
            aria-expanded={menuOpen}
            aria-label="Buka menu navigasi"
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            <span>Menu</span>
          </Button>
        </div>
      </header>

      <Drawer open={menuOpen} title="Navigasi" onClose={() => setMenuOpen(false)}>
        <nav aria-label="Navigasi mobile" className="flex flex-col py-2">
          {PUBLIC_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  'relative flex min-h-[48px] items-center px-5 text-sm font-medium no-underline transition-colors duration-150',
                  isActive
                    ? 'bg-forest-tint text-forest font-semibold before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-forest'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </Drawer>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 focus:outline-none sm:px-6 sm:py-10 lg:px-8 lg:py-12"
      >
        {children}
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>Tree Tracker, sistem dokumentasi dan geotagging penanaman pohon.</p>
          <p>Skema database: public.trees dan public.admin_profiles</p>
        </div>
      </footer>
    </div>
  )
}
