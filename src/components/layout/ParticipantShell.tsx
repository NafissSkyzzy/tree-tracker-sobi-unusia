import { ClipboardList, Plus } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Badge, BrandMark } from '@/components/ui'
import { cn } from '@/lib/cn'

const PARTICIPANT_NAV = [
  { to: '/participant/new', label: 'Catat Pohon', fullLabel: 'Catat Pohon', icon: Plus, end: true },
  { to: '/participant/records', label: 'Cek Kode Pelacakan', fullLabel: 'Cek Kode Pelacakan', icon: ClipboardList, end: false },
] as const

export function ParticipantShell() {
  const { pathname } = useLocation()
  const normalizedPath = pathname.replace(/\/+$/, '')
  const isFocusedFormRoute = normalizedPath === '/participant/new'
  const isRecordsRoute = normalizedPath === '/participant/records'
  const isMapRoute = normalizedPath === '/participant/map'
  const hideTopHeader = isFocusedFormRoute || isMapRoute || isRecordsRoute
  const hideBottomNav = isFocusedFormRoute || isRecordsRoute || isMapRoute

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      {!hideTopHeader ? (
        <header className="sticky top-0 z-30 border-b border-border bg-surface">
          <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6 lg:max-w-5xl lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                to="/"
                className="inline-flex min-h-[44px] shrink-0 items-center no-underline"
                aria-label="Kembali ke beranda Tree Tracker"
              >
                <BrandMark wordmarkClassName="hidden sm:inline" />
              </Link>
              <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />
              <span className="truncate text-sm font-semibold text-ink sm:text-xs sm:font-medium sm:text-ink-secondary">
                Peserta
              </span>
            </div>

            <nav aria-label="Navigasi peserta" className="hidden items-center gap-1 lg:flex">
              {PARTICIPANT_NAV.map((item) => (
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
                  {item.fullLabel}
                </NavLink>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <Badge tone="neutral">Publik</Badge>
            </div>
          </div>
        </header>
      ) : null}

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          'mx-auto w-full max-w-4xl flex-1 px-4 focus:outline-none sm:px-6 lg:max-w-5xl lg:px-8',
          hideBottomNav
            ? 'pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:pt-6 lg:py-8'
            : hideTopHeader
              ? 'pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:pt-6 lg:py-8'
              : 'pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:pt-7 lg:py-8',
        )}
      >
        <Outlet />
      </main>

      {!hideBottomNav ? (
        <nav
          aria-label="Navigasi bawah peserta"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <ul className="mx-auto grid max-w-xl grid-cols-2">
            {PARTICIPANT_NAV.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.to} className="min-w-0">
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-2 text-center text-[0.75rem] font-medium leading-tight no-underline transition-colors duration-150',
                        isActive
                          ? 'text-forest font-semibold before:absolute before:inset-x-2 before:top-0 before:h-[3px] before:bg-forest'
                          : 'text-ink-muted hover:text-ink active:bg-surface-muted',
                      )
                    }
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  )
}
