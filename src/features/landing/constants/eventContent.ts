import type { TreeSpecies } from '@/types'

export interface SpeciesInfo {
  name: TreeSpecies
  benefit: string
  roleLabel: string
  swatchColor: string
}

export interface RundownItem {
  order: string
  timeLabel: string | null
  title: string
  description: string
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
  venueName: 'Hutan Kota Bomang',
  venueArea: 'Tajurhalang, Bogor',
  venueCorridor: 'Kawasan Jalan Raya Bojonggede - Kemang (Jalan Bomang)',
  venueDescription:
    'Ruang hijau di kawasan Tajurhalang, Kabupaten Bogor, yang menjadi titik kumpul dan lokasi pelaksanaan penanaman pohon bersama mahasiswa serta komunitas.',
  // Isi dengan URL resmi Google Maps setelah titik kumpul final dikonfirmasi.
  googleMapsUrl: null as string | null,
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
    swatchColor: '#174e35',
  },
  {
    name: 'Sengon',
    roleLabel: 'Penghijauan cepat tumbuh',
    benefit:
      'Tumbuh relatif cepat untuk membantu membentuk tutupan hijau awal serta mendukung perbaikan kesuburan tanah di lahan terbuka.',
    swatchColor: '#7a4f01',
  },
  {
    name: 'Nangka',
    roleLabel: 'Pohon multifungsi dan pangan',
    benefit:
      'Memberikan naungan sekaligus menghasilkan buah yang bermanfaat bagi warga sekitar dan mendukung keanekaragaman hayati lokal.',
    swatchColor: '#3f4b43',
  },
] as const

// Rangkaian kegiatan resmi dari materi acara FigCraft SOBAT BUMI (tanpa jam pelaksanaan).
// Perbarui properti timeLabel setelah jadwal rundown final resmi diterbitkan.
export const RUNDOWN_ITEMS: readonly RundownItem[] = [
  {
    order: '01',
    timeLabel: null,
    title: 'Penanaman pohon',
    description:
      'Aksi utama penanaman bibit bersama mahasiswa dan komunitas menuju target 600 pohon di Hutan Kota Bomang.',
  },
  {
    order: '02',
    timeLabel: null,
    title: 'Bersih-bersih lingkungan',
    description:
      'Membersihkan area sekitar lokasi tanam agar kawasan tetap rapi, aman, dan nyaman bagi masyarakat.',
  },
  {
    order: '03',
    timeLabel: null,
    title: 'Edukasi pemilahan sampah rumah tangga',
    description:
      'Berbagi pemahaman praktis tentang cara memilah sampah dari rumah sebagai kebiasaan peduli lingkungan sehari-hari.',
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
