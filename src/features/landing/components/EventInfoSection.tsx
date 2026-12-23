import { Calendar, ExternalLink, MapPin } from 'lucide-react'
import { EVENT_INFO } from '../constants/eventContent'

export function EventInfoSection() {
  return (
    <section
      id="informasi-acara"
      aria-labelledby="info-acara-heading"
      className="border-b border-[#c8ddaa] bg-[#fffdeb] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
    >
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-12">
          <div className="min-w-0 space-y-3 sm:space-y-4">
            <span className="tt-sticker-tab">Informasi Acara</span>
            <h2
              id="info-acara-heading"
              className="tt-display text-[clamp(1.625rem,3.4vw,2.375rem)] font-bold leading-[1.12] text-[#123d1b]"
            >
              Catat tanggal dan lokasi kegiatan
            </h2>
            <p className="text-[0.9375rem] font-semibold leading-[1.65] text-[#37523b] sm:text-base">
              {EVENT_INFO.venueDescription}
            </p>

            {EVENT_INFO.googleMapsUrl ? (
              <div className="pt-1">
                <a
                  href={EVENT_INFO.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="tt-cta-forest"
                >
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2.25} />
                  <span>Buka di Google Maps</span>
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2.25} />
                </a>
              </div>
            ) : (
              <p className="inline-flex items-center gap-2 rounded-xl border border-[#c8ddaa] bg-[#f4f7ee] px-3.5 py-2.5 text-xs font-bold leading-5 text-[#435e47] sm:text-sm">
                <MapPin className="h-4 w-4 shrink-0 text-[#164f20]" aria-hidden="true" strokeWidth={2.25} />
                <span>Tautan Google Maps resmi akan diperbarui setelah titik kumpul final diumumkan.</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:gap-5">
            <div className="tt-leaf-tile flex items-start gap-4 p-5 sm:p-6">
              <span className="tt-icon-disc" aria-hidden="true">
                <Calendar className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-black tracking-[0.05em] uppercase text-[#164f20]">
                  Tanggal Pelaksanaan
                </p>
                <p className="tt-display mt-1 text-xl font-bold leading-snug text-[#123d1b] sm:text-2xl">
                  {EVENT_INFO.dateLabel}
                </p>
                <p className="mt-1 text-xs font-semibold text-[#435e47] sm:text-sm">
                  Jadwal kedatangan peserta akan diinformasikan panitia.
                </p>
              </div>
            </div>

            <div className="tt-leaf-tile flex items-start gap-4 p-5 sm:p-6">
              <span className="tt-icon-disc" aria-hidden="true">
                <MapPin className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-black tracking-[0.05em] uppercase text-[#164f20]">
                  Lokasi Penanaman
                </p>
                <p className="tt-display mt-1 text-xl font-bold leading-snug text-[#123d1b] sm:text-2xl">
                  {EVENT_INFO.venueName}
                </p>
                <p className="mt-1 text-xs font-semibold leading-5 text-[#435e47] sm:text-sm">
                  {EVENT_INFO.venueArea} &middot; {EVENT_INFO.venueCorridor}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
