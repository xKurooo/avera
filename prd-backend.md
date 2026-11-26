# PRD Backend: AVÉRA (Tambahan untuk prd.md v1.2)

> Versi 2.0 · 26 November 2026 · Berlaku bersama `prd.md`, `design.md`, dan `AGENTS.md`.
> **Berkas ini menggantikan bagian `prd.md` yang disebut di bagian 2.** Bagian lain di `prd.md` dan `design.md` tetap berlaku.
> Nama produk selalu **AVÉRA** (dengan "É"). Simpan semua berkas sebagai UTF-8.

---

## 1. Tujuan

Web AVÉRA sudah berjalan di Vercel dengan data di browser. Tambahan ini membuatnya menjadi aplikasi dengan **akun, database, batas pemakaian di server, dan halaman statistik**, agar lebih meyakinkan saat dipresentasikan dan lebih dekat ke produk nyata.

Yang ditambahkan:
1. **Akun**: daftar, masuk, keluar (email + kata sandi).
2. **Database**: profil gaya, lemari, dan outfit tersimpan pindah dari browser ke database, sehingga bisa dibuka dari perangkat mana pun.
3. **Batas permintaan AI di server** per akun per hari.
4. **Halaman statistik admin** untuk pemilik proyek (angka ringkas, bukan isi lemari pengguna).

**Tidak termasuk:** penyimpanan foto di server (foto tetap berupa data URL terkompres di kolom database), login Google/media sosial, bagikan outfit lewat tautan, pembayaran, pemindahan otomatis data lama dari browser.

## 2. Bagian `prd.md` yang Digantikan

| Bagian di `prd.md` | Isi lama | Menjadi |
|---|---|---|
| §2 Visualisasi outfit | Papan outfit 2D | **Manekin 3D interaktif putar 360°** (`three`) dengan postur menyesuaikan segmen pengguna (`pria`, `wanita`, `hijab`) |
| §2 Database dan backend | Tanpa database | **Supabase** (Auth + PostgreSQL). Server tetap hanya satu fungsi AI |
| §2 Penyimpanan | `localStorage` | Database. `localStorage` tidak dipakai lagi untuk data pengguna |
| §3 Bukan tujuan | Login dan sinkronisasi antar perangkat tidak dibuat | **Dibuat** (sesuai bagian 1) |
| F1 | Foto disimpan di `localStorage`; batas 40 item di klien | Foto terkompres di kolom `photo`; batas 40 item **juga** dijaga database |
| F3 | Batas 10 permintaan/hari per browser | **10 permintaan/hari per akun**, dihitung di server (zona waktu WIB) |
| §7 Model data | Kunci `localStorage` | Tabel database (bagian 4). Tipe TypeScript tetap, kolom diberi nama `snake_case` di database |
| §8 Kontrak AI | Tanpa autentikasi | Wajib login; tambah kode galat `UNAUTHORIZED` (bagian 5) |
| §11 Privasi | Data hanya di browser | Data disimpan di akun pengguna di database (bagian 7) |
| §12.1 Teknologi | Dua library tambahan | **Lima**: `@google/genai`, `lucide-react`, `@supabase/supabase-js`, `@supabase/ssr`, `three` |
| §12.3 Environment | `GEMINI_API_KEY`, `GEMINI_MODEL` | Tambah `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (bagian 8) |
| §14 Panduan dosen | Jawaban tanpa database | Diganti bagian 10 |

## 3. Kebutuhan Fungsional Baru

### B1. Akun dan Sesi (P0)
- Layar **Masuk / Daftar** (satu kartu kaca, tombol untuk berganti mode). Isian: email, kata sandi (minimal 8 karakter; validasi di klien).
- Setelah masuk, tampilkan lima tab seperti biasa. Header menampilkan email dan tombol **Keluar**.
- Pengguna yang belum masuk hanya melihat layar Masuk/Daftar. Tidak ada mode tamu.
- Sesi bertahan setelah refresh dan tersinkron antara klien dan server (ikuti panduan resmi Supabase untuk Next.js App Router).
- Konfirmasi email **dimatikan** di pengaturan Supabase (keputusan demo); kode tidak boleh bergantung pada konfirmasi email.
- Semua galat ditampilkan ramah (teks di bagian 6.3).

**Kriteria penerimaan**
- Daftar lalu langsung masuk; keluar lalu kembali ke layar Masuk.
- Refresh tidak membuat pengguna keluar.
- Email yang sudah terdaftar, kata sandi salah, dan jaringan gagal masing-masing menampilkan pesan yang jelas.

### B2. Data di Database (P0)
- Profil gaya, item lemari, dan outfit tersimpan dibaca dan ditulis ke database. Perilaku fitur F1, F2, F5, F6 pada `prd.md` **tidak berubah**; hanya tempat penyimpanannya.
- Semua akses database lewat `lib/db.ts` (klien browser Supabase + aturan RLS). Tidak ada kode akses data di komponen.
- Tombol **"Pakai data contoh"** menambahkan item contoh ke akun pengguna (menghormati batas 40).
- Kompres foto tetap berjalan di klien (`lib/image.ts`, 600 px, kualitas 0.6) sebelum disimpan sebagai teks.
- Setiap pembacaan punya keadaan **memuat**, **kosong**, dan **galat** (tombol Coba lagi). Tidak boleh ada layar kosong.
- Snapshot item pada outfit tersimpan tetap dipakai (F6), disimpan di kolom `items` (JSON).
- Saat batas 40 item tercapai, database menolak dengan galat `WARDROBE_LIMIT`; tampilkan pesan batas yang ada di `design.md` bagian 13.

**Kriteria penerimaan**
- Item yang ditambahkan di laptop muncul di ponsel setelah masuk dengan akun yang sama.
- Pengguna lain tidak pernah bisa melihat atau mengubah data akun ini (diuji dengan dua akun).
- Tidak ada pemanggilan `localStorage` yang tersisa untuk data pengguna.

### B3. Batas Permintaan AI di Server (P0)
- `POST /api/outfit` wajib menerima sesi login (cookie). Tanpa sesi: galat `UNAUTHORIZED` (HTTP 401).
- Sebelum memanggil Gemini, server memanggil fungsi database `ai_requests_today()`. Jika hasilnya sudah **10 atau lebih** (`AI_DAILY_LIMIT` di `lib/limits.ts`), kembalikan `RATE_LIMITED` (HTTP 429) **tanpa memanggil Gemini**.
- Setelah Gemini berhasil dan hasil lolos validasi, server mencatat satu baris ke `ai_requests` (mode, zodiak, undertone). Permintaan yang gagal tidak dihitung.
- UI menampilkan sisa jatah: "Sisa {n} dari {max} ide outfit hari ini." dengan membaca `ai_requests_today()` lewat `lib/db.ts` dan konstanta di `lib/limits.ts`.
- Hari dihitung menurut **WIB** (sudah ditangani fungsi database; kode tidak menghitung zona waktu sendiri).
- Kontrak lain di `prd.md` §8 (validasi `itemId`, batas waktu 20 detik, dan seterusnya) tidak berubah.

**Kriteria penerimaan**
- Permintaan ke-11 pada hari yang sama ditolak server dengan pesan kuota, meski cache atau penyimpanan browser dihapus.
- Permintaan tanpa login ditolak dengan 401.
- Kuota tidak terpotong oleh permintaan yang gagal.

### B4. Statistik Admin (P0)
- Halaman terpisah di **`/admin`**. Tautan "Statistik" hanya tampil di header untuk admin.
- Siapa admin: pengguna yang barisnya ada di tabel `admins`. Penambahan admin dilakukan **manual lewat SQL Editor** (perintah ada di akhir `supabase/schema.sql`), bukan lewat aplikasi.
- Data berasal dari satu panggilan `admin_stats()` (fungsi database). Fungsi menolak non-admin; halaman juga menampilkan pesan "Halaman ini khusus admin." untuk non-admin.
- **Admin hanya melihat angka agregat, tidak pernah isi lemari, foto, atau outfit pengguna.**
- Isi halaman (kartu angka + batang sederhana dari HTML/CSS, **tanpa library grafik**):
  - Total pengguna, pengguna baru 7 hari, total item, total outfit tersimpan, total permintaan AI, permintaan AI hari ini.
  - Permintaan AI per hari (14 hari terakhir).
  - Pemakaian per mode (zodiak / undertone / kombinasi).
  - Sebaran zodiak dan undertone pengguna.
  - Item per kategori.
- Gaya mengikuti `design.md` (kartu kaca, token warna yang sama).

**Kriteria penerimaan**
- Akun admin melihat angka yang masuk akal; akun biasa ditolak.
- Angka bertambah setelah pengguna membuat ide outfit atau menyimpan outfit.

## 4. Data (lihat `supabase/schema.sql`)

Skema lengkap beserta aturan keamanannya ada di **`supabase/schema.sql`** dan dijalankan sekali di Supabase SQL Editor. **Jangan mengubah skema tanpa memperbarui berkas ini dan meminta persetujuan pemilik.**

| Tabel | Isi | Aturan akses |
|---|---|---|
| `profiles` | `user_id`, `segment` (`pria` / `wanita` / `hijab`), `zodiac`, `undertone` (satu baris per akun, dibuat otomatis saat daftar) | Pengguna: baca/ubah miliknya |
| `wardrobe_items` | item lemari (`name`, `category`, `accessory_type`, `color_name`, `color_hex`, `note`, `photo`) | Pengguna: baca/tambah/ubah/hapus miliknya; maksimal 40 |
| `saved_outfits` | `mode`, `profile_snapshot`, `items` (JSON snapshot), `reason`, `palette_note` | Pengguna: baca/tambah/hapus miliknya |
| `ai_requests` | catatan tiap ide outfit sukses (`mode`, `zodiac`, `undertone`, `created_at`) | Pengguna: baca/tambah miliknya; **tidak bisa hapus/ubah** |
| `admins` | daftar admin | Pengguna: hanya melihat barisnya sendiri; ditambah lewat SQL Editor |

Fungsi database: `ai_requests_today()` (hitungan hari ini milik pengguna), `is_admin()`, `admin_stats()` (agregat, khusus admin).

**Aturan keras:** setiap tabel memakai **Row Level Security** dengan prinsip "hanya data milik sendiri". Pengujian awal skema (dua akun, batas 40 item, penolakan hapus catatan AI, penolakan non-admin) sudah lolos; ulangi pengujian itu lewat aplikasi pada Fase B5.

Pemetaan nama (TypeScript ↔ database): `accessoryType` ↔ `accessory_type`, `colorName` ↔ `color_name`, `colorHex` ↔ `color_hex`, `profileSnapshot` ↔ `profile_snapshot`, `paletteNote` ↔ `palette_note`, `createdAt` ↔ `created_at` (waktu ISO di database, angka milidetik di tipe lama; pilih satu dan konsisten di `lib/types.ts`).

## 5. Perubahan Kontrak `POST /api/outfit`

Request dan response sukses **tidak berubah**. Tambahan:

| Kode galat | HTTP | Kapan |
|---|---|---|
| `UNAUTHORIZED` | 401 | Tidak ada sesi login |
| `RATE_LIMITED` | 429 | Jatah harian habis (pesan menyebut batasnya) |

Urutan pemeriksaan di server: sesi login → jatah harian → validasi input → panggil Gemini → verifikasi `itemId` → catat ke `ai_requests` → kirim hasil. Kunci Gemini tetap hanya di server.

## 6. Tampilan dan Teks Tambahan (melengkapi `design.md`)

### 6.1 Layar Masuk / Daftar
Kartu `glass-2` di tengah layar di atas latar "Dune", lebar maksimal 420 px: wordmark AVÉRA, tagline, dua isian, tombol utama (Spiced Wine), tautan berganti mode. Tanpa pink/biru. Jika sedang memproses, tombol menampilkan keadaan memuat.

### 6.2 Header akun dan kuota
Di navigasi atas (desktop) atau kapsul kecil di atas tab (ponsel): email singkat, tombol **Keluar**, dan untuk admin tautan **Statistik**. Pada tab Ide Outfit, di bawah tombol "Buat ide outfit": teks kecil sisa jatah.

### 6.3 Teks UI (tambahkan ke `lib/copy.ts`)
| Tempat | Teks |
|---|---|
| Judul masuk | Masuk ke AVÉRA |
| Judul daftar | Buat akun AVÉRA |
| Isian | Email · Kata sandi (minimal 8 karakter) |
| Tombol | Masuk · Daftar · Keluar |
| Ganti mode | Belum punya akun? Daftar · Sudah punya akun? Masuk |
| Galat masuk | Email atau kata sandi salah. |
| Galat daftar (sudah ada) | Email ini sudah terdaftar. Coba masuk. |
| Galat kata sandi | Kata sandi minimal 8 karakter. |
| Galat jaringan | Tidak bisa terhubung. Periksa koneksimu lalu coba lagi. |
| Memuat data | Memuat lemarimu… |
| Galat memuat | Data belum bisa dimuat. Coba lagi. |
| Jatah | Sisa {n} dari {max} ide outfit hari ini. |
| Jatah habis | Batas ide outfit hari ini sudah tercapai. Coba lagi besok. |
| Privasi (ganti yang lama) | Datamu tersimpan di akunmu dan bisa dibuka dari perangkat lain. |
| Admin | Statistik AVÉRA · Total pengguna · Pengguna baru 7 hari · Total item · Outfit tersimpan · Ide outfit dibuat · Ide outfit hari ini |
| Bukan admin | Halaman ini khusus admin. |

### 6.4 Halaman `/admin`
Judul dengan angka indeks besar bergaya `design.md`; baris kartu angka (2 kolom di ponsel, 3-4 di desktop); di bawahnya blok batang horizontal dari `div` (lebar = persentase dari nilai terbesar), masing-masing dengan label dan angka. Warna batang: Caramel dan Wine (bukan warna lain).

## 7. Privasi dan Keamanan
- Data yang disimpan di database: email, zodiak, undertone, isi lemari (nama, kategori, warna, catatan, foto terkompres), outfit tersimpan, catatan penggunaan AI. Tampilkan catatan privasi (6.3) di UI.
- Ke Gemini tetap hanya terkirim teks lemari saat membuat ide outfit; foto **tidak** dikirim.
- Kunci "publishable" Supabase memang publik, **tetapi keamanan data bergantung pada RLS**: jangan pernah mematikan RLS atau menambah kebijakan yang membuka data pengguna lain.
- **Kunci rahasia Supabase (`secret` / `service_role`) tidak dipakai sama sekali di proyek ini** dan tidak boleh ditambahkan ke kode atau env.
- Kata sandi ditangani penuh oleh Supabase Auth; aplikasi tidak menyimpannya.
- Tidak mencatat isi lemari atau email ke log.

## 8. Teknologi dan Struktur Tambahan

**Library baru:** `@supabase/supabase-js` dan `@supabase/ssr` (total empat library tambahan). Jangan menambah library lain, termasuk library grafik.

**Environment variable baru** (isi dari Supabase → Project Settings → API; set di `.env.local` dan Vercel):
| Nama | Fungsi |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Alamat proyek Supabase (aman publik) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Kunci publishable (aman publik, dilindungi RLS) |

**Struktur tambahan**
```
avera/
├─ proxy.ts                    # penyegar sesi (di Next.js lama bernama middleware.ts; ikuti dokumentasi Supabase)
├─ app/
│  └─ admin/page.tsx           # halaman statistik admin
├─ components/
│  ├─ AuthForm.tsx             # layar Masuk/Daftar
│  ├─ AccountBar.tsx           # email, Keluar, tautan Statistik
│  └─ AdminStats.tsx           # kartu angka dan batang
├─ lib/
│  ├─ supabase/client.ts       # klien browser
│  ├─ supabase/server.ts       # klien server (cookie)
│  ├─ db.ts                    # SEMUA akses data (menggantikan storage.ts)
│  ├─ image.ts                 # kompres foto (dipindah dari storage.ts)
│  └─ limits.ts                # AI_DAILY_LIMIT = 10, MAX_ITEMS = 40
└─ supabase/schema.sql         # skema database + RLS
```
`lib/storage.ts` dihapus setelah semua pemakaiannya pindah ke `lib/db.ts` dan `lib/image.ts`.

## 9. Fase Pengerjaan

| Fase | Isi | Hasil yang bisa dicek |
|---|---|---|
| B1 | Pasang dua library Supabase, klien browser/server, `proxy.ts`, `AuthForm`, `AccountBar`, gerbang login | Daftar, masuk, keluar, refresh tetap masuk |
| B2 | `lib/db.ts` + `lib/image.ts`; pindahkan profil, lemari, outfit tersimpan; hapus `storage.ts` | Data tersinkron antar perangkat; dua akun saling terpisah |
| B3 | Batas permintaan di `route.ts` + sisa jatah di UI | Permintaan ke-11 ditolak server; tanpa login ditolak |
| B4 | Halaman `/admin` dan `AdminStats` | Admin melihat angka; non-admin ditolak |
| B5 | Poles, uji keamanan dengan dua akun, uji di URL Vercel, siapkan akun demo | Siap presentasi |

Kerjakan **satu fase per sesi** dan jangan lanjut sebelum fase sebelumnya disetujui.

## 10. Panduan Menjelaskan ke Dosen (menggantikan `prd.md` §14)

| Pertanyaan | Jawaban singkat |
|---|---|
| Datanya disimpan di mana? | Di database PostgreSQL pada layanan Supabase. Setiap pengguna punya akun dan hanya bisa mengakses datanya sendiri. |
| Bagaimana keamanan datanya? | Setiap tabel dilindungi aturan akses per pengguna (Row Level Security) langsung di database, jadi bukan hanya di tampilan. Kata sandi dikelola penyedia autentikasi, tidak disimpan oleh aplikasi kami. |
| Bagaimana AI membuat outfit? | Aplikasi mengirim daftar pakaian (teks), zodiak/undertone, dan palet warna ke Gemini. Gemini memilih kombinasi dan menjelaskan alasannya. Server memeriksa bahwa pakaian yang dipilih benar-benar ada di lemari. |
| Bagaimana mengendalikan biaya AI? | Batas 10 ide outfit per akun per hari yang dihitung di server dan tidak bisa dilewati dari browser. |
| Kalau AI mati? | Saran palet warna tetap berjalan karena berasal dari tabel warna di aplikasi. |
| Apa gunanya halaman admin? | Memantau pertumbuhan dan perilaku pengguna: jumlah pengguna, ide outfit yang dibuat, zodiak dan undertone terpopuler. Admin hanya melihat angka ringkas, bukan isi lemari. |
| Apakah zodiak dan undertone ilmiah? | Tidak diklaim ilmiah; keduanya panduan gaya yang bersifat hiburan dan personal. |
| Bagaimana jadi bisnis? | Pengembangan lanjutan (belum dibuat): langganan premium, kolaborasi toko pakaian, rekomendasi produk. Data penggunaan dari halaman admin menjadi dasar keputusan. |
| Dari mana asal biaya? | Gemini (per permintaan sangat kecil dan dibatasi), serta layanan Supabase dan Vercel (tingkat gratis untuk skala tugas). |

## 11. Pengujian dan Kriteria Selesai

**Uji manual sebelum presentasi**
1. Daftar akun A, isi lemari 10 item, buat ide outfit, simpan outfit.
2. Buka di ponsel dengan akun A: semua data sama.
3. Daftar akun B: lemari kosong; data A tidak terlihat.
4. Buat 10 ide outfit dengan akun A lalu coba ke-11: ditolak. Hapus cache browser dan coba lagi: tetap ditolak.
5. Panggil `/api/outfit` tanpa login: 401.
6. Tambah item sampai 40 lalu ke-41: ditolak dengan pesan batas.
7. Jadikan akun A admin lewat SQL; `/admin` menampilkan angka; akun B ditolak.
8. Seluruh alur berjalan di URL Vercel (bukan hanya `localhost`), dan tidak ada kunci rahasia terlihat di tab Network atau kode klien.

**Definisi selesai:** semua kebutuhan B1-B4 terpenuhi, uji 1-8 lolos, `npm run lint` dan `npm run build` lolos, dan versi live di Vercel berjalan dengan akun demo.

## 12. Risiko

| Risiko | Mitigasi |
|---|---|
| RLS salah atau mati: data bocor antar pengguna | Skema sudah diuji; ulangi uji akun A dan B (uji 3) sebelum presentasi |
| Login gagal di versi live | Atur Site URL dan Redirect URLs di Supabase ke alamat Vercel dan `localhost`; uji di URL live |
| Demo langsung terganggu jaringan atau jatah AI habis | Siapkan akun demo berisi lemari, tangkapan layar cadangan, dan jangan menghabiskan jatah sebelum presentasi |
| Proyek Supabase gratis dijeda karena lama tidak dipakai | Buka web sehari sebelum presentasi dan cek status proyek di dasbor Supabase |
| Foto sebagai teks membuat baris besar | Foto tetap dikompres 600 px dan dibatasi 150.000 karakter; batas 40 item |
| Agen menambah library atau mengubah skema sendiri | Aturan di `AGENTS.md` bagian 3, 6, dan 10 |

## 13. Asumsi yang Dipakai (dapat diubah)
- Login memakai email + kata sandi tanpa konfirmasi email.
- Admin ditentukan lewat SQL manual, hanya pemilik proyek.
- Data lama di `localStorage` pada web live tidak dipindahkan otomatis.
- Batas harian 10 permintaan (ubah di `lib/limits.ts`; naikkan sementara saat pengujian bila perlu).
