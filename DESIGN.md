# TREE TRACKER Design System (Aksi Sobat Bumi UNUSIA 2026)

Dokumen tunggal ini adalah sumber kebenaran desain (*single source of truth*) untuk aplikasi **TREE TRACKER**, yang menggabungkan fondasi teknis dokumentasi serta geotagging pohon dengan identitas visual **Aksi Sobat Bumi UNUSIA 2026** (*Tropical Canopy Sticker-Editorial*) dari dokumen FigCraft `SOBAT BUMI`.

> Catatan implementasi: Perubahan pada dokumen ini belum diterapkan ke source code aplikasi (`src/**`, `index.html`, `package.json`). Penyesuaian CSS/font/komponen dilakukan pada tahap implementasi UI terpisah.

> Catatan sumber: Tidak ditemukan file markdown analisis terpisah bertajuk *Tropical Canopy Sticker-Editorial* di dalam repository `d:\tree-tracker`. Seluruh spesifikasi visual, kode warna, tipografi, radius, efek, dan inventaris aset vektor diekstraksi langsung dari dokumen FigCraft `SOBAT BUMI` (id `1`).

## Design Dials & Dual-Surface Split

TREE TRACKER tetap satu aplikasi dengan dua karakter antarmuka yang dibedakan secara sengaja berdasarkan kebutuhan pengguna:

- **Antarmuka Peserta (`/participant/*`, `/map`):** *Expressive Tropical Canopy Sticker-Editorial* (`Dial: ENERGY 3 / RHYTHM 2 / MOTION 1`). Hangat, hidup, ramah mahasiswa, dan sangat jelas terbaca di luar ruangan. Elemen ekspresif (gradien kanopi, ilustrasi daun tropis, kilas cahaya, tipografi stiker) dibatasi pada header halaman, lencana langkah, kartu ringkasan waktu/status, dan layar sukses Kode Pelacakan. **Area input formulir, peta interaktif, dan pesan validasi wajib tetap bersih dan berkontras tinggi di atas permukaan krem/putih solid.**
- **Antarmuka Admin (`/admin/*`):** *Structured Botanical Operations* (`Dial: ENERGY 1-2 / RHYTHM 1-2 / MOTION 1`). Mewarisi DNA warna, font, dan identitas Aksi Sobat Bumi, tetapi jauh lebih tenang dan terstruktur untuk pengelolaan data skala tabel, pemeriksaan foto, peta spasial, dan grafik. **Tanpa** sulur daun, sinar radial, kilas cahaya, maupun bayangan stiker tebal di dalam tabel, drawer, grafik, atau panel filter.

## Keputusan Alur QR Peserta

- **QR Code umum penanaman mengarah langsung ke `/participant/new`**, **tanpa landing page perantara**.
- Satu QR Code digunakan bersama oleh seluruh peserta untuk seluruh penanaman (1 pohon = 1 pengiriman).
- Desain `/participant/new` diprioritaskan **mobile-first** agar peserta dapat menyelesaikan 5 langkah dokumentasi di lapangan dalam waktu singkat dengan satu tangan (kamera belakang sebagai aksi utama, GPS perangkat satu ketukan, label besar, target sentuh lega, dan kontras tinggi di bawah sinar matahari).
- Route `/participant` tetap tersedia sebagai beranda sekunder (status koneksi layanan langsung, pintasan `Catat Pohon Baru`, `Buka Peta Penanaman`, dan `Cek Kode Pelacakan`).
- Route `/participant/map` dan `/map` menyediakan peta publik non-PII tanpa login.
- Route `/participant/records` menyediakan pencarian status berdasarkan Kode Pelacakan unik (`TT-XXXX-XXXX-XXXX`), bukan login maupun NIM.

## Brand Identity & Motif

- **Karakter produk:** Sistem dokumentasi lapangan dan arsip geospasial penanaman pohon Aksi Sobat Bumi UNUSIA 2026.
- **Gaya bahasa:** Bahasa Indonesia yang lugas, hangat namun faktual, bebas buzzword pemasaran, bebas emoji dekoratif, dan tanpa klaim atau angka palsu.
- **Identitas & logo:**
  - Aplikasi memakai wordmark `TREE TRACKER` bersama tanda merek geometris/botanis sederhana.
  - Pada materi kampanye/header acara resmi atau layar QR cetak, logo mitra asli dari FigCraft (`UNUSIA`, `Pertamina Foundation`, `Danantara Indonesia`, `Pertamina`) ditempatkan pada panel sudut putih bersih sesuai panduan tata letak FigCraft (tidak dipaksakan ke dalam scroll area formulir maupun tabel admin).
- **Motif khas (*identity motif*):**
  1. **Kartu daun asimetris** (sudut diagonal berlawanan: besar di kiri atas dan kanan bawah, lebih ringkas di kanan atas dan kiri bawah).
  2. **Tab/label stiker lime** (`#A8E72B` / `#C9F347`) dengan teks hijau hutan gelap (`#164F20`) dan bayangan padat (*hard offset shadow*) tanpa blur keruh.
  3. **Lingkaran nomor langkah** (`01`, `02`, `03`, dst.) berlatar lime untuk memandu alur lapangan.
  4. **Tipografi monospasial tabular** (`IBM Plex Mono`) khusus untuk koordinat GPS, akurasi, NIM, dan Kode Pelacakan.

## Inventaris Aset FigCraft (`SOBAT BUMI`)

Seluruh aset berikut terverifikasi ada di file FigCraft `SOBAT BUMI` (id `1`, `Page 1`):

| Artboard / Frame | ID FigCraft | Aset Vektor / Pola Utama |
|---|---|---|
| `COMING SOON · AKSI SOBAT BUMI UNUSIA 2027` | `3` | `Ritme hijau` (12 pita radial `#91C627` / `#459C24`, opasitas `0.32`), `Ilustrasi rimba tropis`, `Tipografi poster` (kilas cahaya 4 sudut, badge `AKSI SOBAT BUMI`, kapsul `UNUSIA 2026`, teks stiker berlapis `COMING SOON`) |
| `OPEN RECRUITMENT VOLUNTEER · AKSI SOBAT BUMI UNUSIA 2026` | `208` | Panel sudut logo `Danantara Indonesia` dan `Pertamina`, kartu waktu/lokasi diagonal, pill divisi, badge gerigi `KUOTA TERBATAS`, panel QR krem |
| `PENDAFTARAN PESERTA · AKSI SOBAT BUMI 2026` | `540` | `Tile · WAKTU` dan `Tile · LOKASI` (`r=[48,14,48,14]`), `Icon badge` bulat lime, `Rangkaian kegiatan` (`01..03`), `Tab · BENEFIT`, strip `SIAPKAN DATA PENDAFTARAN`, label `WAJIB`, panel QR `DAFTAR SEKARANG!`, footer sosial merah Pertamina Foundation (`#C50200`) |
| `SOSIALISASI · AKSI SOBAT BUMI 2026` | `793` | Tata letak dua kolom krem + hutan (agenda bernomor `01..05` dan kartu QR Google Meet) |
| `Banner 4:2 · Aksi Sobat Bumi Unusia 2026` | `1017` | `Pola radial dan orbit` (12 pita radial opasitas `0.47`), `Dedaunan tropis` (`Tajuk kiri atas`, `Bayang tajuk kiri`, `Tajuk kanan atas`, `Sulur kiri/kanan atas` dengan `pendant`, `Rumpun pisang kiri/kanan`, `Pakis kiri/kanan`, `Daun sudut kiri/kanan`), pita `UNUSIA 2026`, logo `UNUSIA` & `Pertamina Foundation` |
| `Banner 4:1 · Aksi Sobat Bumi Unusia 2026` | `1185` | Adaptasi kanopi tropis lanskap lebar + kontur area judul dan logo mitra |
| `Lanyard · Aksi Sobat Bumi · 2 × 90 cm` | `1353`, `2486` | `Alur lanskap`, `Dedaunan · empat aksen berbeda`, motif sisi kiri/kanan |
| `[FRONT] / [BACK] Name Tag PIC` | `2850`, `2927` | Komposisi kartu vertikal hijau hutan dengan dedaunan sudut, pill `PIC` lime, panel logo mitra putih |

## Color System & WCAG AA Contrast

Palet resmi menggabungkan hijau kanopi dalam, aksen lime cerah, dan krem hangat dari Key Visual `SOBAT BUMI` dengan token semantik operasional yang seluruhnya teruji memenuhi standar WCAG AA (`>= 4.5:1` untuk teks normal).

### Palet Inti Key Visual & Aplikasi

| Token | Hex | Peran |
|---|---|---|
| `--color-canopy-deep` | `#123D1B` | Ground gradien gelap, teks utama berkontras tinggi, bayangan stiker |
| `--color-canopy-panel` | `#113F1C` | Latar panel gelap sekunder (strip info, banner header peserta) |
| `--color-forest` | `#164F20` | Warna merek utama, tombol primer, focus ring, teks di atas krem/lime, status Terverifikasi |
| `--color-forest-hover` | `#103B27` | State hover tombol primer |
| `--color-forest-active` | `#0B2A1C` | State aktif/tekan tombol primer |
| `--color-forest-mid` | `#20591F` | Titik tengah gradien kanopi & kartu informasi gelap |
| `--color-sticker-rim` | `#298523` | Outline luar tipografi stiker poster/header kampanye |
| `--color-forest-bright` | `#338026` | highlight gradasi kapsul/pita acara |
| `--color-ray-green` | `#459C24` | Pita radial latar (opasitas `0.085` di dalam layer `0.32..0.47`) |
| `--color-botanical-stroke` | `#72AC3D` / `#78B93F` | Garis tepi dekoratif kartu ekspresif & kapsul badge |
| `--color-ray-lime` | `#91C627` | Pita radial lime (opasitas `0.13`) |
| `--color-lime` | `#A8E72B` | Aksen pill CTA/tab label peserta (`Tab`, `WAJIB`, indikator langkah) |
| `--color-lime-sticker` | `#B7E34F` | Kilas cahaya (*sparkle*) dan aksen highlight |
| `--color-lime-bright` | `#C9F347` | Nomor langkah `01..05`, teks aksen di atas kanopi gelap, lencana sorotan |
| `--color-sparkle-pale` | `#DDF39B` / `#E1F6A2` | Titik kilas cahaya halus pada header kampanye |
| `--color-cream` | `#FFFDEB` | Permukaan kartu utama peserta, tile waktu/lokasi, teks di atas kanopi gelap |
| `--color-canvas` | `#F4F7EE` | Latar halaman krem lembut (nyaman di bawah cahaya matahari & tabel admin) |
| `--color-surface` | `#FFFFFF` | Latar input, tabel admin, drawer, dan panel QR |
| `--color-forest-tint` | `#E8F4E5` | Latar lembut status Terverifikasi & baris terpilih |
| `--color-lime-tint` | `#EEF8D2` | Latar sorotan halus nav aktif atau kartu informasi ringan |
| `--color-ink` | `#123D1B` | Teks judul dan isi utama |
| `--color-ink-secondary` | `#37523B` | Deskripsi pendukung dan subjudul |
| `--color-ink-muted` | `#435E47` / `#4B634E` | Meta, timestamp, caption (`#435E47` di atas `#F4F7EE`, `#4B634E` di atas `#FFFFFF`) |
| `--color-border` | `#C8DDAA` | Garis pemisah lembut bertema botanis (non-input) |
| `--color-border-strong` | `#4B634E` | Garis tepi input, select, dan kontrol interaktif (kontras komponen UI >= 3:1) |
| `--color-status-warning` | `#7A4F01` | Teks & garis status Menunggu Pemeriksaan (data lama) |
| `--color-status-warning-bg` | `#FBF3E1` | Latar status Menunggu Pemeriksaan |
| `--color-status-error` | `#8C2D19` | Teks, garis, dan aksi destruktif Ditolak / error validasi |
| `--color-status-error-bg` | `#FBECE8` | Latar status Ditolak / alert error |
| `--color-partner-red` | `#C50200` | Khusus strip sosial resmi Pertamina Foundation bila ditampilkan (bukan warna error UI) |

### Verifikasi Rasio Kontras (WCAG AA)

- `#123D1B` di atas `#FFFDEB`: `12.00:1` (PASS AA)
- `#164F20` di atas `#FFFDEB`: `9.43:1` (PASS AA)
- `#164F20` di atas `#FFFFFF`: `9.66:1` (PASS AA)
- `#164F20` di atas `#A8E72B`: `6.50:1` (PASS AA)
- `#164F20` di atas `#C9F347`: `7.54:1` (PASS AA)
- `#123D1B` di atas `#B7E34F`: `8.26:1` (PASS AA)
- `#123D1B` di atas `#F4F7EE`: `11.34:1` (PASS AA)
- `#37523B` di atas `#FFFDEB`: `8.43:1` (PASS AA)
- `#435E47` di atas `#F4F7EE`: `6.61:1` (PASS AA)
- `#4B634E` di atas `#FFFFFF`: `6.57:1` (PASS AA)
- `#FFFDEB` di atas `#164F20`: `9.43:1` (PASS AA)
- `#FFFDEB` di atas `#123D1B`: `12.00:1` (PASS AA)
- `#FFFDEB` di atas `#20591F`: `8.17:1` (PASS AA)
- `#FFFDEB` di atas `#103B27`: `12.23:1` (PASS AA)
- `#7A4F01` di atas `#FBF3E1`: `6.45:1` (PASS AA)
- `#8C2D19` di atas `#FBECE8`: `7.29:1` (PASS AA)
- `#164F20` di atas `#E8F4E5`: `8.51:1` (PASS AA)
- `#164F20` di atas `#EEF8D2`: `8.74:1` (PASS AA)
- `#C50200` di atas `#FFFDEB`: `6.06:1` (PASS AA)

Catatan: Status **tidak boleh** mengandalkan warna saja; setiap lencana wajib menampilkan label teks dan pembeda bentuk ikon/garis (`solid` Terverifikasi, `ring` Menunggu Pemeriksaan, `dash` Ditolak).

## Background & Botanical Vector Rules

Komposisi latar diambil dari layer `Banner 4:2` dan `PENDAFTARAN PESERTA` di FigCraft:

- **Gradien kanopi utama (khusus header ekspresif peserta, kartu sukses, dan banner kampanye):**
  - Linear dari `#123D1B` (0%) ke `#20591F` (50%) ke `#459C24` (100%) dengan pendar cahaya radial hangat lembut dari sudut kiri/kanan atas.
- **Pita radial (`Ritme hijau` / `Pola radial dan orbit`):**
  - 12 pita radial berselang-seling `#91C627` (`0.13`) dan `#459C24` (`0.085`), opasitas frame `0.32..0.47`. Dipakai hanya sebagai tekstur tipis di balik header/hero kanopi, tidak pernah di belakang teks formulir panjang atau tabel.
- **Dedaunan tropis (`Rumpun pisang`, `Pakis`, `Sulur`, `Tajuk`):**
  - Dipakai untuk membingkai sudut luar header/hero peserta, layar sukses, dan materi QR. Wajib `aria-hidden="true"` dan `pointer-events: none`, tidak menutupi teks, input, maupun tombol.
- **Kilas cahaya (`Kilas cahaya` 4 sudut):**
  - Maksimal 2 hingga 4 aksen di sekitar judul hero peserta atau Kode Pelacakan pada layar sukses. Dilarang ditaruh pada tombol reguler atau area admin.
- **Area kerja utama:**
  - Formulir peserta dan halaman admin memakai latar `#F4F7EE` polos dengan kartu `#FFFDEB` (peserta) atau `#FFFFFF` (admin) untuk menjaga keterbacaan lapangan serta fokus data.

## Typography

Self-hosted via `@fontsource` (saat tahap implementasi UI) untuk menghindari request font pihak ketiga yang menghambat render di jaringan seluler lapangan.

- **Display & Judul Utama:** `Fredoka` (`600` SemiBold, `700` Bold).
  - Dipakai pada judul halaman peserta, wordmark kampanye, badge langkah, dan H1 halaman admin agar identitas Aksi Sobat Bumi tetap bersatu.
  - Efek teks stiker berlapis (isi `#FFFDEB`/`#C9F347` dengan stroke `#298523` dan hard offset shadow `0 6px 0 #12601E`) **hanya** digunakan pada banner kampanye, poster QR, dan header hero utama peserta; **dilarang** dipakai pada teks isi, label form, tabel, atau judul admin operasional.
- **UI, Label, Body, & Tabel:** `Nunito` (`500` Medium, `600` SemiBold, `700` Bold, `800` ExtraBold, `900` Black).
  - Dipakai untuk teks isi, label formulir, tombol, tab, badge status, dan tabel admin. `tabular-nums` wajib aktif pada metrik, tanggal, dan kolom numerik.
  - Catatan: `Poppins` yang muncul sekali pada metadata kecil di FigCraft tidak diadopsi ke web agar jumlah keluarga font tetap ringkas dan performa seluler ringan.
- **Koordinat, NIM, & ID:** `IBM Plex Mono` (`400`, `500`).
  - Digunakan khusus untuk koordinat GPS, akurasi, NIM, Kode Pelacakan (`TT-XXXX-XXXX-XXXX`), nama tabel/RPC, dan kunci konfigurasi.

### Skala Tipografi (Mobile-First)

- Hero / Display Peserta: `clamp(1.75rem, 4.2vw, 2.5rem)`, line-height `1.1`, `Fredoka 700`
- Page H1: `clamp(1.375rem, 2.4vw, 1.875rem)`, line-height `1.18`, `Fredoka 700` (peserta) atau `Fredoka 600` (admin)
- Section H2: `1.0625rem` (17px) hingga `1.125rem` (18px), line-height `1.3`, `Fredoka 600` / `Nunito 800`
- Body Peserta (lapangan): `0.9375rem` (15px) hingga `1rem` (16px), line-height `1.55`, `Nunito 600`
- Body & Tabel Admin: `0.875rem` (14px), line-height `1.5`, `Nunito 600`
- Label Pill / Badge: `0.75rem` (12px), `Nunito 800/900`, tracking ringan (`0.02em`)
- Caption / Meta: `0.75rem` (12px), line-height `1.45`, `Nunito 600`

## Shapes, Sticker Surfaces, Elevation & Spacing

- **Kartu daun asimetris (ikonik peserta):**
  - Referensi FigCraft: `Tile · WAKTU` dan `Tile · LOKASI` memakai radius `[48, 14, 48, 14]`.
  - Adaptasi web mobile-first: gunakan `border-radius: 28px 10px 28px 10px` pada tile ringkasan/highlight peserta, kartu sukses, dan banner info (bukan pada setiap baris tabel atau field input).
- **Kartu section formulir peserta:** `border-radius: 20px` hingga `24px`, latar `#FFFDEB`, garis tepi `1.5px solid #C8DDAA` atau `#78B93F`, tanpa kartu bersarang (*no nested box soup*). Pemisahan antarkelompok di dalam kartu memakai whitespace dan garis horizontal tipis.
- **Tab/label stiker:** `border-radius: 16px 6px 16px 6px` (meniru `Tab · BENEFIT` dan `Label wajib`), latar `#A8E72B` atau `#C9F347`, teks `#164F20`.
- **Input, select, dan textarea:** `border-radius: 12px` (peserta) / `8px` (admin), latar `#FFFFFF`, garis tepi `1.5px solid #4B634E`, fokus `2px solid #164F20` dengan `outline-offset: 2px`.
- **Tombol & badge:** Tombol primer peserta berbentuk kapsul/membulat penuh (`14px`–`9999px`) dengan **bayangan stiker padat** (`box-shadow: 0 4px 0 #103B27`, turun `2px` saat `:active`). Tombol admin memakai radius `8px` dan gaya datar tanpa bayangan stiker tebal.
- **Kartu, tabel, & drawer admin:** `border-radius: 10px`–`12px`, latar `#FFFFFF`, garis tepi `1px solid #C8DDAA` atau `#D4D9D2`, elevasi datar (bayangan halus hanya untuk overlay drawer dan scrim navigasi mobile).
- **Elevasi terukur:** Hindari glassmorphism (`backdrop-blur`), neon glow, dan drop shadow kabur berlapis di atas komponen reguler. Bayangan stiker padat (`0 4px..6px 0 #103B27`) dipakai hanya pada elemen khas KV (badge acara, tombol aksi utama peserta, kartu sukses).
- **Target sentuh:** Minimum `44×44px` di seluruh layar, `48px` untuk aksi utama formulir (`Kirim dokumentasi`, `Ambil koordinat GPS`), dan `52px` untuk tombol kamera belakang (`Ambil Foto`).

## Arsitektur Shell & Responsivitas

### Peserta (`/participant/*`, `/map`)
- **Prioritas QR (`/participant/new`):** Tata letak satu kolom ramping (`max-w-xl`–`max-w-2xl`) agar nyaman discroll dengan ibu jari di HP. Header kanopi ringkas di atas, diikuti 5 kartu bernomor jelas: `01 Identitas peserta`, `02 Informasi pohon`, `03 Lokasi GPS`, `04 Foto pohon` (kamera belakang sebagai aksi utama, galeri sekunder), `05 Catatan lapangan`, ringkasan sebelum kirim, dan tombol `Kirim dokumentasi`.
- **Navigasi:** Navigasi bawah tetap (`Beranda`, `Riwayat`, `Peta`) pada ponsel/tablet (`< lg`) dengan ruang aman `env(safe-area-inset-bottom)` agar tidak menutupi tombol kirim. Pada desktop (`>= lg`), berpindah menjadi header atas rapi.
- **Layar sukses:** Kartu daun asimetris dengan aksen kanopi/lime menampilkan Kode Pelacakan (`IBM Plex Mono`), status `Terverifikasi`, tombol `Salin Kode`, pengingat penyimpanan kode, tautan `Cek riwayat kode`, serta aksi `Catat pohon berikutnya`.

### Administrator (`/admin/*`)
- **Layout:** Rail navigasi kiri yang dapat diciutkan (`240px` terbuka, `72px` ikon dengan `aria-expanded` dan label aksesibel) dalam kelompok `Operasional` (`Ringkasan`, `Pemeriksaan Data`, `Peta Penanaman`), `Data` (`Analisis Data`, `Peserta`), dan `Sistem` (`Pengaturan Sistem`).
- **Mobile (`< lg`):** Bar atas ringkas dengan tombol `Menu` berlabel yang membuka drawer fokus terperangkap (`Escape` menutup dan mengembalikan fokus ke pemicu).
- **Identitas Aksi Sobat Bumi tetap hadir secara tenang:** Aksen aktif memakai garis tepi `#164F20` + latar `#EEF8D2`, lencana status memakai token KV yang sama, grafik Recharts memakai `#164F20` (Mahoni / Terverifikasi), `#7A4F01` (Sengon / Menunggu), `#37523B` (Nangka), dan `#8C2D19` (Ditolak).

## Aksesibilitas, Motion & State Wajib

- **Keyboard & fokus:** Seluruh elemen interaktif dapat dijangkau via `Tab` / `Shift+Tab`, tombol & tautan aktif dengan `Enter` / `Space`, `Tabs` mendukung tombol panah/`Home`/`End`, dan `Drawer` memerangkap fokus serta tertutup dengan `Escape`. Fokus `:focus-visible` wajib terlihat jelas (`2px solid #164F20`).
- **Semantik & media:** Elemen interaktif native (`<button>`, `<a href>`), `cursor: pointer` pada kontrol aktif, `cursor: not-allowed` pada disabled, `<label>` eksplisit pada setiap input, `alt` bermakna pada foto pohon, `aria-hidden="true"` pada dekorasi daun/kilas cahaya, serta atribut dimensi/`aspect-ratio` pada `<img>` untuk mencegah layout shift.
- **Motion (`MOTION 1`):** Hanya transisi warna/border/tekan tombol stiker (`120ms–150ms`) dan bukaan drawer. Tidak ada loop animasi terus-menerus, titik berkedip, atau scroll-parallax. Wajib menghormati `prefers-reduced-motion: reduce`.
- **State wajib pada setiap layar data:** Loading, Error (pesan tersanitasi + tombol `Coba lagi`), dan Empty state nyata. Dilarang memakai data dummy, angka contoh, atau grafik fiktif.

## Keamanan, Privasi & Penyelarasan Database

- **Tabel utama:** `public.trees` (1 pohon = 1 record; `status` otomatis `verified` setelah submit berhasil).
- **Profil admin:** `public.admin_profiles` (terhubung 1:1 dengan `auth.users`).
- **Storage privat:** Bucket `tree-photos` (`public = false`, batas `10 MB`, `image/jpeg`, `image/png`, `image/webp`, path `submissions/<uuid>.<ext>`, upload `upsert: false`; admin membaca melalui signed URL sementara).
- **Kontrak RPC:**
  - `submit_tree`: insert peserta anonim/terautentikasi dengan validasi GPS `0..30 m` dan pembuatan `tracking_code` acak server.
  - `lookup_tree_by_tracking_code`: pencarian status non-PII (tanpa nama, NIM, program studi, catatan, `review_note`, maupun path foto).
  - `get_public_tree_pins`: data peta publik non-PII khusus `status = 'verified'` (tanpa `tracking_code`).
  - `admin_set_tree_status`: perubahan status khusus admin (`verified` / `rejected`) dengan pencatatan otomatis `reviewed_by` dan `reviewed_at`.
- **Batas kepercayaan:** Peserta tidak login dan tidak pernah memperoleh akses `SELECT`/`INSERT`/`UPDATE`/`DELETE` langsung pada `public.trees`. Tidak ada `service_role` atau `sb_secret_` di frontend. Otorisasi ditegakkan di Supabase RLS dan RPC `SECURITY DEFINER`.

## Aturan Lama yang Dihapus (Konflik dengan KV)

Agar tidak ada aturan ganda yang saling bertentangan, ketentuan dari `DESIGN.md` versi awal berikut **resmi dicabut**:

- Tipografi `Schibsted Grotesk Variable` digantikan oleh `Fredoka` + `Nunito` (`IBM Plex Mono` dipertahankan untuk data teknis).
- Palet datar abu-abu batu (`#F5F6F3`, `#ECEEE9`, `#174E35`) digantikan oleh palet Aksi Sobat Bumi (`#123D1B`, `#164F20`, `#A8E72B`, `#C9F347`, `#FFFDEB`, `#F4F7EE`).
- Pembatasan mutlak radius `4px–6px` ala instrumen survei dan larangan menyeluruh atas bentuk pill/stiker, gradien, serta aksen dekoratif dicabut **untuk antarmuka peserta**, digantikan aturan *purpose-gated* sesuai karakter Tropical Canopy Sticker-Editorial (sementara antarmuka admin dan field input tetap tenang dan bersih).
- Asumsi bahwa peserta masuk melalui halaman pengantar/landing page dicabut; QR Code penanaman wajib langsung menuju `/participant/new`.
