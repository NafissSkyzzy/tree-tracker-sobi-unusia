import logoPertaminaFoundationWhite from '@/assets/kv/logo-pertamina-foundation-white.png'
import logoUnusiaWhite from '@/assets/kv/logo-unusia-white.png'

const PARTNERS = [
  {
    name: 'Universitas Nahdlatul Ulama Indonesia',
    role: 'Penyelenggara Kampus',
    logo: logoUnusiaWhite,
    width: 459,
    height: 97,
    alt: 'Logo Universitas Nahdlatul Ulama Indonesia',
  },
  {
    name: 'Pertamina Foundation',
    role: 'Mitra Program Sobat Bumi',
    logo: logoPertaminaFoundationWhite,
    width: 384,
    height: 103,
    alt: 'Logo Pertamina Foundation',
  },
] as const

export function CollaboratorsSection() {
  return (
    <section
      id="mitra"
      aria-labelledby="mitra-heading"
      className="bg-[#fffdeb] px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      <div className="mx-auto max-w-5xl text-center">
        <span className="tt-sticker-tab">Kolaborator &amp; Mitra</span>
        <h2
          id="mitra-heading"
          className="tt-display mt-3 text-[clamp(1.5rem,3vw,2.125rem)] font-bold leading-tight text-[#123d1b]"
        >
          Didukung kolaborasi untuk keberlanjutan
        </h2>
        <p className="mx-auto mt-2.5 max-w-2xl text-sm font-semibold leading-relaxed text-[#37523b] sm:text-[0.9375rem]">
          Identitas resmi pihak penyelenggara dan mitra program Aksi Sobat Bumi UNUSIA 2026.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {PARTNERS.map((partner) => (
            <div
              key={partner.name}
              className="flex flex-col items-center justify-center gap-3 rounded-[22px] border-2 border-[#72ac3d] bg-[#123d1b] px-6 py-7 text-center"
            >
              <img
                src={partner.logo}
                alt={partner.alt}
                width={partner.width}
                height={partner.height}
                loading="lazy"
                className="h-9 w-auto max-w-full object-contain sm:h-11"
              />
              <div className="space-y-0.5">
                <p className="text-xs font-extrabold tracking-[0.04em] uppercase text-[#c9f347]">
                  {partner.role}
                </p>
                <p className="text-sm font-semibold text-[#fffdeb]">{partner.name}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
