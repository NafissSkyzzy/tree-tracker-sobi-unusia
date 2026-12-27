import { SPECIES_MARKER_COLORS } from '@/features/plantings/constants/mapStyles'
import type { TreeSpecies } from '@/types'

export interface SpeciesInfo {
  name: TreeSpecies
  benefit: string
  roleLabel: string
  swatchColor: string
}

export type RundownSessionIcon = 'preparation' | 'ceremony' | 'action'

export interface RundownActivity {
  id: string
  timeLabel: string | null
  title: string
}

export interface RundownSession {
  id: string
  order: string
  title: string
  timeRange: string
  icon: RundownSessionIcon
  activities: readonly RundownActivity[]
}

export interface GoalItem {
  number: string
  title: string
  description: string
}

export interface EventPhoto {
  id: string
  src: string
  alt: string
  caption: string
}

export const EVENT_INFO = {
  title: 'Aksi Sobat Bumi UNUSIA 2026',
  shortTitle: 'Aksi Sobat Bumi',
  year: '2026',
  dateLabel: 'Senin, 28 Desember 2026',
  dateShort: '28 Desember 2026',
  timeRangeLabel: '06.00–11.20 WIB',
  venueName: 'Hutan Kota Bomang',
  venueArea: 'Tajurhalang, Bogor',
  venueCorridor: 'Kawasan Jalan Raya Bojonggede - Kemang (Jalan Bomang)',
  venueDescription:
    'Ruang hijau di kawasan Tajurhalang, Kabupaten Bogor, yang menjadi titik kumpul dan lokasi pelaksanaan penanaman pohon bersama mahasiswa serta komunitas.',
  googleMapsUrl: 'https://maps.app.goo.gl/Vx5k2r4emaMvXQXu5',
  treeTarget: 600,
  instagramHandle: '@sobatbumi_unusia',
  pertaminaInstagram: 'pertamina.foundation',
  pertaminaX: 'pertaminapf',
  pertaminaWebsite: 'pertaminafoundation.org',
} as const

// Spesies resmi yang terkonfirmasi pada konfigurasi formulir & basis data aplikasi.
export const CONFIRMED_SPECIES: readonly SpeciesInfo[] = [
  {
    name: 'Mahoni',
    roleLabel: 'Pohon peneduh jangka panjang',
    benefit:
      'Tajuknya lebar untuk memberi keteduhan, membantu menyerap polutan udara perkotaan, serta memiliki perakaran kuat yang menjaga kestabilan tanah.',
    swatchColor: SPECIES_MARKER_COLORS.Mahoni.fill,
  },
  {
    name: 'Sengon',
    roleLabel: 'Penghijauan cepat tumbuh',
    benefit:
      'Tumbuh relatif cepat untuk membantu membentuk tutupan hijau awal serta mendukung perbaikan kesuburan tanah di lahan terbuka.',
    swatchColor: SPECIES_MARKER_COLORS.Sengon.fill,
  },
  {
    name: 'Nangka',
    roleLabel: 'Pohon multifungsi dan pangan',
    benefit:
      'Memberikan naungan sekaligus menghasilkan buah yang bermanfaat bagi warga sekitar dan mendukung keanekaragaman hayati lokal.',
    swatchColor: SPECIES_MARKER_COLORS.Nangka.fill,
  },
] as const

// Rundown resmi Aksi Sobat Bumi UNUSIA 2026 dalam 3 kelompok sesi (tanpa durasi atau PIC).
// Isi timeLabel per kegiatan hanya setelah jam individual resmi dikonfirmasi.
// Catatan: pada dokumen sumber, "Penyerahan simbolis bibit" tertulis 09.10–09.10 sehingga
// sengaja belum menampilkan jam individual sampai dikonfirmasi ulang.
export const RUNDOWN_SESSIONS: readonly RundownSession[] = [
  {
    id: 'persiapan-pembukaan',
    order: '01',
    title: 'Persiapan & Pembukaan',
    timeRange: '06.00–08.20 WIB',
    icon: 'preparation',
    activities: [
      { id: 'registrasi', timeLabel: null, title: 'Registrasi dan pembagian perlengkapan' },
      { id: 'pembukaan-mc', timeLabel: null, title: 'Pembukaan MC' },
      { id: 'doa', timeLabel: null, title: 'Doa' },
      { id: 'indonesia-raya', timeLabel: null, title: 'Indonesia Raya' },
      { id: 'mars', timeLabel: null, title: 'Mars UNUSIA dan Mars Bogor' },
    ],
  },
  {
    id: 'seremoni-sambutan',
    order: '02',
    title: 'Seremoni & Sambutan',
    timeRange: '08.20–09.20 WIB',
    icon: 'ceremony',
    activities: [
      { id: 'sambutan-sobi', timeLabel: null, title: 'Sambutan Ketua SoBI UNUSIA' },
      { id: 'sambutan-rektor', timeLabel: null, title: 'Sambutan Rektor UNUSIA' },
      { id: 'sambutan-pemda', timeLabel: null, title: 'Sambutan Pemerintah Daerah' },
      { id: 'sambutan-ansor', timeLabel: null, title: 'Sambutan PC ANSOR Kabupaten Bogor' },
      { id: 'sambutan-pf', timeLabel: null, title: 'Sambutan Pertamina Foundation' },
      { id: 'penyerahan-bibit', timeLabel: null, title: 'Penyerahan simbolis bibit' },
      { id: 'foto-bersama', timeLabel: null, title: 'Foto bersama dan persiapan aksi' },
    ],
  },
  {
    id: 'aksi-lingkungan',
    order: '03',
    title: 'Aksi Lingkungan',
    timeRange: '09.20–11.20 WIB',
    icon: 'action',
    activities: [
      { id: 'penanaman-pohon', timeLabel: null, title: 'Penanaman pohon' },
      { id: 'bersih-bersih', timeLabel: null, title: 'Bersih-bersih lingkungan' },
      { id: 'sosialisasi-sampah', timeLabel: null, title: 'Sosialisasi pemilahan sampah' },
      { id: 'penutupan', timeLabel: null, title: 'Penutupan' },
    ],
  },
] as const

export const EVENT_GOALS: readonly GoalItem[] = [
  {
    number: '01',
    title: 'Meningkatkan kepedulian lingkungan',
    description:
      'Mengajak mahasiswa dan masyarakat melihat dampak kebiasaan sehari-hari terhadap kondisi alam di sekitar tempat tinggal.',
  },
  {
    number: '02',
    title: 'Mendukung penghijauan kawasan',
    description:
      'Menambah tutupan pohon di Hutan Kota Bomang untuk membantu keteduhan, serapan air, dan kualitas udara lokal.',
  },
  {
    number: '03',
    title: 'Mendorong keterlibatan mahasiswa',
    description:
      'Memberi ruang bagi mahasiswa UNUSIA untuk terlibat langsung dalam kerja lapangan yang memberi manfaat nyata.',
  },
  {
    number: '04',
    title: 'Membangun kesadaran keberlanjutan',
    description:
      'Menanamkan kebiasaan merawat pohon dan menjaga lingkungan secara berkelanjutan setelah hari pelaksanaan berakhir.',
  },
] as const

// Tambahkan foto dokumentasi resmi setelah pelaksanaan kegiatan berlangsung.
export const DOCUMENTATION_PHOTOS: readonly EventPhoto[] = []
