import { EVENT_INFO } from '../constants/eventContent'

const OVERVIEW_FACTS = [
  {
    label: 'Penyelenggara',
    value: 'Universitas Nahdlatul Ulama Indonesia bersama Pertamina Foundation',
  },
  {
    label: 'Penggerak',
    value: 'Mahasiswa penerima Beasiswa Pertamina Sobat Bumi UNUSIA dan komunitas',
  },
  {
    label: 'Fokus Aksi',
    value: 'Penanaman pohon, bersih-bersih lingkungan, dan edukasi pemilahan sampah',
  },
  {
    label: 'Lokasi Utama',
    value: `${EVENT_INFO.venueName}, ${EVENT_INFO.venueArea}`,
  },
] as const

export function AboutEventSection() {
  return (
    <section
      id="tentang"
      aria-labelledby="tentang-heading"
      className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:scroll-mt-20 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)] lg:items-start lg:gap-12">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <span className="tt-sticker-tab">Tentang Kegiatan</span>
          <h2
            id="tentang-heading"
            className="tt-display text-[clamp(1.625rem,3.6vw,2.5rem)] font-bold leading-[1.12] text-[#123d1b]"
          >
            Gerakan bersama mahasiswa untuk menghijaukan kembali ruang sekitar
          </h2>
          <p className="text-[0.9375rem] font-semibold leading-[1.68] text-[#37523b] sm:text-base">
            Aksi Sobat Bumi UNUSIA 2026 adalah kegiatan kepedulian lingkungan tahunan yang
            mempertemukan mahasiswa, relawan, dan komunitas dalam satu hari kerja nyata di
            lapangan. Kegiatan ini lahir dari kesadaran bahwa kualitas ruang hijau, udara bersih,
            dan kenyamanan lingkungan dimulai dari tindakan bersama.
          </p>
          <p className="text-[0.9375rem] font-semibold leading-[1.68] text-[#37523b] sm:text-base">
            Melalui kolaborasi UNUSIA dan Pertamina Foundation, mahasiswa diajak turun langsung
            menanam pohon, membersihkan kawasan, serta berbagi kebiasaan ramah lingkungan agar
            dampak baiknya terus dirasakan masyarakat di sekitar Tajurhalang, Bogor.
          </p>
        </div>

        <aside className="tt-leaf-tile p-5 sm:p-7">
          <h3 className="tt-display text-lg font-bold text-[#123d1b] sm:text-xl">
            Sekilas pelaksanaan
          </h3>
          <dl className="mt-4 divide-y divide-[#c8ddaa] text-sm">
            {OVERVIEW_FACTS.map((fact) => (
              <div key={fact.label} className="py-3 first:pt-0 last:pb-0">
                <dt className="text-[0.6875rem] font-black tracking-[0.04em] uppercase text-[#164f20] sm:text-xs">
                  {fact.label}
                </dt>
                <dd className="mt-1 font-bold leading-snug text-[#123d1b]">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </section>
  )
}
