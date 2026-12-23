import { useMemo } from 'react'
import { Camera, MapPin, Sprout, Target } from 'lucide-react'
import { DOCUMENTATION_PHOTOS, EVENT_INFO } from '../constants/eventContent'
import type { PublicTreePin } from '@/types'
import type { LandingDataStatus } from './ImpactStrip'

export interface ImpactGallerySectionProps {
  status: LandingDataStatus
  pins: readonly PublicTreePin[]
  errorMessage: string | null
  onRetry: () => void
}

const GALLERY_SLOTS = [
  'Penanaman bibit bersama peserta',
  'Kegiatan bersih-bersih kawasan',
  'Sesi edukasi pemilahan sampah',
] as const

export function ImpactGallerySection({
  status,
  pins,
  errorMessage,
  onRetry,
}: ImpactGallerySectionProps) {
  const locationClusterCount = useMemo(() => {
    const clusters = new Set<string>()
    for (const pin of pins) {
      clusters.add(
        `${pin.coordinates.latitude.toFixed(3)},${pin.coordinates.longitude.toFixed(3)}`,
      )
    }
    return clusters.size
  }, [pins])

  const progressText =
    status === 'synced'
      ? `${((pins.length / EVENT_INFO.treeTarget) * 100).toFixed(1)}%`
      : status === 'loading'
        ? '...'
        : '-'

  const metrics = [
    {
      label: 'Pohon Terdokumentasi',
      value:
        status === 'synced'
          ? pins.length.toLocaleString('id-ID')
          : status === 'loading'
            ? '...'
            : '-',
      note:
        status === 'synced'
          ? 'Hasil pencatatan lapangan yang sudah tampil'
          : status === 'loading'
            ? 'Memuat jumlah terkini...'
            : 'Data belum dapat dimuat',
      icon: Sprout,
    },
    {
      label: 'Area Penanaman',
      value:
        status === 'synced'
          ? locationClusterCount.toLocaleString('id-ID')
          : status === 'loading'
            ? '...'
            : '-',
      note:
        status === 'synced'
          ? 'Sebaran kelompok titik lokasi yang tercatat'
          : status === 'loading'
            ? 'Memuat sebaran lokasi...'
            : 'Data belum dapat dimuat',
      icon: MapPin,
    },
    {
      label: 'Capaian Target 600',
      value: progressText,
      note:
        status === 'synced'
          ? `Dari target ${EVENT_INFO.treeTarget} pohon ditanam`
          : status === 'loading'
            ? 'Menghitung capaian...'
            : 'Data belum dapat dimuat',
      icon: Target,
    },
  ] as const

  return (
    <section
      id="dokumentasi"
      aria-labelledby="dokumentasi-heading"
      className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:scroll-mt-20 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
    >
      <div className="space-y-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <span className="tt-sticker-tab">Dokumentasi &amp; Dampak</span>
            <h2
              id="dokumentasi-heading"
              className="tt-display text-[clamp(1.625rem,3.4vw,2.375rem)] font-bold leading-[1.12] text-[#123d1b]"
            >
              Catatan perkembangan dan dokumentasi kegiatan
            </h2>
          </div>
          <p className="max-w-md text-sm font-semibold leading-relaxed text-[#37523b] sm:text-[0.9375rem]">
            Seluruh angka di bawah diambil langsung dari catatan aktual tanpa angka perkiraan atau
            ilustrasi palsu.
          </p>
        </div>

        <dl
          aria-busy={status === 'loading'}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4 lg:gap-5"
        >
          {metrics.map((metric) => {
            const Icon = metric.icon
            return (
              <div
                key={metric.label}
                className="tt-leaf-tile flex items-center gap-3.5 px-4 py-3.5 sm:items-start sm:flex-col sm:gap-3 sm:p-5 lg:flex-row lg:items-center lg:gap-4 lg:p-6"
              >
                <span className="tt-icon-disc" aria-hidden="true">
                  <Icon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.25} />
                </span>
                <div className="min-w-0 flex-1">
                  <dt className="text-[0.6875rem] font-extrabold tracking-[0.04em] uppercase text-[#37523b] sm:text-xs">
                    {metric.label}
                  </dt>
                  <dd className="tt-display mt-0.5 text-[clamp(1.5rem,3vw,2.125rem)] font-bold leading-none text-[#123d1b] tabular-nums sm:mt-1">
                    {metric.value}
                  </dd>
                  <p className="mt-1 text-xs font-semibold leading-snug text-[#435e47]">
                    {metric.note}
                  </p>
                </div>
              </div>
            )
          })}
        </dl>

        {status === 'error' ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border-2 border-[#d49588] bg-[#fbece8] px-4 py-3 text-sm font-bold text-[#8c2d19] sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{errorMessage ?? 'Perkembangan hasil kegiatan belum dapat dimuat saat ini.'}</span>
            <button type="button" onClick={onRetry} className="tt-btn-outline shrink-0">
              Coba lagi
            </button>
          </div>
        ) : null}

        {/* Editorial photo gallery (renders real photos when added, honest placeholders otherwise) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="tt-display text-lg font-bold text-[#123d1b] sm:text-xl">
              Galeri foto kegiatan
            </h3>
            {DOCUMENTATION_PHOTOS.length === 0 ? (
              <span className="rounded-full border border-[#c8ddaa] bg-[#fffdeb] px-3 py-1 text-xs font-bold text-[#435e47]">
                Menunggu pelaksanaan {EVENT_INFO.dateShort}
              </span>
            ) : null}
          </div>

          {DOCUMENTATION_PHOTOS.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {DOCUMENTATION_PHOTOS.map((photo) => (
                <figure
                  key={photo.id}
                  className="overflow-hidden rounded-[20px] border-2 border-[#c8ddaa] bg-[#fffdeb]"
                >
                  <img
                    src={photo.src}
                    alt={photo.alt}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <figcaption className="px-4 py-3 text-xs font-bold text-[#37523b]">
                    {photo.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 sm:gap-4">
              {GALLERY_SLOTS.map((slotLabel) => (
                <div
                  key={slotLabel}
                  className="flex aspect-[16/10] flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-[#72ac3d]/70 bg-[#fffdeb] px-5 text-center sm:aspect-[4/3]"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#eef8d2] text-[#164f20]"
                  >
                    <Camera className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <p className="text-sm font-extrabold text-[#123d1b]">{slotLabel}</p>
                  <p className="text-xs font-semibold text-[#435e47]">
                    Foto dokumentasi akan diunggah setelah kegiatan.
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
