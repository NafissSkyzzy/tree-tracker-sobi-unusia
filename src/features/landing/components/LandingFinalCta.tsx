import { Link } from 'react-router-dom'
import { Camera } from 'lucide-react'
import fernLeftSvg from '@/assets/kv/fern-left.svg'
import fernRightSvg from '@/assets/kv/fern-right.svg'
import radialRaysSvg from '@/assets/kv/radial-rays.svg'

export function LandingFinalCta() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="tt-cta-band px-4 py-14 sm:px-6 sm:py-20 lg:px-8"
    >
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={900}
        height={900}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 select-none object-cover opacity-20"
      />
      <img
        src={fernLeftSvg}
        alt=""
        aria-hidden="true"
        width={247}
        height={339}
        className="pointer-events-none absolute -bottom-10 -left-6 w-24 select-none opacity-80 sm:w-32"
      />
      <img
        src={fernRightSvg}
        alt=""
        aria-hidden="true"
        width={243}
        height={404}
        className="pointer-events-none absolute -bottom-12 -right-6 w-24 select-none opacity-80 sm:w-32"
      />

      {/* Leaf Sticker Action Card adapted from FigCraft PENDAFTARAN PESERTA node 719 */}
      <div className="tt-cta-card relative z-10 mx-auto flex max-w-3xl flex-col items-start gap-6 p-6 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[22px_10px_22px_10px] border-2 border-[#164f20] bg-[#a8e72b] text-[#123d1b] sm:h-24 sm:w-24">
          <Camera className="h-9 w-9 sm:h-11 sm:w-11" aria-hidden="true" strokeWidth={2.25} />
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <span className="tt-sticker-tab">Aksi Lapangan</span>
          <h2
            id="final-cta-heading"
            className="tt-display text-[clamp(1.5rem,3vw,2.125rem)] font-bold leading-tight text-[#123d1b]"
          >
            Sudah menanam pohon hari ini?
          </h2>
          <p className="text-sm font-semibold leading-6 text-[#37523b] sm:text-[0.9375rem]">
            Buka formulir dokumentasi langsung dari ponsel, potret pohonnya, ambil titik lokasi,
            dan simpan kode pelacakan Anda.
          </p>
          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <Link to="/participant/new" className="tt-cta-forest">
              Dokumentasikan Pohon
            </Link>
            <Link
              to="/participant/records"
              className="inline-flex min-h-[44px] items-center justify-center px-2 text-sm font-extrabold text-[#164f20] underline underline-offset-4 hover:text-[#103b27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#164f20]"
            >
              Cek kode pelacakan
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
