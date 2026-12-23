import { useState } from 'react'
import { Badge, Button, Card, PageHeader } from '@/components/ui'
import { env } from '@/config/env'
import {
  checkSupabaseConnection,
  type SupabaseConnectionResult,
} from '@/lib/supabaseConnection'

const ENV_TEMPLATE = [
  'VITE_SUPABASE_URL=',
  'VITE_SUPABASE_ANON_KEY=',
  'VITE_APP_NAME=Tree Tracker',
  'VITE_DEFAULT_MAP_LAT=0',
  'VITE_DEFAULT_MAP_LNG=0',
  'VITE_DEFAULT_MAP_ZOOM=5',
].join('\n')

const PLANNED_TABLES = [
  {
    name: 'public.trees',
    description: 'Tabel utama dokumentasi penanaman pohon (satu pohon = satu baris). Akses SELECT anonim ditutup.',
    columns: [
      'id (uuid, PK, dikelola server)',
      'tracking_code (text, UNIQUE, dikelola server)',
      'full_name (text, NOT NULL, PII)',
      'nim (text, NOT NULL, PII)',
      'study_program (text, NOT NULL, PII)',
      "species_common_name (text, CHECK IN ('Mahoni','Sengon','Nangka'))",
      'latitude, longitude, accuracy_meters (double precision, NOT NULL)',
      'gps_captured_at (timestamptz, NOT NULL)',
      'planted_at (date, NOT NULL)',
      'photo_storage_path (text, NOT NULL)',
      'notes (text, nullable)',
      'status (tree_status, dikelola server, default verified)',
      'reviewed_by (uuid, FK admin_profiles.id, nullable)',
      'reviewed_at (timestamptz, nullable)',
      'review_note (text, nullable)',
      'created_at, updated_at (timestamptz, dikelola server)',
    ],
  },
  {
    name: 'public.admin_profiles',
    description: 'Profil admin yang terhubung 1:1 dengan auth.users untuk akses panel admin.',
    columns: [
      'id (uuid, PK -> auth.users.id)',
      'display_name (text, NOT NULL)',
      'organization (text, nullable)',
      'created_at, updated_at (timestamptz)',
    ],
  },
] as const

const PLANNED_RPCS = [
  'submit_tree(...) -> { tracking_code, status, created_at }',
  'admin_set_tree_status(p_tree_id, p_status, p_review_note) -> audit perubahan status admin',
  'lookup_tree_by_tracking_code(p_code) -> ringkasan non-PII (tanpa review_note)',
  'get_public_tree_pins() -> titik peta non-PII berstatus verified',
] as const

type CopyStatus = 'idle' | 'copied' | 'failed'

export function AdminSystemPage() {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle')
  const [isChecking, setIsChecking] = useState(false)
  const [connectionResult, setConnectionResult] = useState<SupabaseConnectionResult | null>(null)

  const hasValidationErrors = env.validationErrors.length > 0
  const badgeTone = hasValidationErrors
    ? 'error'
    : env.isSupabaseConfigured
      ? 'forest'
      : 'warning'
  const badgeLabel = hasValidationErrors
    ? 'Konfigurasi tidak valid'
    : env.isSupabaseConfigured
      ? 'Terkonfigurasi'
      : 'Belum lengkap'

  async function handleCheckConnection() {
    setIsChecking(true)
    try {
      const result = await checkSupabaseConnection()
      setConnectionResult(result)
    } finally {
      setIsChecking(false)
    }
  }

  async function handleCopyTemplate() {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Sistem"
        title="Pengaturan Sistem"
        description="Status kesiapan environment Vite dan ringkasan struktur tabel Supabase."
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[0.9375rem] font-semibold text-ink">Variabel environment</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Hanya nilai publik yang boleh dimasukkan ke variabel{' '}
              <code className="font-mono text-xs text-ink">VITE_*</code>. Jangan pernah menyimpan{' '}
              <code className="font-mono text-xs text-ink">service_role</code> pada kode browser.
            </p>
          </div>
          <Badge tone={badgeTone} shape={env.isSupabaseConfigured ? 'solid' : 'ring'}>
            {badgeLabel}
          </Badge>
        </div>

        {env.missingKeys.length > 0 ? (
          <p className="text-sm text-ink-secondary">
            Variabel belum diisi:{' '}
            <span className="font-mono text-xs text-ink">{env.missingKeys.join(', ')}</span>
          </p>
        ) : null}

        {env.validationErrors.length > 0 ? (
          <ul
            role="alert"
            className="space-y-1 rounded-[var(--radius-control)] border border-status-error-border bg-status-error-bg p-3 text-sm text-status-error"
          >
            {env.validationErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        ) : null}

        <div className="overflow-x-auto rounded-[var(--radius-control)] border border-border bg-surface-muted/60 p-4">
          <pre className="font-mono text-xs leading-6 text-ink">{ENV_TEMPLATE}</pre>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => void handleCopyTemplate()}>
            {copyStatus === 'copied' ? 'Templat disalin' : 'Salin templat .env.example'}
          </Button>
          {copyStatus === 'copied' ? (
            <span role="status" aria-live="polite" className="text-sm text-forest">
              Tempel ke .env.local lalu mulai ulang server Vite setelah mengisi nilainya.
            </span>
          ) : null}
          {copyStatus === 'failed' ? (
            <span role="alert" className="text-sm text-status-error">
              Clipboard tidak tersedia. Salin langsung dari file .env.example.
            </span>
          ) : null}
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[0.9375rem] font-semibold text-ink">Pemeriksaan koneksi API Supabase</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Menjalankan pemeriksaan baca saja menggunakan client Supabase yang sudah ada. Tidak
              mengubah tabel, skema, data, maupun RLS, dan tidak menampilkan key atau URL.
            </p>
          </div>
          {connectionResult ? (
            <Badge
              tone={connectionResult.status === 'connected' ? 'forest' : 'error'}
              shape={connectionResult.status === 'connected' ? 'solid' : 'dash'}
            >
              {connectionResult.status === 'connected' ? 'Terhubung' : 'Gagal'}
            </Badge>
          ) : (
            <Badge tone="neutral">Belum diuji</Badge>
          )}
        </div>

        {connectionResult ? (
          <div
            role={connectionResult.status === 'failed' ? 'alert' : 'status'}
            aria-live="polite"
            className={
              connectionResult.status === 'failed'
                ? 'rounded-[var(--radius-control)] border border-status-error-border bg-status-error-bg p-3 text-sm text-status-error'
                : 'rounded-[var(--radius-control)] border border-forest/30 bg-forest-tint p-3 text-sm text-forest'
            }
          >
            <p>{connectionResult.message}</p>
            <p className="mt-1 font-mono text-xs text-ink-secondary">
              Waktu pemeriksaan: {connectionResult.checkedAt}
            </p>
          </div>
        ) : null}

        <div>
          <Button
            variant="secondary"
            isLoading={isChecking}
            onClick={() => void handleCheckConnection()}
          >
            {isChecking ? 'Memeriksa koneksi...' : 'Uji koneksi Supabase'}
          </Button>
        </div>
      </Card>

      <section aria-labelledby="schema-heading" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <h2 id="schema-heading" className="sr-only">
          Struktur tabel database
        </h2>
        {PLANNED_TABLES.map((table) => (
          <Card key={table.name} className="space-y-3">
            <div>
              <h3 className="font-mono text-sm font-semibold text-ink">{table.name}</h3>
              <p className="mt-1 text-sm text-ink-secondary">{table.description}</p>
            </div>
            <ul className="divide-y divide-border border-t border-border text-xs">
              {table.columns.map((column) => (
                <li key={column} className="py-2 font-mono text-ink-secondary">
                  {column}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </section>
      <Card className="space-y-3">
        <div>
          <h2 className="text-[0.9375rem] font-semibold text-ink">Kontrak RPC</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Daftar kontrak RPC pada <code className="font-mono text-xs text-ink">src/types/database.ts</code>{' '}
            agar halaman publik tidak membaca <code className="font-mono text-xs text-ink">public.trees</code> secara langsung.
          </p>
        </div>
        <ul className="divide-y divide-border border-t border-border text-xs">
          {PLANNED_RPCS.map((rpc) => (
            <li key={rpc} className="py-2 font-mono text-ink-secondary">
              {rpc}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
