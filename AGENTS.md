# AGENTS.md: Aturan Proyek AVÉRA untuk Asisten AI di IDE

> Dibaca otomatis oleh asisten AI di Antigravity IDE. Letakkan di folder utama proyek.

## 1. Tentang Proyek
**AVÉRA** adalah web mix and match outfit. Pengguna masuk dengan akun, mengisi lemari digital, lalu AI (Gemini) menyusun ide outfit harian berdasarkan zodiak dan/atau undertone, dengan saran palet warna. Ada halaman statistik untuk admin. Ini **tugas kuliah**; pemilik proyek berasal dari jurusan Manajemen dan **bukan programmer**.

Prinsip utama: **sesederhana mungkin**, mudah dijelaskan, berjalan di Vercel. Web versi awal sudah live; pekerjaan sekarang menambahkan backend.

## 2. Dokumen Acuan (baca sebelum bekerja)
| Berkas | Isi | Prioritas |
|---|---|---|
| `prd-backend.md` | Tambahan backend: akun, database, batas AI, admin. **Menggantikan bagian `prd.md` yang disebut di §2-nya** | 1 |
| `prd.md` | Produk awal: fitur, kontrak AI, fase | 2 |
| `design.md` | Tampilan: warna, kaca, komponen, teks UI | 3 |
| `supabase/schema.sql` | Skema database + aturan keamanan (RLS) | 4 |
| `data/colors.json` | Data warna | 5 |

Jika ada pertentangan, ikuti urutan prioritas. **Jangan mengarang fitur** di luar dokumen. Jika tidak jelas, tanyakan dulu.

## 3. Teknologi (tetap, jangan diganti)
- Next.js (App Router) + TypeScript + Tailwind CSS. Hosting Vercel.
- **Backend: Supabase** (Auth email+kata sandi, PostgreSQL). Tidak ada database atau layanan lain.
- AI: `@google/genai`, model dari env `GEMINI_MODEL` (`gemini-3.5-flash-lite`).
- **Hanya empat library tambahan yang diizinkan:** `@google/genai`, `lucide-react`, `@supabase/supabase-js`, `@supabase/ssr`. Jangan menambah yang lain (termasuk library grafik, state manager, UI kit) tanpa bertanya dan persetujuan.
- Font: Instrument Serif dan Manrope lewat `next/font/google`.

## 4. Struktur Proyek
```
app/         layout.tsx, page.tsx (halaman tunggal + 5 tab), globals.css, admin/page.tsx, api/outfit/route.ts
components/  Wardrobe, ProfileForm, OutfitIdeas, OutfitBoard, ColorPalette, SavedOutfits, AuthForm, AccountBar, AdminStats
data/        colors.json, sampleWardrobe.ts
lib/         types.ts, copy.ts, db.ts, image.ts, limits.ts, palette.ts, supabase/client.ts, supabase/server.ts
supabase/    schema.sql
proxy.ts     penyegar sesi Supabase (middleware.ts di Next.js versi lama; ikuti dokumentasi Supabase)
```
Jangan membuat folder atau berkas di luar struktur ini tanpa alasan jelas.

**Aturan lokasi**
- **Semua akses data (baca/tulis database) hanya di `lib/db.ts`.** Komponen tidak memanggil Supabase langsung kecuali untuk login/keluar.
- Semua panggilan Gemini hanya di `app/api/outfit/route.ts`.
- Semua data warna dari `data/colors.json`; jangan menulis ulang hex di komponen.
- Semua teks UI di `lib/copy.ts`. Semua tipe di `lib/types.ts`.
- Konstanta batas (`AI_DAILY_LIMIT = 10`, `MAX_ITEMS = 40`) hanya di `lib/limits.ts`.
- `localStorage` **tidak dipakai** untuk data pengguna. `lib/storage.ts` dihapus setelah datanya pindah ke `lib/db.ts` (kompres foto ke `lib/image.ts`).

## 5. Aturan Kode
- TypeScript **ketat**; hindari `any` (jika terpaksa, beri komentar alasan).
- Komponen berupa fungsi; `"use client"` hanya jika perlu state atau akses browser.
- Nama berkas dan identifier berbahasa Inggris; **teks UI dan komentar berbahasa Indonesia**. Komentar singkat, menjelaskan *mengapa*, dengan bahasa sederhana.
- Fungsi pendek dan satu tugas. Hindari abstraksi berlebihan.
- Tangani semua keadaan: memuat, kosong, galat, penuh. Tidak boleh ada layar kosong atau galat teknis yang tampil ke pengguna.
- Selalu periksa `error` dari setiap panggilan Supabase; jangan abaikan.
- Nama produk di teks selalu **AVÉRA** (dengan "É"); nama teknis `avera`. Simpan berkas UTF-8.

## 6. Aturan Keamanan (WAJIB)
**Kunci dan rahasia**
1. `GEMINI_API_KEY` hanya dibaca dari `process.env` di `route.ts`. Tanpa awalan `NEXT_PUBLIC_`.
2. Supabase hanya memakai dua variabel publik: `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (aman publik karena dilindungi RLS).
3. **Kunci rahasia Supabase (`secret`, `service_role`) dilarang dipakai di proyek ini**, di kode, env, maupun chat.
4. Jangan membaca, mengubah, mencetak, atau membuat `.env.local` dengan nilai asli; jangan meminta pemilik menempelkan kunci ke chat. Boleh membuat `.env.example` berisi nama variabel tanpa nilai. Pastikan `.env*.local` ada di `.gitignore`.

**Database**
5. **RLS wajib aktif di semua tabel.** Jangan mematikan RLS, menambah kebijakan yang membuka data pengguna lain, atau mengubah `supabase/schema.sql` tanpa persetujuan dan pembaruan `prd-backend.md`.
6. Admin hanya mendapat angka agregat lewat fungsi `admin_stats()`; jangan membuat jalur untuk membaca isi lemari, foto, atau outfit pengguna lain.
7. Tabel `ai_requests` tidak boleh punya kebijakan hapus/ubah untuk pengguna.
8. Jangan mencatat isi lemari atau email ke log.

**AI dan server**
9. Urutan di `route.ts`: sesi login (401 `UNAUTHORIZED`) → jatah harian lewat `ai_requests_today()` (429 `RATE_LIMITED`, tanpa memanggil Gemini) → validasi input → Gemini → verifikasi `itemId` → catat ke `ai_requests` (hanya jika sukses) → kirim hasil.
10. Panggilan Gemini: **jangan** mengirim `temperature`, `top_p`, atau `top_k`; pakai keluaran JSON terstruktur dan validasi. Batas waktu 20 detik, maksimal 40 item.
11. Setiap `itemId` dari AI harus ada di lemari yang dikirim; jika tidak, coba ulang sekali lalu `AI_INVALID_OUTPUT`.
12. Foto tidak pernah dikirim ke AI. Jangan memakai `dangerouslySetInnerHTML` untuk teks dari pengguna atau AI.

## 7. Aturan Tampilan (ringkasan `design.md`)
- Gaya **earth tone + liquid glass**, netral gender. Token dan kelas kaca di `app/globals.css`.
- Palet: Golden Batter `#E8D1A7`, Toasted Caramel `#84592B`, Spiced Wine `#743014`, Olive Harvest `#9D9167`, Cowhide Cocoa `#442D1C`; turunan Ivory `#F8F1E3`, Olive Deep `#5F5A3A`, Danger `#A23B22`.
- **Olive Harvest tidak boleh untuk teks.** Caramel di atas Batter hanya untuk teks besar.
- Panel bertulisan memakai kaca minimal **ivory 60%** (teks cocoa) atau **cocoa 75%** (teks ivory). Maksimal tiga lapis kaca per layar; kartu dalam grid tanpa blur.
- Wajib ada cadangan solid untuk `@supports not (backdrop-filter)` dan `prefers-reduced-transparency`; hormati `prefers-reduced-motion`.
- Tanpa pink, biru, atau ungu sebagai warna antarmuka; tanpa emoji; tanpa foto stok atau gambar dari referensi.
- Mobile-first mulai 360 px; area sentuh minimal 44 px.

## 8. Cara Bekerja
1. **Baca dulu** `prd-backend.md`, `prd.md`, `design.md`, dan berkas ini; ringkas pemahamanmu sebelum menulis kode.
2. **Satu fase per sesi** sesuai `prd-backend.md` bagian 9 (B1-B5). Jangan loncat ke fase berikutnya sebelum fase ini dicoba dan disetujui pemilik.
3. Sebutkan berkas yang akan dibuat atau diubah sebelum menulis kode.
4. Langkah kecil; pastikan aplikasi tetap berjalan di tiap langkah.
5. Jalankan `npm run lint` dan `npm run build` sebelum menyatakan selesai.
6. Setelah selesai, jelaskan dengan **bahasa sederhana**: apa yang dibuat, cara mencobanya, dan apa yang belum selesai.
7. Jika tidak yakin atau ada kesalahan, **katakan terus terang**; jangan menebak. Keputusan di luar dokumen: **tanyakan**.
8. Langkah di dasbor Supabase atau Vercel (membuat proyek, mengisi kunci, menjalankan SQL) dikerjakan pemilik; berikan instruksi yang jelas, jangan berpura-pura sudah mengerjakannya.

## 9. Perintah Umum
`npm install` (pasang dependensi) · `npm run dev` (lokal di `http://localhost:3000`) · `npm run lint` · `npm run build` (harus lolos sebelum deploy). Setelah `.env.local` berubah, hentikan lalu jalankan ulang `npm run dev`.

## 10. Larangan
- Menambah database atau layanan selain Supabase, atau library selain empat yang diizinkan.
- Menulis kunci/rahasia di kode, chat, atau commit; memakai kunci `secret`/`service_role`.
- Mematikan RLS atau mengubah skema tanpa persetujuan.
- Mengubah palet inti atau nama produk; menambah fitur di luar dokumen (login sosial, unggah foto ke server, pembayaran, bagikan tautan).
- Mengubah kontrak AI atau model data tanpa memperbarui dokumen dan meminta persetujuan.
- Menghapus data atau berkas tanpa konfirmasi; melewati penanganan galat demi kode singkat.

## 11. Git
- Kerjakan di cabang `backend`, **bukan** di `main` (agar web live tetap utuh). Merge ke `main` hanya atas permintaan pemilik.
- Satu commit per langkah selesai, pesan singkat berbahasa Indonesia.
- Jangan commit `.env.local`, `node_modules`, `.next`. Jangan push atau deploy tanpa diminta.

## 12. Definisi Selesai untuk Satu Tugas
- [ ] Sesuai `prd-backend.md`, `prd.md`, dan `design.md`.
- [ ] `npm run lint` dan `npm run build` lolos.
- [ ] Keadaan memuat, kosong, dan galat tertangani.
- [ ] Tidak ada teks UI di luar `lib/copy.ts`, tidak ada akses data di luar `lib/db.ts`, tidak ada hex di luar `colors.json` dan `globals.css`.
- [ ] Tidak ada kunci atau rahasia di kode.
- [ ] Penjelasan singkat untuk pemilik proyek sudah diberikan.
