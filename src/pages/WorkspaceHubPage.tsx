import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Badge, Card } from '@/components/ui'
import { env } from '@/config/env'

export function WorkspaceHubPage() {
  const hasValidationErrors = env.validationErrors.length > 0
  const envTone = hasValidationErrors
    ? 'error'
    : env.isSupabaseConfigured
      ? 'forest'
      : 'warning'
  const envLabel = hasValidationErrors
    ? 'Konfigurasi tidak valid'
    : env.isSupabaseConfigured
      ? 'Env terkonfigurasi'
      : 'Belum terhubung'

  return (
    <div className="space-y-10 sm:space-y-14">
      <section className="grid grid-cols-1 gap-8 border-b border-border pb-10 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-end lg:gap-12">
        <div className="min-w-0 space-y-5">
          <h1 className="max-w-xl text-[clamp(1.875rem,3.6vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ink">
            Dokumentasi dan geotagging penanaman pohon digital
          </h1>
          <p className="max-w-xl text-[0.9375rem] leading-7 text-ink-secondary sm:text-base">
            Satu aplikasi yang menyatukan formulir lapangan untuk peserta dengan pemeriksaan data,
            peta penanaman, dan analisis data bagi administrator. Pilih area kerja di bawah ini.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/participant"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-forest bg-forest px-5 py-2.5 text-[0.9375rem] font-medium text-surface no-underline transition-colors duration-150 hover:bg-forest-hover active:bg-forest-active"
            >
              <span>Buka Halaman Peserta</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            </Link>
            <Link
              to="/admin"
              className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-control)] border border-border-strong bg-surface px-5 py-2.5 text-[0.9375rem] font-medium text-ink no-underline transition-colors duration-150 hover:border-forest hover:bg-forest-tint"
            >
              Buka Panel Admin
            </Link>
          </div>
        </div>

        <aside className="min-w-0 space-y-4 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-ink">Status konfigurasi Supabase</h2>
            <Badge tone={envTone} shape={env.isSupabaseConfigured ? 'solid' : 'ring'}>
              {envLabel}
            </Badge>
          </div>
          <p className="text-sm leading-6 text-ink-secondary">
            Status di atas hanya memeriksa keberadaan konfigurasi environment. Seluruh tabel, peta,
            dan grafik tidak menampilkan data buatan.
          </p>
          <dl className="grid grid-cols-2 gap-4 border-t border-border pt-4 text-xs">
            <div>
              <dt className="text-ink-muted">Tabel utama</dt>
              <dd className="mt-1 font-mono text-ink">public.trees</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Profil admin</dt>
              <dd className="mt-1 font-mono text-ink">public.admin_profiles</dd>
            </div>
          </dl>
        </aside>
      </section>

      <section aria-labelledby="workspaces-heading" className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
        <div className="min-w-0 space-y-3 border-t-2 border-forest pt-5">
          <h2 id="workspaces-heading" className="text-lg font-semibold tracking-[-0.01em] text-ink">
            Area Peserta
          </h2>
          <p className="text-sm leading-6 text-ink-secondary">
            Dirancang mobile-first dan dapat diakses publik tanpa login. Mencakup navigasi bawah di
            ponsel dan tablet, target sentuh 44px sampai 48px, pengambilan GPS langsung dari
            perangkat, unggah foto berbasis kamera, pencarian kode pelacakan, dan peta non-PII.
          </p>
          <p className="font-mono text-xs text-ink-muted">/participant, /participant/new, /participant/records</p>
          <div className="pt-1">
            <Link
              to="/participant"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-forest underline underline-offset-4 hover:text-forest-hover"
            >
              Lihat halaman peserta
            </Link>
          </div>
        </div>

        <div className="min-w-0 space-y-3 border-t-2 border-ink pt-5">
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">
            Area Admin
          </h2>
          <p className="text-sm leading-6 text-ink-secondary">
            Dilindungi login Supabase Auth untuk memeriksa dan mengelola seluruh dokumentasi pohon.
            Dilengkapi navigasi samping yang dapat diciutkan, menu laci di mobile, tabel responsif,
            peta penanaman, analisis data, dan pengaturan sistem.
          </p>
          <p className="font-mono text-xs text-ink-muted">/admin, /admin/review, /admin/map, /admin/analytics</p>
          <div className="pt-1">
            <Link
              to="/admin"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-forest underline underline-offset-4 hover:text-forest-hover"
            >
              Masuk ke panel admin
            </Link>
          </div>
        </div>
      </section>

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2 className="text-[0.9375rem] font-semibold text-ink">
            Sistem desain dan katalog komponen
          </h2>
          <p className="text-sm text-ink-secondary">
            Lihat token warna, hasil kontras WCAG, skala tipografi, input formulir, tab, panel
            laci, dan status tabel dalam satu halaman referensi interaktif.
          </p>
        </div>
        <Link
          to="/design-system"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink no-underline transition-colors duration-150 hover:border-forest hover:bg-forest-tint"
        >
          Buka Sistem Desain
        </Link>
      </Card>
    </div>
  )
}
