import { useState, type ComponentType } from 'react'
import {
  BarChart3,
  Download,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Trees,
  Users,
} from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '@/app/providers/authContext'
import { BrandMark, Button, Drawer } from '@/components/ui'
import { cn } from '@/lib/cn'

interface AdminNavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>
  end: boolean
}

const PRIMARY_NAV_ITEMS: readonly AdminNavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutGrid, end: true },
  { to: '/admin/review', label: 'Dokumentasi Pohon', icon: Trees, end: false },
  { to: '/admin/map', label: 'Peta Penanaman', icon: MapPin, end: false },
  { to: '/admin/analytics', label: 'Analitik', icon: BarChart3, end: false },
  { to: '/admin/participants', label: 'Peserta', icon: Users, end: false },
  { to: '/admin/export', label: 'Ekspor Data', icon: Download, end: false },
]

const SETTINGS_NAV_ITEM: AdminNavItem = {
  to: '/admin/system',
  label: 'Pengaturan',
  icon: Settings,
  end: false,
}

interface SidebarNavProps {
  collapsed: boolean
  isSigningOut: boolean
  onSignOut: () => void
  onNavigate?: (() => void) | undefined
}

function NavEntry({
  item,
  collapsed,
  onNavigate,
}: {
  item: AdminNavItem
  collapsed: boolean
  onNavigate?: (() => void) | undefined
}) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          'relative flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] text-sm no-underline transition-colors duration-150',
          collapsed ? 'justify-center px-0' : 'px-3',
          isActive
            ? 'bg-lime-tint font-bold text-forest before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-forest'
            : 'font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink',
        )
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden={true} strokeWidth={1.75} />
      {collapsed ? null : <span className="truncate">{item.label}</span>}
    </NavLink>
  )
}

function SidebarNav({ collapsed, isSigningOut, onSignOut, onNavigate }: SidebarNavProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav aria-label="Navigasi admin" className="flex-1 overflow-y-auto px-2.5 py-4">
        <ul className="space-y-1">
          {PRIMARY_NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavEntry item={item} collapsed={collapsed} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </nav>

      <div className="space-y-1 border-t border-border px-2.5 py-3">
        <NavEntry item={SETTINGS_NAV_ITEM} collapsed={collapsed} onNavigate={onNavigate} />
        <button
          type="button"
          disabled={isSigningOut}
          aria-busy={isSigningOut || undefined}
          title={collapsed ? 'Keluar' : undefined}
          aria-label={collapsed ? 'Keluar dari akun admin' : undefined}
          onClick={onSignOut}
          className={cn(
            'flex min-h-[44px] w-full items-center gap-2.5 rounded-[var(--radius-control)] text-sm font-semibold text-ink-secondary transition-colors duration-150 hover:bg-status-error-bg hover:text-status-error disabled:text-ink-muted',
            collapsed ? 'justify-center px-0' : 'px-3',
          )}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden={true} strokeWidth={1.75} />
          {collapsed ? null : (
            <span className="truncate">{isSigningOut ? 'Keluar...' : 'Keluar'}</span>
          )}
        </button>
      </div>
    </div>
  )
}

export function AdminShell() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)

  const adminName = auth.profile?.displayName ?? 'Admin'
  const adminEmail = auth.email
  const adminInitial = adminName.trim().charAt(0).toUpperCase() || 'A'

  async function handleSignOut() {
    setSignOutError(null)
    setIsSigningOut(true)
    try {
      const { error } = await auth.signOut()
      if (error) {
        setSignOutError(error)
        return
      }
      setMobileDrawerOpen(false)
      navigate('/admin/login', { replace: true })
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <div className="admin-theme flex min-h-dvh bg-canvas text-ink">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      <aside
        className={cn(
          'hidden shrink-0 border-r border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col',
          collapsed ? 'w-[68px]' : 'w-[236px]',
        )}
      >
        <div
          className={cn(
            'flex min-h-14 border-b border-border',
            collapsed
              ? 'flex-col items-center justify-center gap-1 px-2 py-2'
              : 'items-center justify-between gap-2 pl-4 pr-2',
          )}
        >
          <Link
            to="/admin"
            className="inline-flex min-h-[44px] min-w-0 items-center no-underline"
            aria-label="Dashboard Tree Tracker"
          >
            <BrandMark
              showWordmark={!collapsed}
              wordmarkClassName="whitespace-nowrap text-[0.75rem] tracking-[0.08em]"
            />
          </Link>

          <Button
            variant="ghost"
            iconOnly
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            onClick={() => setCollapsed((prev) => !prev)}
            className="h-[44px] w-[44px]"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" aria-hidden={true} strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="h-4 w-4 shrink-0" aria-hidden={true} strokeWidth={1.75} />
            )}
          </Button>
        </div>

        <SidebarNav
          collapsed={collapsed}
          isSigningOut={isSigningOut}
          onSignOut={() => void handleSignOut()}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="secondary"
              className="lg:hidden"
              aria-expanded={mobileDrawerOpen}
              aria-label="Buka menu admin"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <Menu className="h-4 w-4" aria-hidden={true} strokeWidth={1.75} />
              <span>Menu</span>
            </Button>

            <span className="truncate text-sm font-bold text-ink">Admin</span>
          </div>

          <div
            className="flex min-w-0 shrink-0 items-center gap-2.5"
            title={adminEmail ?? adminName}
          >
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-lime-tint text-xs font-extrabold text-forest"
            >
              {adminInitial}
            </span>
            <div className="hidden max-w-[13rem] min-w-0 sm:block">
              <p className="truncate text-xs font-bold leading-tight text-ink">{adminName}</p>
              {adminEmail ? (
                <p className="truncate text-[0.6875rem] leading-tight text-ink-muted">
                  {adminEmail}
                </p>
              ) : null}
            </div>
          </div>
        </header>

        {signOutError ? (
          <div
            role="alert"
            className="border-b border-status-error-border bg-status-error-bg px-4 py-2 text-xs font-semibold text-status-error sm:px-6 lg:px-8"
          >
            Gagal keluar: {signOutError}
          </div>
        ) : null}

        <Drawer
          open={mobileDrawerOpen}
          title="Menu Admin"
          onClose={() => setMobileDrawerOpen(false)}
        >
          <div className="flex h-full flex-col">
            <div className="border-b border-border px-4 py-3 sm:hidden">
              <p className="truncate text-sm font-bold text-ink">{adminName}</p>
              {adminEmail ? (
                <p className="truncate text-xs text-ink-muted">{adminEmail}</p>
              ) : null}
            </div>
            <SidebarNav
              collapsed={false}
              isSigningOut={isSigningOut}
              onSignOut={() => void handleSignOut()}
              onNavigate={() => setMobileDrawerOpen(false)}
            />
          </div>
        </Drawer>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
