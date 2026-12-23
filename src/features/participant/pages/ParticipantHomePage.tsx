import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardList, Compass, Plus } from 'lucide-react'
import { Badge, Button, Card, PageHeader, type BadgeShape, type BadgeTone } from '@/components/ui'
import { getPublicTreePins } from '@/features/plantings/api/publicTreePinsApi'

type ConnectionStatus = 'checking' | 'connected' | 'error'

const STATUS_BADGE_META: Record<
  ConnectionStatus,
  { label: string; tone: BadgeTone; shape: BadgeShape }
> = {
  checking: { label: 'Memeriksa...', tone: 'warning', shape: 'ring' },
  connected: { label: 'Terhubung', tone: 'forest', shape: 'solid' },
  error: { label: 'Gagal terhubung', tone: 'error', shape: 'dash' },
}

export function ParticipantHomePage() {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('checking')
  const [verifiedTreeCount, setVerifiedTreeCount] = useState<number | null>(null)
  const [connectionError, setConnectionError] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const checkConnection = useCallback(async (requestId: number) => {
    try {
      const pins = await getPublicTreePins()
      if (requestIdRef.current !== requestId) return

      setVerifiedTreeCount(pins.length)
      setConnectionError(null)
      setConnectionStatus('connected')
    } catch (error) {
      if (requestIdRef.current !== requestId) return

      setVerifiedTreeCount(null)
      setConnectionError(
        error instanceof Error
          ? error.message
          : 'Tidak dapat terhubung ke layanan data pohon saat ini.',
      )
      setConnectionStatus('error')
    }
  }, [])

  const handleRefresh = useCallback(() => {
    const requestId = ++requestIdRef.current
    setConnectionStatus('checking')
    setConnectionError(null)
    void checkConnection(requestId)
  }, [checkConnection])

  useEffect(() => {
    const requestId = ++requestIdRef.current
    void checkConnection(requestId)
    return () => {
      requestIdRef.current += 1
    }
  }, [checkConnection])

  const statusMeta = STATUS_BADGE_META[connectionStatus]

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        meta="Dokumentasi lapangan"
        title="Catat penanaman pohon"
        description="Catat jenis pohon, foto lapangan, dan koordinat GPS langsung dari lokasi penanaman tanpa login."
        actions={
          <Link
            to="/participant/new"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-forest bg-forest px-5 py-2.5 text-[0.9375rem] font-medium text-surface no-underline transition-colors duration-150 hover:bg-forest-hover active:bg-forest-active sm:w-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" strokeWidth={2} />
            <span>Catat Pohon Baru</span>
          </Link>
        }
      />

      <Card
        padding="sm"
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        aria-busy={connectionStatus === 'checking'}
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-ink">Status koneksi layanan</h2>
            <Badge tone={statusMeta.tone} shape={statusMeta.shape}>
              {statusMeta.label}
            </Badge>
          </div>
          {connectionStatus === 'checking' ? (
            <p role="status" aria-live="polite" className="text-sm leading-6 text-ink-secondary">
              Memeriksa koneksi langsung ke layanan peta publik Supabase...
            </p>
          ) : connectionStatus === 'connected' ? (
            <p role="status" aria-live="polite" className="text-sm leading-6 text-ink-secondary">
              Layanan data aktif. Saat ini terdapat{' '}
              <strong className="font-semibold text-ink tabular-nums">
                {verifiedTreeCount ?? 0}
              </strong>{' '}
              pohon terverifikasi pada peta publik.
            </p>
          ) : (
            <p role="alert" className="text-sm leading-6 text-status-error">
              {connectionError ?? 'Gagal memeriksa koneksi ke layanan data.'}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            variant="secondary"
            isLoading={connectionStatus === 'checking'}
            onClick={handleRefresh}
            className="w-full sm:w-auto"
          >
            {connectionStatus === 'checking' ? 'Memeriksa...' : 'Muat Ulang'}
          </Button>
          <Link
            to="/participant/map"
            className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink no-underline transition-colors duration-150 hover:border-forest hover:bg-forest-tint sm:w-auto"
          >
            <Compass className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            <span>Buka Peta Penanaman</span>
          </Link>
        </div>
      </Card>

      <section aria-labelledby="tracking-lookup-heading" className="space-y-3">
        <h2 id="tracking-lookup-heading" className="text-base font-semibold text-ink">
          Cek status dokumentasi
        </h2>

        <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="text-sm font-medium text-ink">
              Pencarian menggunakan Kode Pelacakan unik
            </p>
            <p className="max-w-xl text-sm leading-6 text-ink-secondary">
              Sistem tidak menyimpan daftar riwayat pribadi maupun pencarian berdasarkan NIM. Simpan
              Kode Pelacakan (<code className="font-mono text-xs text-ink">TT-XXXX-XXXX-XXXX</code>)
              setelah mengirim dokumentasi, lalu periksa statusnya melalui halaman Cek Kode
              Pelacakan.
            </p>
          </div>
          <Link
            to="/participant/records"
            className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink no-underline transition-colors duration-150 hover:border-forest hover:bg-forest-tint sm:w-auto"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
            <span>Cek Kode Pelacakan</span>
          </Link>
        </Card>
      </section>
    </div>
  )
}
