import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, CheckCircle2, Compass, Loader2, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { env } from '@/config/env'
import { MapCanopyHero } from '@/features/participant/components/MapCanopyHero'
import { TREE_SPECIES_OPTIONS } from '@/features/participant/constants/formOptions'
import { getPublicTreePins } from '@/features/plantings/api/publicTreePinsApi'
import { VerifiedTreeMap } from '@/features/plantings/components/VerifiedTreeMap'
import { SPECIES_MARKER_COLORS } from '@/features/plantings/constants/mapStyles'
import type { PublicTreePin, TreeSpecies } from '@/types'
import { formatCoordinates, type CoordinateFormat } from '@/utils/coordinates'
import '../styles/canopyField.css'
import '../styles/mapCanopy.css'

type SpeciesFilter = 'all' | TreeSpecies
type LoadStatus = 'loading' | 'synced' | 'error'

const SYNC_BADGE_META: Record<LoadStatus, { label: string; className: string }> = {
  loading: { label: 'Memuat...', className: 'kv-badge-warning' },
  synced: { label: 'Tersinkronisasi', className: 'kv-badge-forest' },
  error: { label: 'Gagal memuat', className: 'kv-badge-error' },
}

export function ParticipantMapPage() {
  const [loadStatus, setLoadStatus] = useState<LoadStatus>('loading')
  const [pins, setPins] = useState<PublicTreePin[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [format, setFormat] = useState<CoordinateFormat>('DD')
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>('all')
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null)

  const requestIdRef = useRef(0)
  const filterButtonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const { lat, lng } = env.defaultMapCenter
  const hasConfiguredCenter = lat !== 0 || lng !== 0

  const applyPinsResult = useCallback(async (requestId: number) => {
    try {
      const records = await getPublicTreePins()
      if (requestIdRef.current !== requestId) return

      setPins(records)
      setSelectedPinId((prev) => (prev && records.some((item) => item.id === prev) ? prev : null))
      setErrorMessage(null)
      setLoadStatus('synced')
    } catch (error) {
      if (requestIdRef.current !== requestId) return

      setPins([])
      setSelectedPinId(null)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Gagal memuat sebaran pohon terverifikasi.',
      )
      setLoadStatus('error')
    }
  }, [])

  const loadPins = useCallback(() => {
    const requestId = ++requestIdRef.current
    setLoadStatus('loading')
    setErrorMessage(null)
    void applyPinsResult(requestId)
  }, [applyPinsResult])

  useEffect(() => {
    const requestId = ++requestIdRef.current
    void applyPinsResult(requestId)
    return () => {
      requestIdRef.current += 1
    }
  }, [applyPinsResult])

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

  const syncBadge = SYNC_BADGE_META[loadStatus]

  const statValue = (value: number) =>
    loadStatus === 'loading' ? '...' : loadStatus === 'error' ? '-' : value

  return (
    <div className="kv-field space-y-5">
      <div className="flex justify-start">
        <Link
          to="/"
          aria-label="Kembali ke beranda"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#D5E7C8] bg-[#FFFDEB] px-4 py-2 text-xs font-bold text-[#123D1B] shadow-[0_2px_0_#B8D5A5] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_0_#B8D5A5] active:translate-y-0 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#164F20]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-4 w-4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
          <span>Beranda</span>
        </Link>
      </div>

      <MapCanopyHero />

      <section aria-label="Ringkasan jumlah pohon di peta" aria-busy={loadStatus === 'loading'}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="kv-map-stat-primary px-4 py-3.5">
            <dt className="flex items-center justify-between gap-2 text-xs font-extrabold text-[var(--kv-ink-secondary)]">
              <span>Tampil di Peta</span>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-[var(--kv-forest)] bg-[var(--kv-lime-bright)]" aria-hidden="true" />
            </dt>
            <dd className="kv-display mt-1 text-2xl font-bold tracking-tight text-[var(--kv-forest)] tabular-nums">
              {statValue(filteredPins.length)}
            </dd>
          </div>

          {TREE_SPECIES_OPTIONS.map((species) => (
            <div key={species} className="kv-map-stat-card px-4 py-3.5">
              <dt className="flex items-center gap-2 text-xs font-extrabold text-[var(--kv-ink-muted)]">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white ring-1 ring-[var(--kv-border-strong)]"
                  style={{ backgroundColor: SPECIES_MARKER_COLORS[species].fill }}
                />
                <span>{species}</span>
              </dt>
              <dd className="kv-display mt-1 text-2xl font-bold tracking-tight text-[var(--kv-ink)] tabular-nums">
                {statValue(speciesCounts[species])}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                className={isSelected ? 'kv-map-filter-chip-active' : 'kv-map-filter-chip'}
              >
                {item.dotColor ? (
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white ring-1 ring-[var(--kv-forest)]/40"
                    style={{ backgroundColor: item.dotColor }}
                  />
                ) : null}
                <span>{item.label}</span>
                <span
                  className={`kv-mono rounded-full px-1.5 py-0.5 text-[0.6875rem] font-medium tabular-nums ${
                    isSelected
                      ? 'bg-[var(--kv-forest)] text-[var(--kv-cream)]'
                      : 'bg-[var(--kv-forest-tint)] text-[var(--kv-forest)]'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            )
          })}
          {speciesFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => handleFilterChange('all')}
              className="kv-btn-ghost kv-map-ghost-sm underline underline-offset-4"
            >
              Tampilkan semua
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`kv-badge ${syncBadge.className}`}>
            {syncBadge.label}
          </span>
          <button
            type="button"
            onClick={() => setFormat((prev) => (prev === 'DD' ? 'DMS' : 'DD'))}
            className="kv-btn-secondary kv-map-action-btn"
          >
            Format: <span className="kv-mono">{format}</span>
          </button>
          <button
            type="button"
            disabled={loadStatus === 'loading'}
            onClick={loadPins}
            className="kv-btn-secondary kv-map-action-btn"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadStatus === 'loading' ? 'animate-spin' : ''}`}
              aria-hidden="true"
              strokeWidth={2.5}
            />
            <span>{loadStatus === 'loading' ? 'Memuat...' : 'Muat Ulang'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Peta interaktif pohon terverifikasi" className="kv-map-frame min-w-0">
          <div
            className={`flex flex-wrap items-center gap-2 border-b border-[var(--kv-border)] bg-[var(--kv-lime-tint)] px-4 py-2.5 text-xs ${
              hasConfiguredCenter ? 'justify-between' : 'justify-end'
            }`}
          >
            {hasConfiguredCenter ? (
              <span className="kv-mono font-medium text-[var(--kv-ink)]">
                Titik awal: {formatCoordinates(lat, lng, format)}
              </span>
            ) : null}
            <span className="font-extrabold text-[var(--kv-forest)]">
              Hanya Terverifikasi (non-PII)
            </span>
          </div>

          {loadStatus === 'loading' ? (
            <div
              role="status"
              aria-live="polite"
              className="flex h-[54dvh] min-h-[340px] max-h-[600px] flex-col items-center justify-center gap-3 bg-[var(--kv-canvas)] px-6 text-center"
            >
              <Loader2
                className="h-8 w-8 animate-spin text-[var(--kv-forest)]"
                aria-hidden="true"
                strokeWidth={2.5}
              />
              <p className="kv-display text-base font-semibold text-[var(--kv-ink)]">
                Memuat titik pohon terverifikasi...
              </p>
            </div>
          ) : loadStatus === 'error' ? (
            <div className="flex h-[54dvh] min-h-[340px] max-h-[600px] items-center justify-center bg-[var(--kv-canvas)] p-6">
              <div
                role="alert"
                className="kv-map-error-box flex w-full max-w-md flex-col items-center px-5 py-6 text-center"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--kv-error)] bg-white text-[var(--kv-error)]"
                >
                  <AlertTriangle className="h-5 w-5" strokeWidth={2.25} />
                </span>
                <h2 className="kv-display mt-3 text-base font-semibold text-[var(--kv-error)]">
                  Gagal memuat peta
                </h2>
                <p className="mt-1.5 text-sm font-semibold leading-6 text-[var(--kv-error)]">
                  {errorMessage ?? 'Terjadi gangguan saat memuat titik peta.'}
                </p>
                <button
                  type="button"
                  onClick={loadPins}
                  className="kv-btn-secondary mt-4"
                >
                  Coba lagi
                </button>
              </div>
            </div>
          ) : filteredPins.length === 0 ? (
            <div className="flex h-[54dvh] min-h-[340px] max-h-[600px] flex-col items-center justify-center bg-[var(--kv-canvas)] px-6 text-center">
              <span
                aria-hidden="true"
                className="inline-flex h-12 w-12 items-center justify-center rounded-full border-2 border-[var(--kv-botanical-stroke)] bg-[var(--kv-lime-tint)] text-[var(--kv-forest)]"
              >
                <Compass className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <h2 className="kv-display mt-3 text-base font-semibold text-[var(--kv-ink)]">
                {pins.length === 0
                  ? 'Belum ada pohon terverifikasi'
                  : `Belum ada pohon ${speciesFilter}`}
              </h2>
              <p className="mt-1.5 max-w-md text-sm font-semibold leading-6 text-[var(--kv-ink-secondary)]">
                {pins.length === 0
                  ? 'Titik koordinat akan tampil di sini setelah ada dokumentasi berstatus Terverifikasi.'
                  : `Tidak ada titik pohon terverifikasi untuk jenis "${speciesFilter}".`}
              </p>
              <div className="mt-4">
                {pins.length > 0 && speciesFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => handleFilterChange('all')}
                    className="kv-btn-secondary"
                  >
                    Tampilkan semua
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={loadPins}
                    className="kv-btn-secondary"
                  >
                    Muat Ulang
                  </button>
                )}
              </div>
            </div>
          ) : (
            <VerifiedTreeMap
              pins={filteredPins}
              selectedPinId={selectedPin?.id ?? null}
              onSelectPin={handleSelectPin}
              format={format}
              defaultCenter={env.defaultMapCenter}
              defaultZoom={env.defaultMapZoom}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--kv-border)] bg-[var(--kv-cream)] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-extrabold text-[var(--kv-ink-muted)]">Legenda jenis pohon:</span>
              {TREE_SPECIES_OPTIONS.map((species) => (
                <span
                  key={species}
                  className="inline-flex items-center gap-1.5 font-bold text-[var(--kv-ink-secondary)]"
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full border border-white ring-1 ring-[var(--kv-border-strong)]"
                    style={{ backgroundColor: SPECIES_MARKER_COLORS[species].fill }}
                  />
                  {species}
                </span>
              ))}
            </div>
            <span className="kv-badge kv-badge-forest">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2.5} />
              <span>Hanya Terverifikasi</span>
            </span>
          </div>
        </section>

        <aside aria-label="Detail titik dan daftar pohon" className="flex min-w-0 flex-col gap-5">
          <section className="kv-leaf-tile space-y-4 p-5">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--kv-border)] pb-3">
              <div className="space-y-1">
                <span className="kv-sticker-tab inline-flex px-2.5 py-0.5 text-[0.6875rem] font-black uppercase">
                  Detail Titik
                </span>
                <p className="text-xs font-semibold text-[var(--kv-ink-muted)]">
                  Informasi publik non-PII
                </p>
              </div>
              {selectedPin ? (
                <button
                  type="button"
                  onClick={() => setSelectedPinId(null)}
                  className="kv-btn-ghost kv-map-ghost-sm"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2.5} />
                  <span>Tutup</span>
                </button>
              ) : null}
            </div>

            {selectedPin ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 rounded-full border border-white ring-1 ring-[var(--kv-forest)]/50"
                      style={{
                        backgroundColor: SPECIES_MARKER_COLORS[selectedPin.speciesCommonName].fill,
                      }}
                    />
                    <h2 className="kv-display text-lg font-bold text-[var(--kv-ink)]">
                      {selectedPin.speciesCommonName}
                    </h2>
                  </div>
                  <span className="kv-badge kv-badge-forest">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2.5} />
                    <span>Terverifikasi</span>
                  </span>
                </div>

                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                      Tanggal tanam
                    </dt>
                    <dd className="mt-0.5 font-bold tabular-nums text-[var(--kv-ink)]">
                      {selectedPin.plantedAt}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                      Koordinat GPS
                    </dt>
                    <dd className="kv-mono mt-0.5 break-words text-xs font-medium text-[var(--kv-ink)]">
                      {formatCoordinates(
                        selectedPin.coordinates.latitude,
                        selectedPin.coordinates.longitude,
                        format,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-extrabold text-[var(--kv-ink-muted)]">
                      Akurasi GPS
                    </dt>
                    <dd className="kv-mono mt-0.5 text-xs font-medium text-[var(--kv-ink)]">
                      +/- {selectedPin.coordinates.accuracyMeters} m
                    </dd>
                  </div>
                </dl>

                <p className="border-t border-[var(--kv-border)] pt-3 text-xs font-semibold leading-5 text-[var(--kv-ink-muted)]">
                  Demi privasi, nama peserta, NIM, program studi, catatan, foto, dan kode
                  pelacakan tidak ditampilkan pada peta publik.
                </p>
              </div>
            ) : (
              <p className="text-sm font-semibold leading-6 text-[var(--kv-ink-secondary)]">
                Pilih penanda pada peta atau daftar titik di bawah untuk melihat detail non-PII
                pohon terverifikasi.
              </p>
            )}
          </section>

          <section className="kv-form-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--kv-border)] bg-[var(--kv-lime-tint)] px-4 py-2.5">
              <h2 className="kv-display text-sm font-semibold text-[var(--kv-ink)]">
                Daftar titik di peta
              </h2>
              <span className="kv-mono rounded-full border border-[var(--kv-forest)]/30 bg-[var(--kv-cream)] px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--kv-forest)] tabular-nums">
                {filteredPins.length} titik
              </span>
            </div>

            {loadStatus !== 'synced' || filteredPins.length === 0 ? (
              <p className="px-4 py-5 text-xs font-semibold leading-5 text-[var(--kv-ink-muted)]">
                {loadStatus === 'loading'
                  ? 'Memuat daftar titik...'
                  : loadStatus === 'error'
                    ? 'Daftar titik tidak tersedia karena gagal memuat data.'
                    : 'Belum ada titik yang sesuai dengan filter.'}
              </p>
            ) : (
              <ul
                aria-label="Daftar titik pohon terverifikasi"
                className="max-h-80 divide-y divide-[var(--kv-border)] overflow-y-auto"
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
                        className={`kv-map-point-btn ${isSelected ? 'kv-map-point-btn-active' : ''}`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <span className="flex items-center gap-2 text-sm font-extrabold">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white ring-1 ring-[var(--kv-forest)]/40"
                              style={{ backgroundColor: palette.fill }}
                            />
                            {pin.speciesCommonName}
                          </span>
                          <span className="kv-mono block break-words text-[0.6875rem] font-medium text-[var(--kv-ink-muted)]">
                            {formatCoordinates(
                              pin.coordinates.latitude,
                              pin.coordinates.longitude,
                              format,
                            )}
                          </span>
                        </div>
                        <span className="shrink-0 text-xs font-bold tabular-nums text-[var(--kv-ink-secondary)]">
                          {pin.plantedAt}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
