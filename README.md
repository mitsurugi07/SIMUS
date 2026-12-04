# SIMUS — Sistem Manajemen Uang Saku Santri

Aplikasi manajemen keuangan uang saku santri pondok pesantren dengan arsitektur **React + TypeScript + Vite + Tailwind CSS → Google Apps Script REST API → Google Sheets Database** (serta Google Drive untuk penyimpanan bukti pembayaran).

## Arsitektur Sistem

- **Frontend (`/src`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, Recharts, React Router DOM.
- **Backend (`/google-apps-script`)**: Google Apps Script Web App (`doGet` & `doPost`), menggunakan `LockService`, `PropertiesService`, `CacheService`, `DriveApp`, dan `SpreadsheetApp`.
- **Database**: 1 Google Spreadsheet dengan 8 sheet utama: `USERS`, `SANTRI`, `TRANSAKSI`, `PENGAJUAN_PENCAIRAN`, `MUTASI_SALDO`, `LOG_AKTIVITAS`, `PENGATURAN`, `KATEGORI`.
- **Local Preview Server (`/server.ts`)**: Server Express + Vite untuk pengujian langsung di lingkungan lokal sebelum menghubungkan `VITE_API_URL` ke Google Apps Script.

---

## Panduan Deployment & Integrasi (10 Langkah)

### 1. Membuat Google Spreadsheet
1. Buka [Google Sheets](https://sheets.google.com) dan buat Spreadsheet baru dengan nama **DB_SIMUS_PESANTREN**.
2. Salin **Spreadsheet ID** dari URL (`https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`).

### 2. Membuat Project Google Apps Script
1. Dari Spreadsheet tersebut, buka menu **Ekstensi (Extensions) → Apps Script** (atau buat proyek terpisah di [script.google.com](https://script.google.com)).
2. Aktifkan tampilan file manifest di **Project Settings → Show "appsscript.json" manifest file in editor**.

### 3. Memasukkan Source Code Backend
Salin seluruh file dari folder `/google-apps-script/` ke editor Apps Script dengan nama file yang sama:
- `appsscript.json`
- `Code.gs`
- `Database.gs`
- `Utils.gs`
- `Auth.gs`
- `Santri.gs`
- `Saldo.gs`
- `Transaksi.gs`
- `Pencairan.gs`
- `Laporan.gs`
- `Audit.gs`

### 4. Mengatur Script Properties
Buka **Project Settings → Script Properties → Add script property**, lalu tambahkan:
- `SPREADSHEET_ID`: ID Spreadsheet dari langkah 1.
- `APP_SECRET`: String acak minimal 32 karakter untuk penandatanganan token HMAC-SHA256.
- `DRIVE_FOLDER_ID` *(opsional)*: ID folder Google Drive khusus penyimpanan bukti transfer/pencairan.

### 5. Menjalankan `setupDatabase()`
1. Di editor Apps Script, buka file `Database.gs`.
2. Pilih fungsi **`setupDatabase`** pada dropdown fungsi di toolbar, lalu klik **Run**.
3. Berikan izin akses Spreadsheet & Drive saat diminta.
4. Fungsi ini otomatis membuat ke-8 sheet beserta header, formatting, kategori bawaan, pengaturan awal, dan akun **Super Admin** perdana (`username`: `superadmin`, `password`: `Simus@2026`). Segera ubah password setelah login pertama.

### 6. Deploy sebagai Web App
1. Klik **Deploy → New deployment**.
2. Pilih tipe **Web app**.
3. Atur:
   - **Execute as**: `Me` (pemilik script)
   - **Who has access**: `Anyone` *(keamanan endpoint dijaga oleh token HMAC-SHA256 & RBAC backend, bukan oleh URL)*.
4. Klik **Deploy** dan salin **Web App URL** (`https://script.google.com/macros/s/.../exec`).

### 7. Menghubungkan URL API ke Frontend
- Untuk pengembangan lokal, salin `.env.example` menjadi `.env` dan isi:
  ```env
  VITE_API_URL="https://script.google.com/macros/s/.../exec"
  ```
- Atau masukkan langsung melalui halaman Login (`Konfigurasi Endpoint Google Apps Script`) maupun menu **Pengaturan → Integrasi Google Apps Script**.

### 8. Push Project ke GitHub
```bash
git init
git add .
git commit -m "Initial commit: SIMUS Sistem Manajemen Uang Saku Santri"
git branch -M main
git remote add origin https://github.com/<username>/<repo-simus>.git
git push -u origin main
```

### 9. Deploy Frontend ke Vercel
1. Hubungkan repository GitHub di [Vercel](https://vercel.com).
2. Pastikan konfigurasi build (sudah tersedia di `vercel.json`):
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Tambahkan Environment Variable di Vercel:
   - `VITE_API_URL` = URL Web App Google Apps Script (`/exec`).
4. Klik **Deploy**.

### 10. Pengujian Seluruh Fitur
1. Login dengan akun Super Admin (`superadmin` / `Simus@2026` pada setup perdana atau akun sandbox lokal: `superadmin`, `adminkeu`, `bendahara`, `kasir`, `pengawas`, `santri01` — seluruh akun sandbox lokal menggunakan password awal `Simus@2026`).
2. Tambah data santri pada menu **Data Santri**.
3. Catat setoran pada menu **Penerimaan Setoran**, verifikasi setoran, dan pastikan saldo bertambah pada **Manajemen Saldo**.
4. Ajukan pencairan pada **Pencairan Uang Saku**, lakukan persetujuan, selesaikan pencairan tunai di kasir, dan cetak bukti transaksi.
5. Periksa konsistensi buku transaksi vs mutasi pada **Pengawasan & Audit → Rekonsiliasi Saldo**.
