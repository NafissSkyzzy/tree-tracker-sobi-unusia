import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'

const PLANTING_STEPS = [
  {
    number: '01',
    title: 'Isi identitas singkat',
    body: 'Tulis nama lengkap, NIM, dan program studi langsung dari ponsel tanpa membuat akun.',
  },
  {
    number: '02',
    title: 'Ambil titik lokasi pohon',
    body: 'Aktifkan lokasi ponsel di area tanam lalu tekan tombol ambil koordinat hingga akurat.',
  },
  {
    number: '03',
    title: 'Foto pohon yang ditanam',
    body: 'Ambil foto langsung dengan kamera belakang agar pohon dan lingkungan sekitarnya terlihat jelas.',
  },
  {
    number: '04',
    title: 'Simpan kode pelacakan',
    body: 'Catat kode unik yang muncul setelah kiriman berhasil untuk memeriksa status kapan saja.',
  },
] as const

export function PlantingProcessSection() {
  return (
    <section
      id="tentang"
      aria-labelledby="tentang-heading"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] lg:items-start">
        {/* Structured canopy card with lime number capsules (adapted from FigCraft SOSIALISASI node 972) */}
        <div className="tt-panel-forest p-5 sm:p-7">
          <div className="space-y-2.5">
            <span className="tt-sticker-tab">Alur Penanaman</span>
            <h2
              id="tentang-heading"
              className="tt-display text-[clamp(1.5rem,2.8vw,2rem)] font-bold leading-tight text-[#fffdeb]"
            >
              Empat langkah mencatat satu pohon
            </h2>
            <p className="max-w-xl text-sm font-semibold leading-relaxed text-[#e8f4e5] sm:text-[0.9375rem]">
              Setiap pohon yang ditanam dicatat sebagai satu kiriman tersendiri agar jumlah dan
              sebarannya tetap akurat.
            </p>
          </div>

          <ol className="mt-6 space-y-3">
            {PLANTING_STEPS.map((step) => (
              <li
                key={step.number}
                className="tt-step-row flex items-start gap-3.5 px-4 py-3.5 sm:items-center sm:gap-4"
              >
                <span className="tt-step-num" aria-hidden="true">
                  {step.number}
                </span>
                <div className="min-w-0">
                  <h3 className="text-[0.9375rem] font-extrabold leading-snug text-[#fffdeb] sm:text-base">
                    {step.title}
                  </h3>
                  <p className="mt-0.5 text-sm font-semibold leading-6 text-[#e8f4e5]">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Plain Indonesian transparency card explaining public vs private data */}
        <aside className="tt-panel-cream space-y-5 p-5 sm:p-7">
          <div className="flex items-start gap-3.5">
            <span className="tt-icon-disc" aria-hidden="true">
              <ShieldCheck className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <div>
              <h3 className="tt-display text-xl font-bold leading-snug text-[#123d1b]">
                Data publik tetap menjaga privasi peserta
              </h3>
              <p className="mt-1 text-sm font-semibold leading-6 text-[#37523b]">
                Pengunjung umum dapat memantau hasil penanaman tanpa membuka informasi pribadi
                mahasiswa.
              </p>
            </div>
          </div>

          <dl className="space-y-4 border-t border-[#c8ddaa] pt-4 text-sm">
            <div>
              <dt className="font-black uppercase tracking-[0.04em] text-[0.75rem] text-[#164f20]">
                Ditampilkan pada peta publik
              </dt>
              <dd className="mt-1 font-semibold leading-6 text-[#123d1b]">
                Jenis pohon, tanggal tanam, dan titik koordinat lokasi beserta perkiraan
                akurasinya.
              </dd>
            </div>
            <div className="border-t border-[#c8ddaa] pt-4">
              <dt className="font-black uppercase tracking-[0.04em] text-[0.75rem] text-[#435e47]">
                Tidak dibuka untuk umum
              </dt>
              <dd className="mt-1 font-semibold leading-6 text-[#37523b]">
                Nama lengkap, NIM, program studi, foto dokumentasi, catatan tambahan, dan kode
                pelacakan pribadi.
              </dd>
            </div>
          </dl>

          <div className="border-t border-[#c8ddaa] pt-4">
            <Link
              to="/participant/records"
              className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-[#164f20] underline underline-offset-4 hover:text-[#103b27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#164f20]"
            >
              Periksa kiriman menggunakan kode pelacakan
            </Link>
          </div>
        </aside>
      </div>
    </section>
  )
}
