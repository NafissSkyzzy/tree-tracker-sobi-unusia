import { useState } from 'react'
import {
  Badge,
  BrandMark,
  Button,
  Card,
  DataTable,
  Drawer,
  FormField,
  Input,
  PageHeader,
  Select,
  Tabs,
  Textarea,
  type TableColumn,
} from '@/components/ui'
import { formatCoordinates } from '@/utils/coordinates'

const SWATCHES = [
  { name: 'Kanvas', token: '--color-canvas', hex: '#F5F6F3', inkOn: 'text-ink', contrast: '16.28:1 dengan ink' },
  { name: 'Permukaan', token: '--color-surface', hex: '#FFFFFF', inkOn: 'text-ink', contrast: '17.66:1 dengan ink' },
  { name: 'Permukaan redup', token: '--color-surface-muted', hex: '#ECEEE9', inkOn: 'text-ink', contrast: '15.11:1 dengan ink' },
  { name: 'Hijau hutan (utama)', token: '--color-forest', hex: '#174E35', inkOn: 'text-surface', contrast: '9.64:1 dengan putih' },
  { name: 'Hijau hutan hover', token: '--color-forest-hover', hex: '#103B27', inkOn: 'text-surface', contrast: '12.52:1 dengan putih' },
  { name: 'Hijau hutan lembut', token: '--color-forest-tint', hex: '#E6EFEA', inkOn: 'text-forest', contrast: '8.22:1 dengan forest' },
  { name: 'Tinta utama', token: '--color-ink', hex: '#141A16', inkOn: 'text-surface', contrast: '17.66:1 di putih' },
  { name: 'Tinta redup', token: '--color-ink-muted', hex: '#536057', inkOn: 'text-surface', contrast: '6.61:1 di putih' },
  { name: 'Teks peringatan', token: '--color-status-warning', hex: '#7A4F01', inkOn: 'text-surface', contrast: '6.45:1 di #FBF3E1' },
  { name: 'Teks galat', token: '--color-status-error', hex: '#8C2D19', inkOn: 'text-surface', contrast: '7.29:1 di #FBECE8' },
] as const

const TABLE_STATE_TABS = [
  { value: 'empty', label: 'Kosong' },
  { value: 'loading', label: 'Memuat' },
  { value: 'error', label: 'Gagal' },
] as const

type DemoTableState = (typeof TABLE_STATE_TABS)[number]['value']

const DEMO_COLUMNS: readonly TableColumn<{ id: string }>[] = [
  { key: 'id', header: 'Kode Pelacakan', cell: (row) => row.id },
  { key: 'species', header: 'Jenis Pohon', cell: () => '' },
  { key: 'coords', header: 'Koordinat', cell: () => '' },
  { key: 'status', header: 'Status', cell: () => '' },
]

export function DesignSystemPage() {
  const [tableState, setTableState] = useState<DemoTableState>('empty')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [coordFormat, setCoordFormat] = useState<'DD' | 'DMS'>('DD')
  const [sampleNote, setSampleNote] = useState('')

  return (
    <div className="space-y-10">
      <PageHeader
        meta="Spesifikasi DESIGN.md"
        title="Sistem Desain Tree Tracker"
        description="Bahasa visual teknologi lingkungan dengan permukaan off-white mineral, abu-abu netral, hijau hutan tua, serta tipografi Schibsted Grotesk dan IBM Plex Mono untuk data geospasial."
        actions={
          <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
            Uji panel laci
          </Button>
        }
      />

      <section aria-labelledby="ds-identity" className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card className="space-y-4">
          <h2 id="ds-identity" className="text-base font-semibold text-ink">
            Logo dan motif visual
          </h2>
          <div className="flex flex-wrap items-center gap-6 border-y border-border py-5">
            <BrandMark />
            <BrandMark showWordmark={false} />
          </div>
          <p className="text-sm leading-6 text-ink-secondary">
            Tanda garis tunggal menyerupai retikel survei GPS dipadukan dengan wordmark huruf
            kapital. Garis pembatas tipis dan aksen hijau hutan 3px pada navigasi aktif membangun
            hierarki tanpa gradien maupun bayangan berlebih.
          </p>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-ink">Pasangan tipografi</h2>
          <div className="space-y-3 border-y border-border py-4">
            <p className="text-2xl font-semibold tracking-[-0.02em] text-ink">
              Schibsted Grotesk Variable
            </p>
            <p className="text-sm text-ink-secondary">
              Digunakan untuk judul, navigasi, label formulir, dan teks tabel dengan angka tabular
              agar kolom selalu sejajar.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <span className="font-mono text-sm text-ink">
                {formatCoordinates(-6.2088, 106.8456, coordFormat)}
              </span>
              <Button
                variant="ghost"
                onClick={() => setCoordFormat((prev) => (prev === 'DD' ? 'DMS' : 'DD'))}
              >
                Format: {coordFormat}
              </Button>
            </div>
            <p className="text-xs text-ink-muted">
              IBM Plex Mono dikhususkan untuk koordinat GPS, angka akurasi, kode pelacakan, dan
              nama variabel environment.
            </p>
          </div>
        </Card>
      </section>

      <section aria-labelledby="ds-colors" className="space-y-4">
        <div className="space-y-1">
          <h2 id="ds-colors" className="text-base font-semibold text-ink">
            Token warna dan kontras terverifikasi
          </h2>
          <p className="text-sm text-ink-secondary">
            Seluruh pasangan warna teks dan latar sudah diperiksa terhadap standar WCAG AA memakai
            contrast-check.py.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {SWATCHES.map((swatch) => (
            <div
              key={swatch.token}
              className="overflow-hidden rounded-[var(--radius-surface)] border border-border bg-surface"
            >
              <div
                className={`flex h-16 items-end p-2.5 text-xs font-mono ${swatch.inkOn}`}
                style={{ backgroundColor: swatch.hex }}
              >
                {swatch.hex}
              </div>
              <div className="space-y-0.5 p-3">
                <p className="text-xs font-semibold text-ink">{swatch.name}</p>
                <p className="font-mono text-[0.6875rem] text-ink-muted">{swatch.token}</p>
                <p className="text-[0.6875rem] text-ink-secondary">{swatch.contrast}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="ds-controls" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-5">
          <h2 id="ds-controls" className="text-base font-semibold text-ink">
            Tombol dan lencana status
          </h2>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary">Aksi utama</Button>
            <Button variant="secondary">Sekunder</Button>
            <Button variant="ghost">Halus</Button>
            <Button variant="danger">Tolak</Button>
            <Button variant="primary" disabled>
              Nonaktif
            </Button>
          </div>
          <div className="flex flex-wrap gap-2.5 border-t border-border pt-4">
            <Badge tone="forest" shape="solid">
              Terverifikasi
            </Badge>
            <Badge tone="warning" shape="ring">
              Menunggu Pemeriksaan
            </Badge>
            <Badge tone="error" shape="dash">
              Ditolak
            </Badge>
            <Badge tone="neutral">Publik</Badge>
          </div>
          <p className="text-xs leading-5 text-ink-muted">
            Setiap lencana status memadukan warna, teks, dan bentuk penanda (titik penuh, cincin,
            atau garis) tanpa efek berkedip.
          </p>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-ink">Komponen formulir</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="ds-input" label="Nama pohon" hint="Contoh label dengan petunjuk singkat">
              <Input id="ds-input" placeholder="Masukkan jenis pohon" aria-describedby="ds-input-hint" />
            </FormField>
            <FormField id="ds-select" label="Status pemeriksaan">
              <Select id="ds-select" defaultValue="pending">
                <option value="pending">Menunggu Pemeriksaan</option>
                <option value="verified">Terverifikasi</option>
                <option value="rejected">Ditolak</option>
              </Select>
            </FormField>
          </div>
          <FormField
            id="ds-error"
            label="Contoh galat latitude"
            error="Masukkan derajat desimal antara -90 dan 90."
          >
            <Input
              id="ds-error"
              hasError
              defaultValue="142.5"
              aria-describedby="ds-error-error"
            />
          </FormField>
          <FormField id="ds-note" label="Catatan lapangan" optional>
            <Textarea
              id="ds-note"
              rows={2}
              value={sampleNote}
              onChange={(event) => setSampleNote(event.target.value)}
              placeholder="Kondisi tanah, kelembapan, atau lokasi penanaman..."
            />
          </FormField>
        </Card>
      </section>

      <section aria-labelledby="ds-states" className="space-y-4">
        <div className="space-y-1">
          <h2 id="ds-states" className="text-base font-semibold text-ink">
            Status tabel data
          </h2>
          <p className="text-sm text-ink-secondary">
            Pindah tab memakai klik atau tombol panah Kiri/Kanan untuk melihat kondisi kosong,
            memuat, dan gagal tanpa data tiruan.
          </p>
        </div>

        <Tabs
          ariaLabel="Pratinjau status tabel"
          items={TABLE_STATE_TABS}
          value={tableState}
          onChange={setTableState}
        />

        <DataTable
          caption="Tabel contoh status sistem desain"
          columns={DEMO_COLUMNS}
          rows={[]}
          getRowKey={(row) => row.id}
          isLoading={tableState === 'loading'}
          loadingLabel="Memuat data dari public.trees..."
          errorMessage={
            tableState === 'error'
              ? 'Tidak dapat mengambil data dari public.trees. Periksa VITE_SUPABASE_URL dan koneksi jaringan, lalu coba lagi.'
              : null
          }
          errorAction={
            <Button variant="secondary" onClick={() => setTableState('empty')}>
              Kembali ke status kosong
            </Button>
          }
          emptyTitle="Belum ada data"
          emptyDescription="Data penanaman dari tabel public.trees akan tampil di sini setelah pengiriman peserta tercatat."
        />
      </section>

      <Drawer open={drawerOpen} title="Pemeriksaan panel laci" onClose={() => setDrawerOpen(false)} side="right">
        <div className="space-y-4 p-5">
          <p className="text-sm leading-6 text-ink-secondary">
            Panel ini mengunci fokus keyboard saat terbuka, menutup dengan tombol Escape atau klik
            di luar panel, lalu mengembalikan fokus ke tombol pemicu.
          </p>
          <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
            Tutup panel
          </Button>
        </div>
      </Drawer>
    </div>
  )
}
