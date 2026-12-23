import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/ui'

export function NotFoundPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        meta="404"
        title="Halaman tidak ditemukan"
        description="Alamat halaman ini tidak tersedia di aplikasi Tree Tracker."
      />
      <div className="flex flex-wrap gap-3">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border border-forest bg-forest px-4 py-2 text-sm font-medium text-surface no-underline hover:bg-forest-hover"
        >
          Kembali ke beranda
        </Link>
        <Link
          to="/participant"
          className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink no-underline hover:bg-forest-tint"
        >
          Buka halaman peserta
        </Link>
      </div>
    </div>
  )
}
