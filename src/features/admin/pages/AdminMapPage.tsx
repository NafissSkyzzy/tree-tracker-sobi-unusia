import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { RefreshCw, X } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from '@/components/ui'
import { env } from '@/config/env'
import { VerifiedTreeMap } from '@/features/admin/components/VerifiedTreeMap'
import { ADMIN_LOAD_STATUS_META, TREE_STATUS_META } from '@/features/admin/constants/statusMeta'
import { useAdminQuery } from '@/features/admin/hooks/useAdminQuery'
import { TREE_SPECIES_OPTIONS } from '@/features/participant/constants/formOptions'
import { getPublicTreePins } from '@/features/plantings/api/publicTreePinsApi'
import { SPECIES_MARKER_COLORS } from '@/features/plantings/constants/mapStyles'
import { cn } from '@/lib/cn'
import type { PublicTreePin, TreeSpecies } from '@/types'
import { formatCoordinates, type CoordinateFormat } from '@/utils/coordinates'

type SpeciesFilter = 'all' | TreeSpecies

const INITIAL_PINS: PublicTreePin[] = []

export function AdminMapPage() {
  const { status, data: pins, errorMessage, refresh } = useAdminQuery(
    getPublicTreePins,
    INITIAL_PINS,
    'Gagal memuat data titik peta.',
  )

  const [format, setFormat] = useState<CoordinateFormat>('DD')
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>('all')
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null)
  const filterButtonRefs = useRef<Array<HTMLButtonElement | null>>([])

  const { lat, lng } = env.defaultMapCenter
  const hasConfiguredCenter = lat !== 0 || lng !== 0

  const speciesCounts = useMemo(() => {
    const counts: Record<TreeSpecies, number> = {
      Mahoni: 0,
      Sengon: 0,
      Nangka: 0,
    }
    for (const pin of pins) {
      counts[pin.speciesCommonName] += 1
    }
    return counts
  }, [pins])

  const filterItems = useMemo(
    () => [
      { value: 'all' as SpeciesFilter, label: 'Semua', count: pins.length, dotColor: null },
      ...TREE_SPECIES_OPTIONS.map((species) => ({
        value: species as SpeciesFilter,
        label: species,
        count: speciesCounts[species],
        dotColor: SPECIES_MARKER_COLORS[species].fill,
      })),
    ],
    [pins.length, speciesCounts],
  )

  const filteredPins = useMemo(() => {
    if (speciesFilter === 'all') return pins
    return pins.filter((pin) => pin.speciesCommonName === speciesFilter)
  }, [pins, speciesFilter])

  const selectedPin = useMemo(
    () => (selectedPinId ? filteredPins.find((pin) => pin.id === selectedPinId) ?? null : null),
    [filteredPins, selectedPinId],
  )

  const handleFilterChange = useCallback(
    (nextFilter: SpeciesFilter) => {
      setSpeciesFilter(nextFilter)
      setSelectedPinId((prev) => {
        if (!prev || nextFilter === 'all') return prev
        const stillVisible = pins.some(
          (pin) => pin.id === prev && pin.speciesCommonName === nextFilter,
        )
        return stillVisible ? prev : null
      })
    },
    [pins],
  )

  const handleFilterKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      if (filterItems.length === 0) return

      let nextIndex: number | null = null
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % filterItems.length
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + filterItems.length) % filterItems.length
      if (event.key === 'Home') nextIndex = 0
      if (event.key === 'End') nextIndex = filterItems.length - 1

      if (nextIndex === null) return
      const nextItem = filterItems[nextIndex]
      if (!nextItem) return

      event.preventDefault()
      handleFilterChange(nextItem.value)
      filterButtonRefs.current[nextIndex]?.focus()
    },
    [filterItems, handleFilterChange],
  )

  const handleSelectPin = useCallback((pinId: string) => {
    setSelectedPinId(pinId)
  }, [])

  const syncBadge = ADMIN_LOAD_STATUS_META[status]
  const verifiedMeta = TREE_STATUS_META.verified

  return (
    <div className="space-y-5">
      <PageHeader
        title="Peta Penanaman"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {status !== 'synced' ? (
              <Badge tone={syncBadge.tone} shape={syncBadge.shape}>
                {syncBadge.label}
              </Badge>
            ) : null}
            <Button
              variant="secondary"
              onClick={() => setFormat((prev) => (prev === 'DD' ? 'DMS' : 'DD'))}
            >
              <span>Format:</span>
              <span className="font-mono text-xs">{format}</span>
            </Button>
            <Button
              variant="secondary"
              isLoading={status === 'loading'}
              onClick={refresh}
            >
              <RefreshCw
                className={`h-4 w-4 ${status === 'loading' ? 'animate-spin' : ''}`}
                aria-hidden="true"
                strokeWidth={1.75}
              />
              <span>{status === 'loading' ? 'Memuat...' : 'Muat Ulang'}</span>
            </Button>
          </div>
        }
      />

      <div
        role="tablist"
        aria-label="Filter jenis pohon"
        className="flex flex-wrap items-center gap-2"
      >
        {filterItems.map((item, index) => {
          const isSelected = speciesFilter === item.value
          return (
            <button
              key={item.value}
              ref={(el) => {
                filterButtonRefs.current[index] = el
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => handleFilterChange(item.value)}
              onKeyDown={(event) => handleFilterKeyDown(event, index)}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 py-2 text-sm transition-colors duration-150',
                isSelected
                  ? 'border-forest bg-lime-tint font-bold text-forest'
                  : 'border-border bg-surface font-semibold text-ink-secondary hover:border-border-strong hover:bg-surface-muted hover:text-ink',
              )}
            >
              {item.dotColor ? (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white ring-1 ring-border-strong/50"
                  style={{ backgroundColor: item.dotColor }}
                />
              ) : null}
              <span>{item.label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 font-mono text-[0.6875rem] tabular-nums',
                  isSelected
                    ? 'bg-forest text-surface'
                    : 'bg-surface-muted text-ink-muted',
                )}
              >
                {status === 'synced' ? item.count : '-'}
              </span>
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <Card padding="none" className="min-w-0 overflow-hidden">
          {hasConfiguredCenter ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/70 px-4 py-2 text-xs">
              <span className="font-mono text-ink-secondary">
                Titik tengah: {formatCoordinates(lat, lng, format)}
              </span>
            </div>
          ) : null}

          {status === 'loading' ? (
            <div className="flex h-[60dvh] min-h-[380px] max-h-[680px] items-center justify-center bg-surface-muted/40 p-6">
              <LoadingState
                label="Memuat titik pohon..."
                className="w-full border-0 bg-transparent"
              />
            </div>
          ) : status === 'error' ? (
            <div className="flex h-[60dvh] min-h-[380px] max-h-[680px] items-center justify-center bg-surface-muted/40 p-6">
              <ErrorState
                title="Gagal memuat peta"
                message={errorMessage ?? 'Terjadi gangguan saat memuat data peta.'}
                action={
                  <Button variant="secondary" onClick={refresh}>
                    Coba lagi
                  </Button>
                }
                className="w-full max-w-md"
              />
            </div>
          ) : filteredPins.length === 0 ? (
            <div className="flex h-[60dvh] min-h-[380px] max-h-[680px] items-center justify-center bg-surface-muted/40 p-6">
              <EmptyState
                title={
                  pins.length === 0
                    ? 'Belum ada pohon terverifikasi'
                    : `Belum ada pohon ${speciesFilter}`
                }
                description={
                  pins.length === 0
                    ? 'Titik akan tampil setelah ada dokumentasi berstatus Terverifikasi.'
                    : `Tidak ada titik terverifikasi untuk jenis "${speciesFilter}".`
                }
                action={
                  pins.length > 0 && speciesFilter !== 'all' ? (
                    <Button variant="secondary" onClick={() => handleFilterChange('all')}>
                      Tampilkan semua
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={refresh}>
                      Muat Ulang
                    </Button>
                  )
                }
                className="w-full max-w-md border-0 bg-transparent"
              />
            </div>
          ) : (
            <div className="[&>div]:h-[60dvh] [&>div]:min-h-[380px] [&>div]:max-h-[680px]">
              <VerifiedTreeMap
                pins={filteredPins}
                selectedPinId={selectedPin?.id ?? null}
                onSelectPin={handleSelectPin}
                format={format}
                defaultCenter={env.defaultMapCenter}
                defaultZoom={env.defaultMapZoom}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              {TREE_SPECIES_OPTIONS.map((species) => (
                <span
                  key={species}
                  className="inline-flex items-center gap-1.5 font-semibold text-ink-secondary"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white ring-1 ring-border-strong"
                    style={{ backgroundColor: SPECIES_MARKER_COLORS[species].fill }}
                  />
                  {species}
                </span>
              ))}
            </div>
            <span className="font-medium text-ink-muted">Hanya pohon terverifikasi</span>
          </div>
        </Card>

        <aside aria-label="Detail penanda dan daftar titik" className="flex min-w-0 flex-col gap-5">
          <Card padding="sm" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
              <h2 className="text-sm font-semibold text-ink">Detail Penanda</h2>
              {selectedPin ? (
                <Button
                  variant="ghost"
                  iconOnly
                  aria-label="Tutup detail penanda"
                  onClick={() => setSelectedPinId(null)}
                  className="min-h-[44px] min-w-[44px]"
                >
                  <X className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
                </Button>
              ) : null}
            </div>

            {selectedPin ? (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-base font-semibold text-ink">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-white ring-1 ring-border-strong/50"
                      style={{
                        backgroundColor: SPECIES_MARKER_COLORS[selectedPin.speciesCommonName].fill,
                      }}
                    />
                    {selectedPin.speciesCommonName}
                  </span>
                  <Badge tone={verifiedMeta.tone} shape={verifiedMeta.shape}>
                    {verifiedMeta.label}
                  </Badge>
                </div>

                <dl className="space-y-2.5 text-sm">
                  <div>
                    <dt className="text-xs font-semibold text-ink-muted">Tanggal Tanam</dt>
                    <dd className="mt-0.5 tabular-nums text-ink">{selectedPin.plantedAt}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-ink-muted">Koordinat</dt>
                    <dd className="mt-0.5 break-words font-mono text-xs text-ink">
                      {formatCoordinates(
                        selectedPin.coordinates.latitude,
                        selectedPin.coordinates.longitude,
                        format,
                      )}
                    </dd>
                  </div>
                  {Number.isFinite(selectedPin.coordinates.accuracyMeters) ? (
                    <div>
                      <dt className="text-xs font-semibold text-ink-muted">Akurasi GPS</dt>
                      <dd className="mt-0.5 font-mono text-xs text-ink">
                        +/- {selectedPin.coordinates.accuracyMeters} m
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <p className="border-t border-border pt-2.5 text-[0.6875rem] text-ink-muted">
                  Data pribadi peserta tidak ditampilkan di peta.
                </p>
              </div>
            ) : (
              <p className="text-sm leading-6 text-ink-secondary">
                Pilih penanda pada peta atau daftar titik untuk melihat detail.
              </p>
            )}
          </Card>

          <Card padding="none" className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/70 px-4 py-2.5">
              <h2 className="text-xs font-semibold text-ink">Daftar Titik</h2>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {status === 'synced' ? filteredPins.length : '-'}
              </span>
            </div>

            {status !== 'synced' || filteredPins.length === 0 ? (
              <p className="px-4 py-5 text-xs text-ink-muted">
                {status === 'loading'
                  ? 'Memuat daftar titik...'
                  : status === 'error'
                    ? 'Daftar tidak tersedia.'
                    : 'Belum ada titik pada filter ini.'}
              </p>
            ) : (
              <ul
                aria-label="Daftar titik pohon terverifikasi"
                className="max-h-80 divide-y divide-border overflow-y-auto"
              >
                {filteredPins.map((pin) => {
                  const isSelected = pin.id === selectedPin?.id
                  const palette = SPECIES_MARKER_COLORS[pin.speciesCommonName]
                  return (
                    <li key={pin.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectPin(pin.id)}
                        className={cn(
                          'flex min-h-[48px] w-full flex-col gap-0.5 border-l-[3px] px-3.5 py-2.5 text-left transition-colors duration-150',
                          isSelected
                            ? 'border-l-forest bg-lime-tint text-ink'
                            : 'border-l-transparent bg-surface text-ink hover:bg-surface-muted/70',
                        )}
                      >
                        <span className="flex w-full items-center justify-between gap-2 text-sm">
                          <span className="flex min-w-0 items-center gap-2 font-semibold">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white ring-1 ring-border-strong/50"
                              style={{ backgroundColor: palette.fill }}
                            />
                            <span className="truncate">{pin.speciesCommonName}</span>
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                            {pin.plantedAt}
                          </span>
                        </span>
                        <span className="break-words pl-[18px] font-mono text-[0.6875rem] text-ink-muted">
                          {formatCoordinates(
                            pin.coordinates.latitude,
                            pin.coordinates.longitude,
                            format,
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  )
}
