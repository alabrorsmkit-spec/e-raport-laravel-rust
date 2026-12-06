# E-Rapor — Laravel Rust

Aplikasi rapor digital untuk SMK (Kelas X/XI/XII) yang dibangun dengan
**Laravel Rust** (framework full-stack resmi dari ekosistem Laravel, ditulis
dalam Rust di atas Axum + Tokio), dengan frontend **Inertia + React +
TypeScript + Tailwind** dan database **PostgreSQL**.

Ini adalah hasil porting penuh dari aplikasi Rapor Digital SMK versi
Laravel PHP: backend API, frontend, dan ekspor berkas — dikerjakan sebagai
pembuktian bahwa framework Laravel Rust (beta) sanggup menjalankan aplikasi
CRUD sekolah yang utuh.

## Fitur

- **Login** dengan konteks Tahun Ajaran + Semester; token API (SHA-256) dan
  peran admin/guru; akses wali kelas diturunkan dari penugasan kelas.
- **Admin**: dashboard monitoring pengiriman nilai, CRUD data master
  (tahun ajaran, jurusan, mapel, guru — akun otomatis dari NIK —, siswa,
  kelas + anggota, pengampu), buka kembali nilai beralasan (audit log),
  pengaturan identitas sekolah, audit log.
- **Guru**: kelas tergrup per mapel; bobot & ambang predikat per pengampu;
  TP/Lingkup Materi (editor kaya); nilai sumatif & SAS (input massal);
  hitung nilai rapor otomatis; capaian kompetensi otomatis/manual; kirim &
  kunci nilai.
- **Wali Kelas**: monitoring kelas, rekap nilai + peringkat otomatis,
  catatan & kehadiran, rapor per siswa dengan kunci cetak (terkunci sampai
  semua mapel terkirim).
- **Ekspor**: template/impor/ekspor nilai Excel, impor/ekspor siswa Excel,
  daftar nilai & leger PDF, rapor PDF dan **Word (.docx)**.

## Menjalankan secara lokal

Prasyarat: Laravel CLI (`laravel`), Rust toolchain, Node.js, dan PostgreSQL.

```bash
# 1. Siapkan database PostgreSQL, lalu atur DATABASE_URL
#    (perintah konsol membaca variabel lingkungan proses secara langsung)
export DATABASE_URL=postgres://postgres@127.0.0.1:5432/laravel

# 2. Migrasi + seeder (admin + tahun ajaran aktif)
laravel migrate
laravel db:seed

# 3. Bangun aset frontend
npm install
npm run build

# 4. Jalankan server
cargo run
```

Buka `http://127.0.0.1:8000` — login awal: `admin` / `admin12345`.
Akun guru dibuat admin dari menu Data Guru (username & sandi awal = NIK).

## Verifikasi

Empat skrip uji end-to-end terhadap API (server harus berjalan):

```bash
bash uji-api.sh      # auth + data master
bash uji-guru.sh     # penilaian guru
bash uji-wali.sh     # wali kelas + reopen + pengaturan
bash uji-ekspor.sh   # ekspor/impor Excel, PDF, DOCX
```

## Catatan

- Framework masih beta (laravel-rust 0.1.5): migrasi bersifat forward-only
  (tanpa rollback).
- Nilai disimpan sebagai `double` (f64) pada versi ini.
- Aplikasi produksi sekolah tetap memakai versi Laravel PHP; repo ini
  adalah versi pembuktian di framework Rust.
