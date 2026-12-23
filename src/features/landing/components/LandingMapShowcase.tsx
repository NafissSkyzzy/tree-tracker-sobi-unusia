import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Loader2,
  MapPin,
  Maximize2,
  RefreshCw,
  X,
} from 'lucide-react'
import { env } from '@/config/env'
import { TREE_SPECIES_OPTIONS } from '@/features/participant/constants/formOptions'
import { VerifiedTreeMap } from '@/features/plantings/components/VerifiedTreeMap'
import { SPECIES_MARKER_COLORS } from '@/features/plantings/constants/mapStyles'
import type { PublicTreePin, TreeSpecies } from '@/types'
import { formatCoordinates, type CoordinateFormat } from '@/utils/coordinates'
import type { LandingDataStatus } from './ImpactStrip'

type SpeciesFilter = 'all' | TreeSpecies

export interface LandingMapShowcaseProps {
  status: LandingDataStatus
  pins: readonly PublicTreePin[]
  errorMessage: string | null
  onRetry: () => void
}

function formatPlantedDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function LandingMapShowcase({
  status,
  pins,
  errorMessage,
  onRetry,
}: LandingMapShowcaseProps) {
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>('all')
  const [format, setFormat] = useState<CoordinateFormat>('DD')
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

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

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      let nextIndex: number | null = null
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % filterItems.length
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + filterItems.length) % filterItems.length
      if (event.key === 'Home') nextIndex = 0
      if (event.key === 'End') nextIndex = filterItems.length - 1
      if (nextIndex === null) return

      const target = filterItems[nextIndex]
      if (!target) return
      event.preventDefault()
      handleFilterChange(target.value)
      tabRefs.current[nextIndex]?.focus()
    },
    [filterItems, handleFilterChange],
  )

  return (
    <section
      aria-labelledby="peta-heading"
      className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl space-y-2">
          <h2
            id="peta-heading"
            className="tt-display text-[clamp(1.625rem,3.4vw,2.375rem)] font-bold leading-tight text-[#123d1b]"
          >
            Sebaran pohon yang sudah terdokumentasi
          </h2>
          <p className="text-[0.9375rem] font-semibold leading-relaxed text-[#37523b] sm:text-base">
            Pilih penanda di peta atau baris pada daftar untuk melihat jenis pohon, tanggal tanam,
            dan koordinat lokasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setFormat((prev) => (prev === 'DD' ? 'DMS' : 'DD'))}
            className="tt-btn-outline"
          >
            Koordinat: <span className="tt-mono">{format}</span>
          </button>
          <button
            type="button"
            disabled={status === 'loading'}
            onClick={onRetry}
            className="tt-btn-outline disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${status === 'loading' ? 'animate-spin' : ''}`}
              aria-hidden="true"
              strokeWidth={2.25}
            />
            <span>{status === 'loading' ? 'Memuat...' : 'Muat Ulang'}</span>
          </button>
        </div>
      </div>

      {/* Asymmetric split adapted from FigCraft SOSIALISASI (frame 793): forest panel + cream spotlight */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,0.88fr)] lg:items-stretch">
        <div
          id="peta"
          className="tt-panel-forest flex min-w-0 scroll-mt-20 flex-col gap-4 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="tt-sticker-tab">Peta Penanaman</span>
            <Link
              to="/map"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-extrabold text-[#c9f347] underline underline-offset-4 hover:text-[#fffdeb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9f347]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2.25} />
              <span>Buka layar penuh</span>
            </Link>
          </div>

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
                    tabRefs.current[index] = el
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => handleFilterChange(item.value)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={isSelected ? 'tt-chip-active' : 'tt-chip'}
                >
                  {item.dotColor ? (
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#fffdeb]"
                      style={{ backgroundColor: item.dotColor }}
                    />
                  ) : null}
                  <span>{item.label}</span>
                  <span
                    className={`tt-mono rounded-full px-1.5 py-0.5 text-[0.6875rem] font-medium tabular-nums ${
                      isSelected
                        ? 'bg-[#123d1b] text-[#fffdeb]'
                        : 'bg-[#123d1b]/65 text-[#c9f347]'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="min-h-[340px] flex-1 overflow-hidden rounded-[18px] border border-[#80b949]/70 bg-[#f4f7ee]">
            {status === 'loading' ? (
              <div
                role="status"
                aria-live="polite"
                className="flex h-[54dvh] min-h-[340px] max-h-[600px] flex-col items-center justify-center gap-3 px-6 text-center"
              >
                <Loader2
                  className="h-8 w-8 animate-spin text-[#164f20]"
                  aria-hidden="true"
                  strokeWidth={2.5}
                />
                <p className="tt-display text-base font-semibold text-[#123d1b]">
                  Memuat peta penanaman...
                </p>
              </div>
            ) : status === 'error' ? (
              <div className="flex h-[54dvh] min-h-[340px] max-h-[600px] items-center justify-center p-6">
                <div
                  role="alert"
                  className="flex w-full max-w-md flex-col items-center rounded-2xl border-2 border-[#d49588] bg-[#fbece8] px-5 py-6 text-center"
                >
                  <AlertTriangle
                    className="h-7 w-7 text-[#8c2d19]"
                    aria-hidden="true"
                    strokeWidth={2.25}
                  />
                  <h3 className="tt-display mt-3 text-base font-semibold text-[#8c2d19]">
                    Peta belum dapat ditampilkan
                  </h3>
                  <p className="mt-1.5 text-sm font-semibold text-[#8c2d19]">
                    {errorMessage ?? 'Terjadi gangguan saat memuat lokasi pohon.'}
                  </p>
                  <button type="button" onClick={onRetry} className="tt-btn-outline mt-4">
                    Coba lagi
                  </button>
                </div>
              </div>
            ) : filteredPins.length === 0 ? (
              <div className="flex h-[54dvh] min-h-[340px] max-h-[600px] flex-col items-center justify-center px-6 text-center">
                <Compass
                  className="h-8 w-8 text-[#164f20]"
                  aria-hidden="true"
                  strokeWidth={2}
                />
                <h3 className="tt-display mt-3 text-lg font-semibold text-[#123d1b]">
                  {pins.length === 0
                    ? 'Belum ada pohon yang tercatat'
                    : `Belum ada pohon ${speciesFilter}`}
                </h3>
                <p className="mt-1.5 max-w-sm text-sm font-semibold leading-6 text-[#37523b]">
                  {pins.length === 0
                    ? 'Titik lokasi akan langsung muncul di peta setelah peserta mengirim dokumentasi pertama.'
                    : `Tidak ada pohon terverifikasi dengan jenis ${speciesFilter}.`}
                </p>
                {pins.length === 0 ? (
                  <Link to="/participant/new" className="tt-cta-forest mt-5">
                    Dokumentasikan Pohon
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFilterChange('all')}
                    className="tt-btn-outline mt-5"
                  >
                    Tampilkan semua jenis
                  </button>
                )}
              </div>
            ) : (
              <VerifiedTreeMap
                pins={filteredPins}
                selectedPinId={selectedPin?.id ?? null}
                onSelectPin={(pinId) => setSelectedPinId(pinId)}
                format={format}
                defaultCenter={env.defaultMapCenter}
                defaultZoom={env.defaultMapZoom}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs font-bold text-[#fffdeb]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-[#c9f347]">Legenda:</span>
              {TREE_SPECIES_OPTIONS.map((species) => (
                <span key={species} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#fffdeb]"
                    style={{ backgroundColor: SPECIES_MARKER_COLORS[species].fill }}
                  />
                  {species}
                </span>
              ))}
            </div>
            <span className="inline-flex items-center gap-1 text-[#c9f347]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2.5} />
              <span>Hanya titik terverifikasi</span>
            </span>
          </div>
        </div>

        <aside
          id="daftar-pohon"
          aria-labelledby="daftar-pohon-heading"
          className="tt-panel-cream flex min-w-0 scroll-mt-20 flex-col overflow-hidden p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c8ddaa] pb-3">
            <div className="space-y-1">
              <span className="tt-sticker-tab">Daftar Pohon</span>
              <h3
                id="daftar-pohon-heading"
                className="tt-display text-lg font-bold text-[#123d1b]"
              >
                Catatan lokasi publik
              </h3>
            </div>
            <span className="tt-mono rounded-full border border-[#72ac3d] bg-[#eef8d2] px-2.5 py-1 text-xs font-medium text-[#123d1b] tabular-nums">
              {status === 'synced' ? `${filteredPins.length} titik` : '-'}
            </span>
          </div>

          {selectedPin ? (
            <div className="border-b border-[#c8ddaa] bg-[#eef8d2]/75 py-3.5 px-3.5 mt-3 rounded-2xl">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full border border-[#fffdeb] ring-1 ring-[#123d1b]/30"
                    style={{
                      backgroundColor: SPECIES_MARKER_COLORS[selectedPin.speciesCommonName].fill,
                    }}
                  />
                  <span className="tt-display text-base font-bold text-[#123d1b]">
                    {selectedPin.speciesCommonName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPinId(null)}
                  aria-label="Tutup sorotan titik"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#164f20] hover:bg-[#c8ddaa]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#164f20]"
                >
                  <X className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
                </button>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <div>
                  <dt className="font-bold text-[#435e47]">Tanggal tanam</dt>
                  <dd className="font-extrabold text-[#123d1b] tabular-nums">
                    {formatPlantedDate(selectedPin.plantedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-[#435e47]">Akurasi GPS</dt>
                  <dd className="tt-mono font-medium text-[#123d1b]">
                    +/- {selectedPin.coordinates.accuracyMeters} m
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-bold text-[#435e47]">Koordinat</dt>
                  <dd className="tt-mono break-words font-medium text-[#123d1b]">
                    {formatCoordinates(
                      selectedPin.coordinates.latitude,
                      selectedPin.coordinates.longitude,
                      format,
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="mt-3 text-xs font-semibold leading-5 text-[#435e47]">
              Klik salah satu titik di bawah atau di peta untuk menyorot posisinya.
            </p>
          )}

          <div className="mt-3 min-h-[220px] flex-1 overflow-hidden">
            {status === 'loading' ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-[#164f20]" aria-hidden="true" />
                <span className="text-sm font-bold text-[#37523b]">Memuat daftar pohon...</span>
              </div>
            ) : status === 'error' ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2 px-4 text-center">
                <p className="text-sm font-bold text-[#8c2d19]">
                  Daftar pohon belum tersedia saat ini.
                </p>
              </div>
            ) : filteredPins.length === 0 ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-2 px-4 text-center">
                <MapPin className="h-6 w-6 text-[#435e47]" aria-hidden="true" strokeWidth={2} />
                <p className="text-sm font-bold text-[#37523b]">
                  {pins.length === 0
                    ? 'Belum ada dokumentasi pohon yang masuk.'
                    : `Belum ada pohon jenis ${speciesFilter}.`}
                </p>
              </div>
            ) : (
              <ul
                aria-label="Daftar pohon terverifikasi"
                className="max-h-[420px] divide-y divide-[#c8ddaa] overflow-y-auto pr-1"
              >
                {filteredPins.map((pin) => {
                  const isSelected = pin.id === selectedPin?.id
                  const palette = SPECIES_MARKER_COLORS[pin.speciesCommonName]
                  return (
                    <li key={pin.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedPinId(pin.id)}
                        className={`tt-tree-row ${isSelected ? 'tt-tree-row-active' : ''}`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <span className="flex items-center gap-2 text-sm font-extrabold text-[#123d1b]">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#fffdeb] ring-1 ring-[#123d1b]/30"
                              style={{ backgroundColor: palette.fill }}
                            />
                            {pin.speciesCommonName}
                          </span>
                          <span className="tt-mono block break-words text-[0.6875rem] font-medium text-[#435e47]">
                            {formatCoordinates(
                              pin.coordinates.latitude,
                              pin.coordinates.longitude,
                              format,
                            )}
                          </span>
                        </div>
                        <span className="shrink-0 text-xs font-bold tabular-nums text-[#37523b]">
                          {formatPlantedDate(pin.plantedAt)}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="mt-4 border-t border-[#c8ddaa] pt-3.5">
            <Link
              to="/participant/records"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#4b634e] bg-white px-4 py-2 text-sm font-extrabold text-[#164f20] no-underline transition-colors hover:border-[#164f20] hover:bg-[#e8f4e5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#164f20]"
            >
              Cek Status dengan Kode Pelacakan
            </Link>
          </div>
        </aside>
      </div>
    </section>
  )
}
