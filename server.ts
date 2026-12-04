import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.resolve(__dirname, '.simus-data.json');
const PORT = 3000;
const APP_SECRET = process.env.SIMUS_SECRET || 'simus-local-sandbox-secret-key-2026';

interface DbState {
  USERS: Record<string, any>[];
  SANTRI: Record<string, any>[];
  TRANSAKSI: Record<string, any>[];
  PENGAJUAN_PENCAIRAN: Record<string, any>[];
  MUTASI_SALDO: Record<string, any>[];
  LOG_AKTIVITAS: Record<string, any>[];
  PENGATURAN: Record<string, any>[];
  KATEGORI: Record<string, any>[];
  REVOKED_TOKENS: Record<string, number>;
}

const VALID_ROLES = [
  'SUPER_ADMIN',
  'ADMIN_KEUANGAN',
  'BENDAHARA',
  'PETUGAS_KASIR',
  'PENGAWAS',
  'SANTRI',
];

let writeQueue: Promise<void> = Promise.resolve();
function withLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const run = writeQueue.then(() => fn());
  writeQueue = run.then(() => undefined, () => undefined);
  return run;
}

function generateID(prefix: string): string {
  const p = String(prefix || 'ID').toUpperCase();
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${p}-${ymd}-${rnd}`;
}

function hashPassword(password: string, existingSalt?: string): string {
  if (!password || password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }
  const salt = existingSalt || crypto.randomBytes(8).toString('hex');
  const hash = crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
  return `${salt}$${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || !storedHash.includes('$')) return false;
  const [salt] = storedHash.split('$');
  const candidate = hashPassword(password, salt);
  const a = Buffer.from(candidate);
  const b = Buffer.from(storedHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function createAuthToken(user: any, ttlHours = 12): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'SIMUS' }));
  const payload = b64url(
    JSON.stringify({
      jti: crypto.randomUUID(),
      user_id: user.user_id,
      username: user.username,
      role: user.role,
      santri_id: user.santri_id || '',
      iat: now,
      exp: now + ttlHours * 3600,
    })
  );
  const sig = crypto
    .createHmac('sha256', APP_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function verifyAuthToken(token: string, db: DbState): any {
  if (!token || typeof token !== 'string') {
    throw new Error('Sesi tidak ditemukan. Silakan login kembali.');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Token autentikasi tidak valid.');
  }
  const [header, payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', APP_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Tanda tangan token tidak sah.');
  }
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  const now = Math.floor(Date.now() / 1000);
  if (!decoded.exp || decoded.exp < now) {
    throw new Error('Sesi telah berakhir. Silakan login kembali.');
  }
  if (db.REVOKED_TOKENS[decoded.jti]) {
    throw new Error('Token telah dicabut. Silakan login kembali.');
  }
  return decoded;
}

function toISODate(input?: string | Date): string {
  if (!input) return new Date().toISOString().substring(0, 10);
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}/.test(input)) {
    return input.substring(0, 10);
  }
  if (typeof input === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(input)) {
    const [d, m, y] = input.split('/');
    return `${y}-${m}-${d}`;
  }
  const dt = new Date(input);
  return Number.isNaN(dt.getTime()) ? new Date().toISOString().substring(0, 10) : dt.toISOString().substring(0, 10);
}

function parsePositiveNumber(val: unknown, label = 'Nominal'): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`${label} harus berupa angka lebih dari 0.`);
  }
  return Math.round(num);
}

function createSeedDatabase(): DbState {
  const now = new Date();
  const isoDay = (offsetDays: number) => {
    const d = new Date(now.getTime() + offsetDays * 86400000);
    return d.toISOString().substring(0, 10);
  };
  const isoTime = (offsetDays: number, hour = 9) => {
    const d = new Date(now.getTime() + offsetDays * 86400000);
    d.setHours(hour, 15, 0, 0);
    return d.toISOString();
  };

  const santriData = [
    {
      santri_id: 'STR-20260101-A01',
      nis: '2024001',
      nama: 'Ahmad Fauzan Hakim',
      jenis_kelamin: 'Laki-laki',
      kelas: '11 IPA',
      kamar: 'Al-Farabi 02',
      nama_wali: 'H. Muhammad Ridwan',
      no_whatsapp: '081234567801',
      tanggal_masuk: '2024-07-15',
      status: 'Aktif',
      created_at: isoTime(-120),
    },
    {
      santri_id: 'STR-20260101-A02',
      nis: '2024002',
      nama: 'Siti Aisyah Zahra',
      jenis_kelamin: 'Perempuan',
      kelas: '11 IPS',
      kamar: 'Khadijah 04',
      nama_wali: 'Hj. Nurul Hidayah',
      no_whatsapp: '081234567802',
      tanggal_masuk: '2024-07-15',
      status: 'Aktif',
      created_at: isoTime(-120),
    },
    {
      santri_id: 'STR-20260101-A03',
      nis: '2024003',
      nama: 'Muhammad Rayyan Pratama',
      jenis_kelamin: 'Laki-laki',
      kelas: '10 A',
      kamar: 'Ibnu Sina 01',
      nama_wali: 'Budi Santoso',
      no_whatsapp: '081234567803',
      tanggal_masuk: '2025-07-12',
      status: 'Aktif',
      created_at: isoTime(-90),
    },
    {
      santri_id: 'STR-20260101-A04',
      nis: '2024004',
      nama: 'Fatimah Az-Zahra',
      jenis_kelamin: 'Perempuan',
      kelas: '12 IPA',
      kamar: 'Aisyah 01',
      nama_wali: 'Drs. Sulaiman Arif',
      no_whatsapp: '081234567804',
      tanggal_masuk: '2023-07-10',
      status: 'Aktif',
      created_at: isoTime(-150),
    },
    {
      santri_id: 'STR-20260101-A05',
      nis: '2024005',
      nama: 'Zaidan Al-Mubarok',
      jenis_kelamin: 'Laki-laki',
      kelas: '10 B',
      kamar: 'Al-Farabi 05',
      nama_wali: 'Ustadz Abdullah Malik',
      no_whatsapp: '081234567805',
      tanggal_masuk: '2025-07-12',
      status: 'Aktif',
      created_at: isoTime(-90),
    },
    {
      santri_id: 'STR-20260101-A06',
      nis: '2024006',
      nama: 'Nabila Khairunnisa',
      jenis_kelamin: 'Perempuan',
      kelas: '11 IPA',
      kamar: 'Khadijah 02',
      nama_wali: 'Ir. Hendra Kusuma',
      no_whatsapp: '081234567806',
      tanggal_masuk: '2024-07-15',
      status: 'Aktif',
      created_at: isoTime(-120),
    },
    {
      santri_id: 'STR-20260101-A07',
      nis: '2024007',
      nama: 'Rifqi Ramadhan',
      jenis_kelamin: 'Laki-laki',
      kelas: '12 IPS',
      kamar: 'Ibnu Sina 03',
      nama_wali: 'H. Syamsul Bahri',
      no_whatsapp: '081234567807',
      tanggal_masuk: '2023-07-10',
      status: 'Aktif',
      created_at: isoTime(-150),
    },
    {
      santri_id: 'STR-20260101-A08',
      nis: '2024008',
      nama: 'Salma Maulida',
      jenis_kelamin: 'Perempuan',
      kelas: '10 A',
      kamar: 'Aisyah 03',
      nama_wali: 'Rahmawati Putri',
      no_whatsapp: '081234567808',
      tanggal_masuk: '2025-07-12',
      status: 'Nonaktif',
      created_at: isoTime(-90),
    },
  ];

  const usersData = [
    {
      user_id: 'USR-001',
      username: 'superadmin',
      password_hash: hashPassword('Simus@2026'),
      full_name: 'KH. Ahmad Syafiq (Super Admin)',
      role: 'SUPER_ADMIN',
      santri_id: '',
      status: 'Aktif',
      created_at: isoTime(-180),
      last_login: '',
    },
    {
      user_id: 'USR-002',
      username: 'adminkeu',
      password_hash: hashPassword('Simus@2026'),
      full_name: 'Ustadz Farhan Hakim (Admin Keuangan)',
      role: 'ADMIN_KEUANGAN',
      santri_id: '',
      status: 'Aktif',
      created_at: isoTime(-180),
      last_login: '',
    },
    {
      user_id: 'USR-003',
      username: 'bendahara',
      password_hash: hashPassword('Simus@2026'),
      full_name: 'Hj. Aminah Nurul (Bendahara)',
      role: 'BENDAHARA',
      santri_id: '',
      status: 'Aktif',
      created_at: isoTime(-180),
      last_login: '',
    },
    {
      user_id: 'USR-004',
      username: 'kasir',
      password_hash: hashPassword('Simus@2026'),
      full_name: 'M. Ilham Maulana (Petugas Kasir)',
      role: 'PETUGAS_KASIR',
      santri_id: '',
      status: 'Aktif',
      created_at: isoTime(-180),
      last_login: '',
    },
    {
      user_id: 'USR-005',
      username: 'pengawas',
      password_hash: hashPassword('Simus@2026'),
      full_name: 'Dr. H. Zainal Abidin (Pengawas)',
      role: 'PENGAWAS',
      santri_id: '',
      status: 'Aktif',
      created_at: isoTime(-180),
      last_login: '',
    },
    {
      user_id: 'USR-006',
      username: 'santri01',
      password_hash: hashPassword('Simus@2026'),
      full_name: 'Ahmad Fauzan Hakim',
      role: 'SANTRI',
      santri_id: 'STR-20260101-A01',
      status: 'Aktif',
      created_at: isoTime(-120),
      last_login: '',
    },
  ];

  const transaksiData: any[] = [];
  const mutasiData: any[] = [];
  const pengajuanData: any[] = [];
  const runningBal: Record<string, number> = {};

  const pushVerifiedSetoran = (id: string, dayOffset: number, santriId: string, nominal: number, metode: string, penyetor: string, ref: string) => {
    const tgl = isoDay(dayOffset);
    const ts = isoTime(dayOffset, 10);
    transaksiData.push({
      transaction_id: id,
      tanggal: tgl,
      santri_id: santriId,
      jenis_transaksi: 'SETORAN',
      kategori: 'Setoran Bulanan Wali',
      nominal,
      keterangan: `Penyetor: ${penyetor} — Uang saku bulanan`,
      metode,
      reference_number: ref,
      bukti_url: '',
      status: 'Terverifikasi',
      petugas_id: 'USR-002',
      created_at: ts,
      verified_by: 'USR-003',
      verified_at: ts,
    });
    runningBal[santriId] = (runningBal[santriId] || 0) + nominal;
    mutasiData.push({
      mutation_id: `MUT-${id}`,
      transaction_id: id,
      santri_id: santriId,
      tanggal: ts,
      tipe: 'SETORAN',
      saldo_masuk: nominal,
      saldo_keluar: 0,
      saldo_akhir: runningBal[santriId],
      keterangan: `Setoran terverifikasi (${metode}) — Penyetor: ${penyetor}`,
    });
  };

  const pushCompletedPencairan = (reqId: string, txId: string, dayOffset: number, santriId: string, nominal: number, keperluan: string) => {
    const tgl = isoDay(dayOffset);
    const ts = isoTime(dayOffset, 14);
    pengajuanData.push({
      request_id: reqId,
      santri_id: santriId,
      tanggal_pengajuan: isoTime(dayOffset - 1, 8),
      nominal,
      keperluan,
      status: 'Selesai',
      approved_by: 'USR-002',
      approved_at: isoTime(dayOffset, 9),
      completed_by: 'USR-004',
      completed_at: ts,
      transaction_id: txId,
    });
    transaksiData.push({
      transaction_id: txId,
      tanggal: tgl,
      santri_id: santriId,
      jenis_transaksi: 'PENCAIRAN',
      kategori: 'Kebutuhan Harian & Konsumsi',
      nominal,
      keterangan: `Pencairan [${reqId}]: ${keperluan}`,
      metode: 'Tunai',
      reference_number: reqId,
      bukti_url: '',
      status: 'Selesai',
      petugas_id: 'USR-004',
      created_at: ts,
      verified_by: 'USR-002',
      verified_at: isoTime(dayOffset, 9),
    });
    runningBal[santriId] = (runningBal[santriId] || 0) - nominal;
    mutasiData.push({
      mutation_id: `MUT-${txId}`,
      transaction_id: txId,
      santri_id: santriId,
      tanggal: ts,
      tipe: 'PENCAIRAN',
      saldo_masuk: 0,
      saldo_keluar: nominal,
      saldo_akhir: runningBal[santriId],
      keterangan: `Pencairan tunai (${reqId}): ${keperluan}`,
    });
  };

  // Multi-month history for rich charts & accurate ledgers
  pushVerifiedSetoran('STRX-2026-001', -95, 'STR-20260101-A01', 1200000, 'Transfer', 'H. Muhammad Ridwan', 'TRF-9001');
  pushVerifiedSetoran('STRX-2026-002', -90, 'STR-20260101-A02', 1000000, 'Transfer', 'Hj. Nurul Hidayah', 'TRF-9002');
  pushVerifiedSetoran('STRX-2026-003', -65, 'STR-20260101-A03', 850000, 'Tunai', 'Budi Santoso', 'KAS-9003');
  pushCompletedPencairan('REQ-2026-001', 'PCR-2026-001', -62, 'STR-20260101-A01', 150000, 'Pembelian kitab & alat tulis semester');
  pushVerifiedSetoran('STRX-2026-004', -35, 'STR-20260101-A04', 1500000, 'Transfer', 'Drs. Sulaiman Arif', 'TRF-9004');
  pushVerifiedSetoran('STRX-2026-005', -32, 'STR-20260101-A05', 750000, 'Tunai', 'Ustadz Abdullah Malik', 'KAS-9005');
  pushCompletedPencairan('REQ-2026-002', 'PCR-2026-002', -28, 'STR-20260101-A02', 200000, 'Kebutuhan harian & perlengkapan mandi');
  pushVerifiedSetoran('STRX-2026-006', -14, 'STR-20260101-A06', 1100000, 'Transfer', 'Ir. Hendra Kusuma', 'TRF-9006');
  pushVerifiedSetoran('STRX-2026-007', -10, 'STR-20260101-A07', 950000, 'Transfer', 'H. Syamsul Bahri', 'TRF-9007');
  pushVerifiedSetoran('STRX-2026-008', -4, 'STR-20260101-A01', 600000, 'Transfer', 'H. Muhammad Ridwan', 'TRF-9008');
  pushCompletedPencairan('REQ-2026-003', 'PCR-2026-003', -2, 'STR-20260101-A04', 175000, 'Iuran kegiatan muhadhoroh & konsumsi');
  pushCompletedPencairan('REQ-2026-004', 'PCR-2026-004', 0, 'STR-20260101-A01', 100000, 'Uang saku pekanan');

  // Pending deposit waiting verification
  transaksiData.push({
    transaction_id: 'STRX-2026-009',
    tanggal: isoDay(0),
    santri_id: 'STR-20260101-A03',
    jenis_transaksi: 'SETORAN',
    kategori: 'Setoran Bulanan Wali',
    nominal: 500000,
    keterangan: 'Penyetor: Budi Santoso — Transfer BSI an. Budi Santoso',
    metode: 'Transfer',
    reference_number: 'BSI-20261203-771',
    bukti_url: '',
    status: 'Menunggu verifikasi',
    petugas_id: 'USR-004',
    created_at: isoTime(0, 8),
    verified_by: '',
    verified_at: '',
  });

  // Pending & Approved withdrawal requests
  pengajuanData.push({
    request_id: 'REQ-2026-005',
    santri_id: 'STR-20260101-A01',
    tanggal_pengajuan: isoTime(0, 9),
    nominal: 120000,
    keperluan: 'Pembelian seragam olahraga & buku tulis',
    status: 'Menunggu persetujuan',
    approved_by: '',
    approved_at: '',
    completed_by: '',
    completed_at: '',
    transaction_id: '',
  });

  pengajuanData.push({
    request_id: 'REQ-2026-006',
    santri_id: 'STR-20260101-A02',
    tanggal_pengajuan: isoTime(-1, 15),
    nominal: 150000,
    keperluan: 'Biaya praktikum IPA & alat gambar',
    status: 'Disetujui',
    approved_by: 'USR-002',
    approved_at: isoTime(0, 8),
    completed_by: '',
    completed_at: '',
    transaction_id: '',
  });

  const logsData = [
    {
      log_id: 'LOG-001',
      user_id: 'USR-001',
      aktivitas: 'SETUP_DATABASE',
      modul: 'SISTEM',
      detail: 'Inisialisasi skema database SIMUS (8 tabel utama)',
      timestamp: isoTime(-120, 7),
      ip_address: '127.0.0.1',
    },
    {
      log_id: 'LOG-002',
      user_id: 'USR-003',
      aktivitas: 'VERIFIKASI_SETORAN',
      modul: 'SETORAN',
      detail: 'Memverifikasi setoran STRX-2026-008 sebesar Rp600000',
      timestamp: isoTime(-4, 11),
      ip_address: '127.0.0.1',
    },
    {
      log_id: 'LOG-003',
      user_id: 'USR-004',
      aktivitas: 'SELESAIKAN_PENCAIRAN',
      modul: 'PENCAIRAN',
      detail: 'Menyerahkan pencairan tunai REQ-2026-004 (Rp100000) -> PCR-2026-004',
      timestamp: isoTime(0, 14),
      ip_address: '127.0.0.1',
    },
  ];

  const pengaturanData = [
    { setting_key: 'nama_pondok', setting_value: 'Pondok Pesantren Darul Hikmah', description: 'Nama resmi lembaga pondok pesantren', updated_at: isoTime(-30) },
    { setting_key: 'alamat_pondok', setting_value: 'Jl. Pesantren Raya No. 45, Jawa Timur', description: 'Alamat resmi lembaga', updated_at: isoTime(-30) },
    { setting_key: 'nama_aplikasi', setting_value: 'SIMUS — Sistem Manajemen Uang Saku Santri', description: 'Judul aplikasi yang ditampilkan', updated_at: isoTime(-30) },
    { setting_key: 'logo_url', setting_value: '', description: 'URL atau Data URI logo pondok pesantren', updated_at: isoTime(-30) },
    { setting_key: 'tahun_ajaran', setting_value: '2025/2026', description: 'Tahun ajaran aktif', updated_at: isoTime(-30) },
    { setting_key: 'batas_pencairan_harian', setting_value: '250000', description: 'Batas maksimal pengajuan pencairan per transaksi (IDR)', updated_at: isoTime(-30) },
    { setting_key: 'wajib_persetujuan_pencairan', setting_value: 'true', description: 'Mengharuskan persetujuan admin sebelum pencairan kasir', updated_at: isoTime(-30) },
    { setting_key: 'notifikasi_transaksi', setting_value: 'true', description: 'Aktifkan notifikasi transaksi dan pengajuan', updated_at: isoTime(-30) },
    { setting_key: 'sosmed_instagram', setting_value: '', description: 'URL atau username Instagram resmi pondok', updated_at: isoTime(-30) },
    { setting_key: 'sosmed_tiktok', setting_value: '', description: 'URL atau username TikTok resmi pondok', updated_at: isoTime(-30) },
    { setting_key: 'sosmed_youtube', setting_value: '', description: 'URL channel YouTube resmi pondok', updated_at: isoTime(-30) },
    { setting_key: 'login_form_kicker', setting_value: '', description: 'Label kecil di atas judul form login', updated_at: isoTime(-30) },
    { setting_key: 'login_form_title', setting_value: '', description: 'Judul utama form halaman login', updated_at: isoTime(-30) },
    { setting_key: 'login_form_subtitle', setting_value: '', description: 'Deskripsi singkat pada form halaman login', updated_at: isoTime(-30) },
    { setting_key: 'login_hero_kicker', setting_value: '', description: 'Label kecil pada panel visual kanan halaman login', updated_at: isoTime(-30) },
    { setting_key: 'login_hero_title', setting_value: '', description: 'Headline utama panel visual kanan halaman login', updated_at: isoTime(-30) },
    { setting_key: 'login_hero_subtitle', setting_value: '', description: 'Deskripsi panel visual kanan halaman login', updated_at: isoTime(-30) },
  ];

  const kategoriData = [
    { category_id: 'KAT-001', category_name: 'Setoran Bulanan Wali', transaction_type: 'PEMASUKAN', status: 'Aktif' },
    { category_id: 'KAT-002', category_name: 'Setoran Tambahan', transaction_type: 'PEMASUKAN', status: 'Aktif' },
    { category_id: 'KAT-003', category_name: 'Kebutuhan Harian & Konsumsi', transaction_type: 'PENGELUARAN', status: 'Aktif' },
    { category_id: 'KAT-004', category_name: 'Buku & Alat Tulis', transaction_type: 'PENGELUARAN', status: 'Aktif' },
    { category_id: 'KAT-005', category_name: 'Kesehatan & Obat', transaction_type: 'PENGELUARAN', status: 'Aktif' },
    { category_id: 'KAT-006', category_name: 'Iuran Kegiatan Santri', transaction_type: 'PENGELUARAN', status: 'Aktif' },
    { category_id: 'KAT-007', category_name: 'Koreksi Audit Saldo', transaction_type: 'KOREKSI', status: 'Aktif' },
  ];

  return {
    USERS: usersData,
    SANTRI: santriData,
    TRANSAKSI: transaksiData,
    PENGAJUAN_PENCAIRAN: pengajuanData,
    MUTASI_SALDO: mutasiData,
    LOG_AKTIVITAS: logsData,
    PENGATURAN: pengaturanData,
    KATEGORI: kategoriData,
    REVOKED_TOKENS: {},
  };
}

function loadDb(): DbState {
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2));
    return seed;
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function saveDb(db: DbState): void {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function sanitizeFotoUrl(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^(javascript|vbscript):/i.test(val)) return '';
  if (/^data:/i.test(val)) {
    if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(val)) return '';
    if (val.length > 48000) {
      throw new Error('Ukuran foto terlalu besar. Gunakan foto yang lebih ringkas.');
    }
    return val;
  }
  if (/^https?:\/\//i.test(val) || val.startsWith('/')) {
    return val;
  }
  return '';
}

function sanitizeUser(u: any) {
  return {
    user_id: u.user_id,
    username: u.username,
    full_name: u.full_name,
    role: u.role,
    santri_id: u.santri_id || '',
    foto_url: sanitizeFotoUrl(u.foto_url),
    status: u.status,
    created_at: u.created_at,
    last_login: u.last_login || '',
  };
}

function requireRole(user: any, allowed: string[]) {
  if (!user || !allowed.includes(user.role)) {
    throw new Error('Akses ditolak: Anda tidak memiliki hak akses untuk tindakan ini.');
  }
}

function logAktivitas(db: DbState, userId: string, aktivitas: string, modul: string, detail: string, ip: string) {
  db.LOG_AKTIVITAS.push({
    log_id: generateID('LOG'),
    user_id: userId || 'SYSTEM',
    aktivitas,
    modul,
    detail,
    timestamp: new Date().toISOString(),
    ip_address: ip || '127.0.0.1',
  });
}

function calcBalance(db: DbState, santriId: string) {
  let masuk = 0;
  let keluar = 0;
  for (const m of db.MUTASI_SALDO) {
    if (m.santri_id === santriId) {
      masuk += Number(m.saldo_masuk || 0);
      keluar += Number(m.saldo_keluar || 0);
    }
  }
  return { santri_id: santriId, total_masuk: masuk, total_keluar: keluar, saldo_akhir: masuk - keluar };
}

function appendMutasi(db: DbState, params: { transaction_id: string; santri_id: string; tanggal: string; tipe: string; saldo_masuk: number; saldo_keluar: number; keterangan: string }) {
  const cur = calcBalance(db, params.santri_id);
  const nextSaldo = cur.saldo_akhir + params.saldo_masuk - params.saldo_keluar;
  if (nextSaldo < 0) {
    throw new Error('Operasi ditolak: saldo santri tidak boleh menjadi negatif.');
  }
  const mut = {
    mutation_id: generateID('MUT'),
    transaction_id: params.transaction_id,
    santri_id: params.santri_id,
    tanggal: params.tanggal,
    tipe: params.tipe,
    saldo_masuk: params.saldo_masuk,
    saldo_keluar: params.saldo_keluar,
    saldo_akhir: nextSaldo,
    keterangan: params.keterangan,
  };
  db.MUTASI_SALDO.push(mut);
  return mut;
}

function recalculateMutasiForSantri(db: DbState, santriIds: string[]): void {
  const idSet = new Set(santriIds);
  for (const sid of idSet) {
    const list = db.MUTASI_SALDO.filter((m) => m.santri_id === sid).sort((a, b) =>
      String(a.tanggal).localeCompare(String(b.tanggal))
    );
    let running = 0;
    for (const m of list) {
      running = running + Number(m.saldo_masuk || 0) - Number(m.saldo_keluar || 0);
      if (running < 0) {
        throw new Error(
          'Operasi ditolak: saldo santri akan menjadi negatif pada riwayat mutasi. Hapus transaksi pencairan terkait terlebih dahulu.'
        );
      }
      m.saldo_akhir = running;
    }
  }
}

function getSantriEnriched(db: DbState, user: any, filters: any = {}): any[] {
  let list = db.SANTRI.slice();
  if (user.role === 'SANTRI') {
    list = list.filter((s) => s.santri_id === user.santri_id);
  }
  list = list.filter((s) => {
    if (filters.kelas && s.kelas !== filters.kelas) return false;
    if (filters.kamar && s.kamar !== filters.kamar) return false;
    if (filters.status && s.status !== filters.status) return false;
    if (filters.search) {
      const q = String(filters.search).toLowerCase();
      if (!`${s.nama} ${s.nis} ${s.santri_id} ${s.nama_wali}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  return list.map((s) => {
    const bal = calcBalance(db, s.santri_id);
    return {
      ...s,
      tempat_lahir: s.tempat_lahir || '',
      tanggal_lahir: s.tanggal_lahir || '',
      alamat: s.alamat || '',
      foto_url: s.foto_url || '',
      saldo_terakhir: bal.saldo_akhir,
      total_masuk: bal.total_masuk,
      total_keluar: bal.total_keluar,
    };
  });
}

function getTransaksiEnriched(db: DbState, user: any, filters: any = {}): any[] {
  const santriMap = Object.fromEntries(db.SANTRI.map((s) => [s.santri_id, s]));
  const userMap = Object.fromEntries(db.USERS.map((u) => [u.user_id, u]));
  let list = db.TRANSAKSI.slice();
  if (user.role === 'SANTRI') {
    list = list.filter((t) => t.santri_id === user.santri_id);
  } else if (user.role === 'PETUGAS_KASIR') {
    list = list.filter((t) => t.petugas_id === user.user_id);
  }
  list = list.filter((t) => {
    if (filters.jenis_transaksi && t.jenis_transaksi !== filters.jenis_transaksi) return false;
    if (filters.status && t.status !== filters.status) return false;
    if (filters.santri_id && t.santri_id !== filters.santri_id) return false;
    const dIso = toISODate(t.tanggal);
    if (filters.start_date && dIso < toISODate(filters.start_date)) return false;
    if (filters.end_date && dIso > toISODate(filters.end_date)) return false;
    if (filters.search) {
      const q = String(filters.search).toLowerCase();
      const sName = santriMap[t.santri_id]?.nama || '';
      if (!`${t.transaction_id} ${sName} ${t.keterangan} ${t.reference_number}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return list.map((t) => ({
    ...t,
    nama_santri: santriMap[t.santri_id]?.nama || '-',
    nis: santriMap[t.santri_id]?.nis || '-',
    kelas: santriMap[t.santri_id]?.kelas || '-',
    petugas_nama: userMap[t.petugas_id]?.full_name || t.petugas_id || '-',
    verified_by_nama: userMap[t.verified_by]?.full_name || t.verified_by || '-',
  }));
}

function getPencairanEnriched(db: DbState, user: any, filters: any = {}): any[] {
  const santriMap = Object.fromEntries(db.SANTRI.map((s) => [s.santri_id, s]));
  const userMap = Object.fromEntries(db.USERS.map((u) => [u.user_id, u]));
  let list = db.PENGAJUAN_PENCAIRAN.slice();
  if (user.role === 'SANTRI') {
    list = list.filter((r) => r.santri_id === user.santri_id);
  }
  list = list.filter((r) => {
    if (filters.status && r.status !== filters.status) return false;
    if (filters.santri_id && r.santri_id !== filters.santri_id) return false;
    if (filters.search) {
      const q = String(filters.search).toLowerCase();
      const sName = santriMap[r.santri_id]?.nama || '';
      if (!`${r.request_id} ${sName} ${r.keperluan}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  list.sort((a, b) => String(b.tanggal_pengajuan).localeCompare(String(a.tanggal_pengajuan)));
  return list.map((r) => ({
    ...r,
    nama_santri: santriMap[r.santri_id]?.nama || '-',
    nis: santriMap[r.santri_id]?.nis || '-',
    kelas: santriMap[r.santri_id]?.kelas || '-',
    saldo_saat_ini: calcBalance(db, r.santri_id).saldo_akhir,
    approved_by_nama: userMap[r.approved_by]?.full_name || '',
    completed_by_nama: userMap[r.completed_by]?.full_name || '',
  }));
}

function getAuditReportData(db: DbState) {
  const userMap = Object.fromEntries(db.USERS.map((u) => [u.user_id, u]));
  const logs: any[] = db.LOG_AKTIVITAS.slice()
    .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
    .map((l) => ({
      ...l,
      actor_name: userMap[l.user_id]?.full_name || l.user_id,
      actor_role: userMap[l.user_id]?.role || '-',
    }));

  const rekonsiliasi = db.SANTRI.map((s) => {
    let txMasuk = 0;
    let txKeluar = 0;
    let txKoreksi = 0;
    for (const tx of db.TRANSAKSI) {
      if (tx.santri_id !== s.santri_id) continue;
      const nom = Number(tx.nominal || 0);
      if (tx.jenis_transaksi === 'SETORAN' && tx.status === 'Terverifikasi') txMasuk += nom;
      else if (tx.jenis_transaksi === 'PENCAIRAN' && tx.status === 'Selesai') txKeluar += nom;
      else if (tx.jenis_transaksi === 'KOREKSI' && tx.status === 'Selesai') txKoreksi += nom;
    }
    const bal = calcBalance(db, s.santri_id);
    const saldoBuku = txMasuk - txKeluar + txKoreksi;
    const selisih = saldoBuku - bal.saldo_akhir;
    return {
      santri_id: s.santri_id,
      nis: s.nis,
      nama: s.nama,
      saldo_buku_transaksi: saldoBuku,
      saldo_mutasi: bal.saldo_akhir,
      selisih,
      status_rekonsiliasi: selisih === 0 ? 'Cocok' : 'Selisih',
    };
  });

  const seen: Record<string, any> = {};
  const duplikat: any[] = [];
  for (const tx of db.TRANSAKSI) {
    if (tx.status === 'Ditolak') continue;
    const key = `${tx.santri_id}|${tx.jenis_transaksi}|${tx.nominal}|${toISODate(tx.tanggal)}`;
    if (seen[key]) {
      duplikat.push({
        original_id: seen[key].transaction_id,
        duplicate_id: tx.transaction_id,
        santri_id: tx.santri_id,
        jenis_transaksi: tx.jenis_transaksi,
        nominal: Number(tx.nominal),
        tanggal: tx.tanggal,
      });
    } else {
      seen[key] = tx;
    }
  }

  return {
    rekonsiliasi,
    total_selisih_kas: rekonsiliasi.reduce((a, b) => a + Math.abs(b.selisih), 0),
    duplikat_transaksi: duplikat,
    riwayat_koreksi: db.TRANSAKSI.filter((t) => t.jenis_transaksi === 'KOREKSI'),
    riwayat_persetujuan: logs.filter((l) => /VERIFIKASI|SETUJUI|TOLAK|SELESAIKAN/.test(l.aktivitas)).slice(0, 100),
    riwayat_perubahan: logs.filter((l) => /UBAH|UPDATE|KOREKSI/.test(l.aktivitas)).slice(0, 100),
  };
}

function handleGasAction(action: string, payload: any, ip: string): any {
  const db = loadDb();

  if (action === 'health') {
    return { status: 'ready', mode: 'local-sandbox' };
  }
  if (action === 'publicSettings') {
    return Object.fromEntries(db.PENGATURAN.map((s) => [s.setting_key, s.setting_value]));
  }
  if (action === 'login') {
    const username = String(payload.username || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const found = db.USERS.find((u) => String(u.username).toLowerCase() === username);
    if (!found || !verifyPassword(password, found.password_hash)) {
      throw new Error('Username atau password tidak valid.');
    }
    if (found.status !== 'Aktif') {
      throw new Error('Akun Anda tidak aktif. Hubungi Super Admin.');
    }
    found.last_login = new Date().toISOString();
    const token = createAuthToken(found, 12);
    logAktivitas(db, found.user_id, 'LOGIN', 'AUTH', `Login berhasil sebagai ${found.role}`, ip);
    saveDb(db);
    return { token, user: sanitizeUser(found) };
  }

  const token = String(payload.token || '');
  const decoded = verifyAuthToken(token, db);
  const currentUserRaw = db.USERS.find((u) => u.user_id === decoded.user_id);
  if (!currentUserRaw || currentUserRaw.status !== 'Aktif') {
    throw new Error('Akun pengguna tidak ditemukan atau nonaktif.');
  }
  const user = sanitizeUser(currentUserRaw);

  switch (action) {
    case 'logout': {
      db.REVOKED_TOKENS[decoded.jti] = decoded.exp;
      logAktivitas(db, user.user_id, 'LOGOUT', 'AUTH', 'Pengguna keluar dari sistem', ip);
      saveDb(db);
      return { logged_out: true };
    }
    case 'getCurrentUser':
      return user;

    case 'changePassword': {
      const oldPass = String(payload.old_password || '');
      const newPass = String(payload.new_password || '');
      if (!verifyPassword(oldPass, currentUserRaw.password_hash)) {
        throw new Error('Password lama tidak sesuai.');
      }
      currentUserRaw.password_hash = hashPassword(newPass);
      logAktivitas(db, user.user_id, 'UBAH_PASSWORD', 'AUTH', 'Pengguna mengubah password akun', ip);
      saveDb(db);
      return { updated: true };
    }

    case 'updateOwnProfile': {
      requireRole(user, VALID_ROLES);
      if (payload.full_name !== undefined) {
        const trimmedName = String(payload.full_name || '').trim();
        if (trimmedName.length < 2) {
          throw new Error('Nama lengkap minimal 2 karakter.');
        }
        currentUserRaw.full_name = trimmedName;
      }
      if (payload.foto_url !== undefined) {
        currentUserRaw.foto_url = sanitizeFotoUrl(payload.foto_url);
      }
      logAktivitas(db, user.user_id, 'UBAH_PROFIL', 'AUTH', 'Memperbarui profil dan foto akun', ip);
      saveDb(db);
      return sanitizeUser(currentUserRaw);
    }

    // SANTRI
    case 'getSantri':
      requireRole(user, VALID_ROLES);
      return getSantriEnriched(db, user, payload);

    case 'getSantriById': {
      requireRole(user, VALID_ROLES);
      if (user.role === 'SANTRI' && user.santri_id !== payload.santri_id) {
        throw new Error('Akses ditolak.');
      }
      const item = getSantriEnriched(db, user, {}).find((s) => s.santri_id === payload.santri_id);
      if (!item) throw new Error('Santri tidak ditemukan.');
      return item;
    }

    case 'createSantri': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
      const nis = String(payload.nis || '').trim();
      const nama = String(payload.nama || '').trim();
      if (!nis || !nama) throw new Error('NIS dan Nama lengkap santri wajib diisi.');
      if (db.SANTRI.some((s) => s.nis === nis)) throw new Error(`NIS ${nis} sudah terdaftar.`);
      const s = {
        santri_id: generateID('STR'),
        nis,
        nama,
        jenis_kelamin: payload.jenis_kelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
        kelas: String(payload.kelas || '').trim(),
        kamar: String(payload.kamar || '').trim(),
        nama_wali: String(payload.nama_wali || '').trim(),
        no_whatsapp: String(payload.no_whatsapp || '').trim(),
        tanggal_masuk: toISODate(payload.tanggal_masuk),
        status: payload.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        created_at: new Date().toISOString(),
        tempat_lahir: String(payload.tempat_lahir || '').trim(),
        tanggal_lahir: payload.tanggal_lahir ? toISODate(payload.tanggal_lahir) : '',
        alamat: String(payload.alamat || '').trim(),
        foto_url: String(payload.foto_url || '').trim(),
      };
      db.SANTRI.push(s);
      logAktivitas(db, user.user_id, 'TAMBAH_SANTRI', 'SANTRI', `Menambahkan santri ${nama} (${nis})`, ip);
      saveDb(db);
      return { ...s, saldo_terakhir: 0, total_masuk: 0, total_keluar: 0 };
    }

    case 'updateSantri': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
      const target = db.SANTRI.find((s) => s.santri_id === payload.santri_id);
      if (!target) throw new Error('Santri tidak ditemukan.');
      ['nis', 'nama', 'jenis_kelamin', 'kelas', 'kamar', 'nama_wali', 'no_whatsapp', 'status', 'tempat_lahir', 'alamat', 'foto_url'].forEach((k) => {
        if (payload[k] !== undefined) target[k] = String(payload[k]).trim();
      });
      if (payload.tanggal_masuk) target.tanggal_masuk = toISODate(payload.tanggal_masuk);
      if (payload.tanggal_lahir !== undefined) {
        target.tanggal_lahir = payload.tanggal_lahir ? toISODate(payload.tanggal_lahir) : '';
      }
      logAktivitas(db, user.user_id, 'UPDATE_SANTRI', 'SANTRI', `Memperbarui data santri ${target.nama}`, ip);
      saveDb(db);
      return getSantriEnriched(db, user, {}).find((s) => s.santri_id === target.santri_id);
    }

    case 'deactivateSantri': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
      const target = db.SANTRI.find((s) => s.santri_id === payload.santri_id);
      if (!target) throw new Error('Santri tidak ditemukan.');
      target.status = 'Nonaktif';
      logAktivitas(db, user.user_id, 'NONAKTIFKAN_SANTRI', 'SANTRI', `Menonaktifkan santri ${target.nama}`, ip);
      saveDb(db);
      return getSantriEnriched(db, user, {}).find((s) => s.santri_id === target.santri_id);
    }

    case 'deleteSantri': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
      const santriId = String(payload.santri_id || '');
      const force = payload.force === true || payload.force === 'true';
      const idx = db.SANTRI.findIndex((s) => s.santri_id === santriId);
      if (idx === -1) throw new Error('Santri tidak ditemukan.');

      const hasTx =
        db.TRANSAKSI.some((t) => t.santri_id === santriId) ||
        db.PENGAJUAN_PENCAIRAN.some((r) => r.santri_id === santriId) ||
        db.MUTASI_SALDO.some((m) => m.santri_id === santriId);
      if (!force && hasTx) {
        throw new Error(
          'Santri ini memiliki riwayat transaksi atau saldo. Konfirmasi penghapusan paksa untuk menghapus santri beserta seluruh saldo dan riwayat transaksinya.'
        );
      }

      if (force) {
        db.TRANSAKSI = db.TRANSAKSI.filter((t) => t.santri_id !== santriId);
        db.MUTASI_SALDO = db.MUTASI_SALDO.filter((m) => m.santri_id !== santriId);
        db.PENGAJUAN_PENCAIRAN = db.PENGAJUAN_PENCAIRAN.filter((r) => r.santri_id !== santriId);
        for (const u of db.USERS) {
          if (u.santri_id === santriId) {
            u.santri_id = '';
            u.status = 'Nonaktif';
          }
        }
      }

      const [removed] = db.SANTRI.splice(idx, 1);
      logAktivitas(
        db,
        user.user_id,
        force ? 'HAPUS_SANTRI_PAKSA' : 'HAPUS_SANTRI',
        'SANTRI',
        `Menghapus santri ${removed.nama}${force ? ' beserta seluruh saldo & riwayat transaksinya' : ''}`,
        ip
      );
      saveDb(db);
      return { deleted: true, santri_id: removed.santri_id, force };
    }

    case 'cleanupNonaktifSantri': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
      const nonaktifIds = new Set(db.SANTRI.filter((s) => s.status === 'Nonaktif').map((s) => s.santri_id));
      if (nonaktifIds.size === 0) {
        return { deleted_santri: 0, deleted_transaksi: 0, deleted_mutasi: 0 };
      }
      const prevTx = db.TRANSAKSI.length;
      const prevMut = db.MUTASI_SALDO.length;
      db.TRANSAKSI = db.TRANSAKSI.filter((t) => !nonaktifIds.has(t.santri_id));
      db.MUTASI_SALDO = db.MUTASI_SALDO.filter((m) => !nonaktifIds.has(m.santri_id));
      db.PENGAJUAN_PENCAIRAN = db.PENGAJUAN_PENCAIRAN.filter((r) => !nonaktifIds.has(r.santri_id));
      for (const u of db.USERS) {
        if (u.santri_id && nonaktifIds.has(u.santri_id)) {
          u.santri_id = '';
          u.status = 'Nonaktif';
        }
      }
      db.SANTRI = db.SANTRI.filter((s) => !nonaktifIds.has(s.santri_id));
      const deletedTx = prevTx - db.TRANSAKSI.length;
      const deletedMut = prevMut - db.MUTASI_SALDO.length;
      logAktivitas(
        db,
        user.user_id,
        'BERSIHKAN_SANTRI_NONAKTIF',
        'SANTRI',
        `Menghapus ${nonaktifIds.size} santri nonaktif beserta ${deletedTx} transaksi dan ${deletedMut} mutasi saldonya`,
        ip
      );
      saveDb(db);
      return { deleted_santri: nonaktifIds.size, deleted_transaksi: deletedTx, deleted_mutasi: deletedMut };
    }

    // SALDO
    case 'getSaldo': {
      requireRole(user, VALID_ROLES);
      const items = getSantriEnriched(db, user, {});
      return {
        summary: {
          total_saldo: items.reduce((a, b) => a + Number(b.saldo_terakhir || 0), 0),
          total_masuk: items.reduce((a, b) => a + Number(b.total_masuk || 0), 0),
          total_keluar: items.reduce((a, b) => a + Number(b.total_keluar || 0), 0),
          jumlah_santri: items.length,
        },
        items,
      };
    }

    case 'getSaldoBySantri': {
      requireRole(user, VALID_ROLES);
      if (user.role === 'SANTRI' && user.santri_id !== payload.santri_id) throw new Error('Akses ditolak.');
      const santri = getSantriEnriched(db, user, {}).find((s) => s.santri_id === payload.santri_id);
      if (!santri) throw new Error('Santri tidak ditemukan.');
      return {
        santri,
        balance: calcBalance(db, payload.santri_id),
        mutasi: db.MUTASI_SALDO.filter((m) => m.santri_id === payload.santri_id)
          .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))
          .map((m) => ({ ...m, nama_santri: santri.nama, nis: santri.nis })),
      };
    }

    case 'getMutasiSaldo': {
      requireRole(user, VALID_ROLES);
      const targetId = user.role === 'SANTRI' ? user.santri_id : payload.santri_id;
      const sMap = Object.fromEntries(db.SANTRI.map((s) => [s.santri_id, s]));
      return db.MUTASI_SALDO.filter((m) => (!targetId || m.santri_id === targetId) && (!payload.tipe || m.tipe === payload.tipe))
        .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))
        .map((m) => ({ ...m, nama_santri: sMap[m.santri_id]?.nama || '-', nis: sMap[m.santri_id]?.nis || '-' }));
    }

    case 'createKoreksiSaldo': {
      requireRole(user, ['SUPER_ADMIN', 'BENDAHARA']);
      const santri = db.SANTRI.find((s) => s.santri_id === payload.santri_id);
      if (!santri) throw new Error('Santri tidak ditemukan.');
      const nominal = parsePositiveNumber(payload.nominal, 'Nominal koreksi');
      const arah = payload.arah === 'KURANG' ? 'KURANG' : 'TAMBAH';
      const alasan = String(payload.alasan || '').trim();
      if (alasan.length < 5) throw new Error('Alasan koreksi minimal 5 karakter.');
      const bal = calcBalance(db, santri.santri_id);
      if (arah === 'KURANG' && bal.saldo_akhir < nominal) {
        throw new Error('Koreksi pengurangan melebihi saldo akhir santri.');
      }
      const txId = generateID('KOR');
      const nowIso = new Date().toISOString();
      const tx = {
        transaction_id: txId,
        tanggal: toISODate(payload.tanggal),
        santri_id: santri.santri_id,
        jenis_transaksi: 'KOREKSI',
        kategori: 'Koreksi Audit Saldo',
        nominal: arah === 'KURANG' ? -nominal : nominal,
        keterangan: `[KOREKSI] ${alasan}`,
        metode: 'Penyesuaian Internal',
        reference_number: payload.reference_number || txId,
        bukti_url: '',
        status: 'Selesai',
        petugas_id: user.user_id,
        created_at: nowIso,
        verified_by: user.user_id,
        verified_at: nowIso,
      };
      db.TRANSAKSI.push(tx);
      const mutasi = appendMutasi(db, {
        transaction_id: txId,
        santri_id: santri.santri_id,
        tanggal: nowIso,
        tipe: arah === 'KURANG' ? 'KOREKSI_KELUAR' : 'KOREKSI_MASUK',
        saldo_masuk: arah === 'TAMBAH' ? nominal : 0,
        saldo_keluar: arah === 'KURANG' ? nominal : 0,
        keterangan: `Koreksi saldo (${santri.nama}): ${alasan}`,
      });
      logAktivitas(db, user.user_id, 'KOREKSI_SALDO', 'SALDO', `Koreksi ${arah} Rp${nominal} untuk ${santri.nama}. Alasan: ${alasan}`, ip);
      saveDb(db);
      return { transaksi: tx, mutasi };
    }

    case 'resetSaldoSantri': {
      requireRole(user, ['SUPER_ADMIN', 'BENDAHARA']);
      const santriId = String(payload.santri_id || '').trim();
      const santri = db.SANTRI.find((s) => s.santri_id === santriId);
      if (!santri) throw new Error('Santri tidak ditemukan.');
      const alasan = String(payload.alasan || 'Reset saldo santri ke Rp 0').trim();

      const prevTx = db.TRANSAKSI.length;
      const prevMut = db.MUTASI_SALDO.length;
      const prevReq = db.PENGAJUAN_PENCAIRAN.length;
      db.TRANSAKSI = db.TRANSAKSI.filter((t) => t.santri_id !== santriId);
      db.MUTASI_SALDO = db.MUTASI_SALDO.filter((m) => m.santri_id !== santriId);
      db.PENGAJUAN_PENCAIRAN = db.PENGAJUAN_PENCAIRAN.filter((r) => r.santri_id !== santriId);

      const deletedTx = prevTx - db.TRANSAKSI.length;
      const deletedMut = prevMut - db.MUTASI_SALDO.length;
      const deletedReq = prevReq - db.PENGAJUAN_PENCAIRAN.length;

      logAktivitas(
        db,
        user.user_id,
        'RESET_SALDO_SANTRI',
        'SALDO',
        `Mereset saldo ${santri.nama} (${santri.nis}) ke Rp 0 (${deletedTx} transaksi, ${deletedMut} mutasi, ${deletedReq} pengajuan dihapus). Alasan: ${alasan}`,
        ip
      );
      saveDb(db);
      return { santri_id: santriId, deleted_transaksi: deletedTx, deleted_mutasi: deletedMut, deleted_pengajuan: deletedReq };
    }

    case 'resetDataKeuangan': {
      requireRole(user, ['SUPER_ADMIN']);
      const mode = String(payload.mode || '');
      const confirmText = String(payload.confirm_text || '').trim().toUpperCase();
      if (confirmText !== 'RESET') {
        throw new Error('Konfirmasi tidak valid. Ketik RESET untuk melanjutkan.');
      }

      if (mode === 'BULAN_INI' || mode === 'PERIODE') {
        const targetMonth = String(payload.bulan || toISODate(new Date()).substring(0, 7)).trim();
        if (!/^\d{4}-\d{2}$/.test(targetMonth)) {
          throw new Error('Format bulan tidak valid. Gunakan format YYYY-MM.');
        }

        const txIdsToDelete = new Set<string>();
        const affectedSantriIds = new Set<string>();
        for (const t of db.TRANSAKSI) {
          if (toISODate(t.tanggal).substring(0, 7) === targetMonth) {
            txIdsToDelete.add(t.transaction_id);
            if (t.santri_id) affectedSantriIds.add(t.santri_id);
          }
        }

        for (const sid of affectedSantriIds) {
          const list = db.MUTASI_SALDO.filter(
            (m) => m.santri_id === sid && !txIdsToDelete.has(m.transaction_id)
          ).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
          let running = 0;
          for (const m of list) {
            running = running + Number(m.saldo_masuk || 0) - Number(m.saldo_keluar || 0);
            if (running < 0) {
              throw new Error(
                `Penghapusan transaksi bulan ${targetMonth} ditolak karena akan membuat saldo salah satu santri menjadi negatif.`
              );
            }
          }
        }

        const prevMut = db.MUTASI_SALDO.length;
        const prevTx = db.TRANSAKSI.length;
        const prevReq = db.PENGAJUAN_PENCAIRAN.length;

        db.MUTASI_SALDO = db.MUTASI_SALDO.filter((m) => !txIdsToDelete.has(m.transaction_id));
        recalculateMutasiForSantri(db, Array.from(affectedSantriIds));
        db.TRANSAKSI = db.TRANSAKSI.filter((t) => !txIdsToDelete.has(t.transaction_id));
        db.PENGAJUAN_PENCAIRAN = db.PENGAJUAN_PENCAIRAN.filter(
          (r) => !(r.transaction_id && txIdsToDelete.has(r.transaction_id)) && toISODate(r.tanggal_pengajuan).substring(0, 7) !== targetMonth
        );

        const deletedMut = prevMut - db.MUTASI_SALDO.length;
        const deletedTx = prevTx - db.TRANSAKSI.length;
        const deletedReq = prevReq - db.PENGAJUAN_PENCAIRAN.length;

        logAktivitas(
          db,
          user.user_id,
          'RESET_PERIODE',
          'SALDO',
          `Menghapus transaksi & pemasukan periode ${targetMonth} (${deletedTx} transaksi, ${deletedMut} mutasi, ${deletedReq} pengajuan)`,
          ip
        );
        saveDb(db);
        return { mode, bulan: targetMonth, deleted_transaksi: deletedTx, deleted_mutasi: deletedMut, deleted_pengajuan: deletedReq };
      }

      if (mode === 'KEUANGAN_SAJA') {
        const deletedTx = db.TRANSAKSI.length;
        const deletedMut = db.MUTASI_SALDO.length;
        const deletedReq = db.PENGAJUAN_PENCAIRAN.length;
        db.TRANSAKSI = [];
        db.MUTASI_SALDO = [];
        db.PENGAJUAN_PENCAIRAN = [];
        db.LOG_AKTIVITAS = [];
        logAktivitas(
          db,
          user.user_id,
          'RESET_KEUANGAN_AWAL',
          'SISTEM',
          `Mengosongkan seluruh saldo & riwayat transaksi ke Rp 0 (${deletedTx} transaksi, ${deletedMut} mutasi, ${deletedReq} pengajuan dihapus)`,
          ip
        );
        saveDb(db);
        return { mode, deleted_transaksi: deletedTx, deleted_mutasi: deletedMut, deleted_pengajuan: deletedReq };
      }

      if (mode === 'TOTAL_MULAI_AWAL') {
        const deletedSantri = db.SANTRI.length;
        const deletedTx = db.TRANSAKSI.length;
        const deletedMut = db.MUTASI_SALDO.length;
        const deletedReq = db.PENGAJUAN_PENCAIRAN.length;
        db.SANTRI = [];
        db.TRANSAKSI = [];
        db.MUTASI_SALDO = [];
        db.PENGAJUAN_PENCAIRAN = [];
        db.LOG_AKTIVITAS = [];
        for (const u of db.USERS) {
          if (u.santri_id) u.santri_id = '';
        }
        logAktivitas(
          db,
          user.user_id,
          'RESET_SISTEM_AWAL',
          'SISTEM',
          `Reset total dari awal (${deletedSantri} santri, ${deletedTx} transaksi, ${deletedMut} mutasi, ${deletedReq} pengajuan dihapus)`,
          ip
        );
        saveDb(db);
        return { mode, deleted_santri: deletedSantri, deleted_transaksi: deletedTx, deleted_mutasi: deletedMut, deleted_pengajuan: deletedReq };
      }

      throw new Error('Mode reset tidak dikenali.');
    }

    // SETORAN & TRANSAKSI
    case 'createSetoran': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR']);
      const santri = db.SANTRI.find((s) => s.santri_id === payload.santri_id);
      if (!santri) throw new Error('Santri tidak ditemukan.');
      if (santri.status !== 'Aktif') throw new Error('Tidak dapat mencatat setoran untuk santri nonaktif.');
      const nominal = parsePositiveNumber(payload.nominal, 'Nominal setoran');
      const namaPenyetor = String(payload.nama_penyetor || '').trim();
      if (!namaPenyetor) throw new Error('Nama penyetor wajib diisi.');
      const metode = payload.metode === 'Transfer' ? 'Transfer' : 'Tunai';
      const refKey = String(payload.idempotency_key || payload.reference_number || '').trim();
      if (refKey && db.TRANSAKSI.some((t) => t.reference_number === refKey && t.status !== 'Ditolak')) {
        throw new Error(`Nomor referensi "${refKey}" sudah tercatat (proteksi transaksi ganda).`);
      }
      const txId = generateID('STRX');
      const tx = {
        transaction_id: txId,
        tanggal: toISODate(payload.tanggal),
        santri_id: santri.santri_id,
        jenis_transaksi: 'SETORAN',
        kategori: String(payload.kategori || 'Setoran Bulanan Wali'),
        nominal,
        keterangan: `Penyetor: ${namaPenyetor}${payload.keterangan ? ` — ${payload.keterangan}` : ''}`,
        metode,
        reference_number: refKey || txId,
        bukti_url: String(payload.bukti_url || ''),
        status: 'Menunggu verifikasi',
        petugas_id: user.user_id,
        created_at: new Date().toISOString(),
        verified_by: '',
        verified_at: '',
      };
      db.TRANSAKSI.push(tx);
      logAktivitas(db, user.user_id, 'CATAT_SETORAN', 'SETORAN', `Input setoran ${metode} Rp${nominal} untuk ${santri.nama}`, ip);
      saveDb(db);
      return tx;
    }

    case 'verifySetoran': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
      const tx = db.TRANSAKSI.find((t) => t.transaction_id === payload.transaction_id);
      if (!tx) throw new Error('Transaksi tidak ditemukan.');
      if (tx.status !== 'Menunggu verifikasi') throw new Error('Setoran sudah diproses sebelumnya.');
      const nowIso = new Date().toISOString();
      tx.status = 'Terverifikasi';
      tx.verified_by = user.user_id;
      tx.verified_at = nowIso;
      if (!db.MUTASI_SALDO.some((m) => m.transaction_id === tx.transaction_id)) {
        appendMutasi(db, {
          transaction_id: tx.transaction_id,
          santri_id: tx.santri_id,
          tanggal: nowIso,
          tipe: 'SETORAN',
          saldo_masuk: Number(tx.nominal),
          saldo_keluar: 0,
          keterangan: `Setoran terverifikasi (${tx.metode}) — ${tx.keterangan}`,
        });
      }
      logAktivitas(db, user.user_id, 'VERIFIKASI_SETORAN', 'SETORAN', `Memverifikasi setoran ${tx.transaction_id} sebesar Rp${tx.nominal}`, ip);
      saveDb(db);
      return tx;
    }

    case 'rejectSetoran': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
      const tx = db.TRANSAKSI.find((t) => t.transaction_id === payload.transaction_id);
      if (!tx) throw new Error('Transaksi tidak ditemukan.');
      if (tx.status !== 'Menunggu verifikasi') throw new Error('Setoran sudah diproses sebelumnya.');
      const alasan = String(payload.alasan || 'Tidak lolos verifikasi').trim();
      tx.status = 'Ditolak';
      tx.keterangan = `${tx.keterangan} | Ditolak: ${alasan}`;
      tx.verified_by = user.user_id;
      tx.verified_at = new Date().toISOString();
      logAktivitas(db, user.user_id, 'TOLAK_SETORAN', 'SETORAN', `Menolak setoran ${tx.transaction_id}: ${alasan}`, ip);
      saveDb(db);
      return tx;
    }

    case 'getTransaksi':
      requireRole(user, VALID_ROLES);
      return getTransaksiEnriched(db, user, payload);

    case 'getTransaksiById': {
      requireRole(user, VALID_ROLES);
      const tx = getTransaksiEnriched(db, user, {}).find((t) => t.transaction_id === payload.transaction_id);
      if (!tx) throw new Error('Transaksi tidak ditemukan.');
      return tx;
    }

    case 'deleteTransaksi': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
      const txId = String(payload.transaction_id || '').trim();
      const txIdx = db.TRANSAKSI.findIndex((t) => t.transaction_id === txId);
      if (txIdx === -1) throw new Error('Transaksi tidak ditemukan.');
      const tx = db.TRANSAKSI[txIdx];

      const remainingMut = db.MUTASI_SALDO.filter(
        (m) => m.transaction_id !== txId && m.santri_id === tx.santri_id
      ).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
      let running = 0;
      for (const m of remainingMut) {
        running = running + Number(m.saldo_masuk || 0) - Number(m.saldo_keluar || 0);
        if (running < 0) {
          throw new Error(
            'Tidak dapat menghapus setoran ini karena saldo santri setelah pencairan akan menjadi negatif. Hapus transaksi pencairan terkait terlebih dahulu.'
          );
        }
      }

      db.MUTASI_SALDO = db.MUTASI_SALDO.filter((m) => m.transaction_id !== txId);
      recalculateMutasiForSantri(db, [tx.santri_id]);
      db.PENGAJUAN_PENCAIRAN = db.PENGAJUAN_PENCAIRAN.filter((r) => r.transaction_id !== txId);
      db.TRANSAKSI.splice(txIdx, 1);

      logAktivitas(
        db,
        user.user_id,
        'HAPUS_TRANSAKSI',
        'TRANSAKSI',
        `Menghapus transaksi ${txId} (${tx.jenis_transaksi} Rp${tx.nominal})`,
        ip
      );
      saveDb(db);
      return { deleted: true, transaction_id: txId };
    }

    // PENCAIRAN
    case 'getPencairan':
      requireRole(user, VALID_ROLES);
      return getPencairanEnriched(db, user, payload);

    case 'createPencairan': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR', 'SANTRI']);
      const santriId = user.role === 'SANTRI' ? user.santri_id : String(payload.santri_id || '');
      const santri = db.SANTRI.find((s) => s.santri_id === santriId);
      if (!santri) throw new Error('Santri tidak ditemukan.');
      if (santri.status !== 'Aktif') throw new Error('Santri nonaktif tidak dapat mengajukan pencairan.');
      const nominal = parsePositiveNumber(payload.nominal, 'Nominal pencairan');
      const keperluan = String(payload.keperluan || '').trim();
      if (!keperluan) throw new Error('Keperluan pencairan wajib diisi.');
      const batas = Number(db.PENGATURAN.find((s) => s.setting_key === 'batas_pencairan_harian')?.setting_value || 250000);
      if (batas > 0 && nominal > batas && user.role === 'SANTRI') {
        throw new Error(`Nominal melebihi batas pengajuan santri sebesar Rp${batas.toLocaleString('id-ID')}.`);
      }
      const bal = calcBalance(db, santriId);
      if (nominal > bal.saldo_akhir) {
        throw new Error(`Saldo santri tidak mencukupi. Saldo tersedia: Rp${bal.saldo_akhir.toLocaleString('id-ID')}.`);
      }
      const todayIso = toISODate(new Date());
      const dup = db.PENGAJUAN_PENCAIRAN.some(
        (r) =>
          r.santri_id === santriId &&
          Number(r.nominal) === nominal &&
          r.keperluan === keperluan &&
          toISODate(r.tanggal_pengajuan) === todayIso &&
          (r.status === 'Menunggu persetujuan' || r.status === 'Disetujui')
      );
      if (dup) throw new Error('Pengajuan serupa masih dalam proses (proteksi pengajuan ganda).');
      const req = {
        request_id: generateID('REQ'),
        santri_id: santriId,
        tanggal_pengajuan: new Date().toISOString(),
        nominal,
        keperluan,
        status: 'Menunggu persetujuan',
        approved_by: '',
        approved_at: '',
        completed_by: '',
        completed_at: '',
        transaction_id: '',
      };
      db.PENGAJUAN_PENCAIRAN.push(req);
      logAktivitas(db, user.user_id, 'AJUKAN_PENCAIRAN', 'PENCAIRAN', `Pengajuan pencairan Rp${nominal} untuk ${santri.nama}`, ip);
      saveDb(db);
      return req;
    }

    case 'approvePencairan': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
      const req = db.PENGAJUAN_PENCAIRAN.find((r) => r.request_id === payload.request_id);
      if (!req) throw new Error('Pengajuan tidak ditemukan.');
      if (req.status !== 'Menunggu persetujuan') throw new Error(`Pengajuan sudah berstatus ${req.status}.`);
      const bal = calcBalance(db, req.santri_id);
      if (Number(req.nominal) > bal.saldo_akhir) {
        throw new Error('Saldo santri saat ini tidak mencukupi untuk menyetujui pengajuan ini.');
      }
      req.status = 'Disetujui';
      req.approved_by = user.user_id;
      req.approved_at = new Date().toISOString();
      logAktivitas(db, user.user_id, 'SETUJUI_PENCAIRAN', 'PENCAIRAN', `Menyetujui pengajuan ${req.request_id} sebesar Rp${req.nominal}`, ip);
      saveDb(db);
      return req;
    }

    case 'rejectPencairan': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA']);
      const req = db.PENGAJUAN_PENCAIRAN.find((r) => r.request_id === payload.request_id);
      if (!req) throw new Error('Pengajuan tidak ditemukan.');
      if (req.status === 'Selesai' || req.status === 'Ditolak') throw new Error('Pengajuan tidak dapat diubah.');
      const alasan = String(payload.alasan || 'Pengajuan ditolak').trim();
      req.status = 'Ditolak';
      req.keperluan = `${req.keperluan} | Ditolak: ${alasan}`;
      req.approved_by = user.user_id;
      req.approved_at = new Date().toISOString();
      logAktivitas(db, user.user_id, 'TOLAK_PENCAIRAN', 'PENCAIRAN', `Menolak pengajuan ${req.request_id}: ${alasan}`, ip);
      saveDb(db);
      return req;
    }

    case 'completePencairan': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR']);
      const req = db.PENGAJUAN_PENCAIRAN.find((r) => r.request_id === payload.request_id);
      if (!req) throw new Error('Pengajuan tidak ditemukan.');
      if (req.status === 'Selesai' || req.transaction_id) {
        throw new Error('Pencairan sudah diselesaikan sebelumnya (proteksi transaksi ganda).');
      }
      if (req.status !== 'Disetujui') {
        throw new Error('Pencairan hanya dapat diproses kasir setelah Disetujui.');
      }
      const nominal = Number(req.nominal);
      const bal = calcBalance(db, req.santri_id);
      if (nominal > bal.saldo_akhir) {
        throw new Error('Saldo santri tidak mencukupi.');
      }
      const txId = generateID('PCR');
      const nowIso = new Date().toISOString();
      const tx = {
        transaction_id: txId,
        tanggal: toISODate(new Date()),
        santri_id: req.santri_id,
        jenis_transaksi: 'PENCAIRAN',
        kategori: String(payload.kategori || 'Kebutuhan Harian & Konsumsi'),
        nominal,
        keterangan: `Pencairan [${req.request_id}]: ${req.keperluan}`,
        metode: 'Tunai',
        reference_number: req.request_id,
        bukti_url: String(payload.bukti_url || ''),
        status: 'Selesai',
        petugas_id: user.user_id,
        created_at: nowIso,
        verified_by: req.approved_by || user.user_id,
        verified_at: req.approved_at || nowIso,
      };
      db.TRANSAKSI.push(tx);
      appendMutasi(db, {
        transaction_id: txId,
        santri_id: req.santri_id,
        tanggal: nowIso,
        tipe: 'PENCAIRAN',
        saldo_masuk: 0,
        saldo_keluar: nominal,
        keterangan: `Pencairan tunai (${req.request_id}): ${req.keperluan}`,
      });
      req.status = 'Selesai';
      req.completed_by = user.user_id;
      req.completed_at = nowIso;
      req.transaction_id = txId;
      logAktivitas(db, user.user_id, 'SELESAIKAN_PENCAIRAN', 'PENCAIRAN', `Menyerahkan pencairan tunai ${req.request_id} (Rp${nominal}) -> ${txId}`, ip);
      saveDb(db);
      return { request: req, transaksi: tx };
    }

    // DASHBOARD & LAPORAN
    case 'getDashboard': {
      requireRole(user, VALID_ROLES);
      const santriList = getSantriEnriched(db, user, {});
      const txList = getTransaksiEnriched(db, user, {});
      const reqList = getPencairanEnriched(db, user, {});
      const todayIso = toISODate(new Date());
      const thisMonth = todayIso.substring(0, 7);

      const buckets: Record<string, { bulan: string; ym: string; pemasukan: number; pengeluaran: number; jumlah_transaksi: number }> = {};
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      for (let m = 5; m >= 0; m--) {
        const dt = new Date();
        dt.setDate(1);
        dt.setMonth(dt.getMonth() - m);
        const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        buckets[ym] = { bulan: `${monthNames[dt.getMonth()]} ${dt.getFullYear()}`, ym, pemasukan: 0, pengeluaran: 0, jumlah_transaksi: 0 };
      }

      let pemasukanBulanIni = 0;
      let pengeluaranBulanIni = 0;
      let transaksiHariIni = 0;

      for (const tx of txList) {
        const dIso = toISODate(tx.tanggal);
        const ym = dIso.substring(0, 7);
        const nom = Number(tx.nominal || 0);
        if (dIso === todayIso) transaksiHariIni += 1;
        if (tx.jenis_transaksi === 'SETORAN' && tx.status === 'Terverifikasi') {
          if (ym === thisMonth) pemasukanBulanIni += nom;
          if (buckets[ym]) {
            buckets[ym].pemasukan += nom;
            buckets[ym].jumlah_transaksi += 1;
          }
        } else if (tx.jenis_transaksi === 'PENCAIRAN' && tx.status === 'Selesai') {
          if (ym === thisMonth) pengeluaranBulanIni += nom;
          if (buckets[ym]) {
            buckets[ym].pengeluaran += nom;
            buckets[ym].jumlah_transaksi += 1;
          }
        }
      }

      return {
        kpi: {
          total_saldo: santriList.reduce((a, b) => a + Number(b.saldo_terakhir || 0), 0),
          santri_aktif: santriList.filter((s) => s.status === 'Aktif').length,
          pemasukan_bulan_ini: pemasukanBulanIni,
          pengeluaran_bulan_ini: pengeluaranBulanIni,
          transaksi_hari_ini: transaksiHariIni,
          menunggu_persetujuan: reqList.filter((r) => r.status === 'Menunggu persetujuan').length,
        },
        chart_bulanan: Object.values(buckets),
        transaksi_terbaru: txList.slice(0, 8),
        pengajuan_terbaru: reqList.slice(0, 6),
      };
    }

    case 'getLaporanHarian': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PENGAWAS']);
      const targetDate = toISODate(payload.tanggal);
      const txs = getTransaksiEnriched(db, user, { start_date: targetDate, end_date: targetDate });
      const pemasukan = txs.filter((t) => t.jenis_transaksi === 'SETORAN' && t.status === 'Terverifikasi');
      const pengeluaran = txs.filter((t) => t.jenis_transaksi === 'PENCAIRAN' && t.status === 'Selesai');
      const tertunda = txs.filter((t) => t.status === 'Menunggu verifikasi');
      return {
        tanggal: targetDate,
        total_pemasukan: pemasukan.reduce((a, b) => a + Number(b.nominal), 0),
        total_pengeluaran: pengeluaran.reduce((a, b) => a + Number(b.nominal), 0),
        pemasukan,
        pengeluaran,
        tertunda,
        semua_transaksi: txs,
      };
    }

    case 'getLaporanBulanan': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PENGAWAS']);
      const bulan = String(payload.bulan || toISODate(new Date()).substring(0, 7));
      const tahun = String(payload.tahun || bulan.substring(0, 4));
      const all = getTransaksiEnriched(db, user, {});
      const bulanan = all.filter((t) => toISODate(t.tanggal).substring(0, 7) === bulan);
      const tahunan = all.filter((t) => toISODate(t.tanggal).substring(0, 4) === tahun);
      const sumBy = (arr: any[], jenis: string, status: string) =>
        arr.filter((t) => t.jenis_transaksi === jenis && t.status === status).reduce((a, b) => a + Number(b.nominal), 0);

      const petugasMap: Record<string, any> = {};
      for (const t of bulanan) {
        const key = t.petugas_id || 'SYSTEM';
        if (!petugasMap[key]) {
          petugasMap[key] = { petugas_id: key, petugas_nama: t.petugas_nama || key, jumlah: 0, total_setoran: 0, total_pencairan: 0 };
        }
        petugasMap[key].jumlah += 1;
        if (t.jenis_transaksi === 'SETORAN' && t.status === 'Terverifikasi') petugasMap[key].total_setoran += Number(t.nominal);
        if (t.jenis_transaksi === 'PENCAIRAN' && t.status === 'Selesai') petugasMap[key].total_pencairan += Number(t.nominal);
      }

      return {
        bulan,
        tahun,
        ringkasan_bulanan: {
          total_pemasukan: sumBy(bulanan, 'SETORAN', 'Terverifikasi'),
          total_pengeluaran: sumBy(bulanan, 'PENCAIRAN', 'Selesai'),
          jumlah_transaksi: bulanan.length,
        },
        ringkasan_tahunan: {
          total_pemasukan: sumBy(tahunan, 'SETORAN', 'Terverifikasi'),
          total_pengeluaran: sumBy(tahunan, 'PENCAIRAN', 'Selesai'),
          jumlah_transaksi: tahunan.length,
        },
        transaksi_bulanan: bulanan,
        rekap_petugas: Object.values(petugasMap),
      };
    }

    case 'getLaporanSantri': {
      requireRole(user, VALID_ROLES);
      const daftar_saldo = getSantriEnriched(db, user, payload);
      let detail_santri = null;
      if (payload.santri_id) {
        const santri = daftar_saldo.find((s) => s.santri_id === payload.santri_id);
        if (santri) {
          detail_santri = {
            santri,
            transaksi: getTransaksiEnriched(db, user, { santri_id: santri.santri_id }),
            mutasi: db.MUTASI_SALDO.filter((m) => m.santri_id === santri.santri_id).sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal))),
          };
        }
      }
      return { daftar_saldo, detail_santri };
    }

    case 'getLaporanRekonsiliasi':
    case 'getAuditReport':
      requireRole(user, ['SUPER_ADMIN', 'PENGAWAS', 'BENDAHARA']);
      return getAuditReportData(db);

    case 'getActivityLogs': {
      requireRole(user, ['SUPER_ADMIN', 'PENGAWAS', 'BENDAHARA']);
      const uMap = Object.fromEntries(db.USERS.map((u) => [u.user_id, u]));
      return db.LOG_AKTIVITAS.filter((item) => {
        if (payload.modul && item.modul !== payload.modul) return false;
        if (payload.user_id && item.user_id !== payload.user_id) return false;
        if (payload.search) {
          const q = String(payload.search).toLowerCase();
          const actorName = uMap[item.user_id]?.full_name || '';
          if (!`${item.aktivitas} ${item.detail} ${item.modul} ${actorName}`.toLowerCase().includes(q)) return false;
        }
        return true;
      })
        .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
        .map((item) => ({
          ...item,
          actor_name: uMap[item.user_id]?.full_name || item.user_id,
          actor_role: uMap[item.user_id]?.role || '-',
        }));
    }

    // PENGGUNA
    case 'getUsers':
      requireRole(user, ['SUPER_ADMIN']);
      return db.USERS.map(sanitizeUser);

    case 'createUser': {
      requireRole(user, ['SUPER_ADMIN']);
      const username = String(payload.username || '').trim().toLowerCase();
      const fullName = String(payload.full_name || '').trim();
      const role = String(payload.role || '').trim();
      const santriId = String(payload.santri_id || '').trim();
      if (!username || !fullName || !VALID_ROLES.includes(role)) {
        throw new Error('Data pengguna tidak lengkap atau role tidak valid.');
      }
      if (role === 'SANTRI' && !santriId) throw new Error('Akun SANTRI wajib terhubung ke data santri.');
      if (db.USERS.some((u) => String(u.username).toLowerCase() === username)) {
        throw new Error(`Username "${username}" sudah digunakan.`);
      }
      const nu = {
        user_id: generateID('USR'),
        username,
        password_hash: hashPassword(String(payload.password || '')),
        full_name: fullName,
        role,
        santri_id: role === 'SANTRI' ? santriId : '',
        foto_url: sanitizeFotoUrl(payload.foto_url),
        status: 'Aktif',
        created_at: new Date().toISOString(),
        last_login: '',
      };
      db.USERS.push(nu);
      logAktivitas(db, user.user_id, 'TAMBAH_USER', 'PENGGUNA', `Membuat akun ${username} (${role})`, ip);
      saveDb(db);
      return sanitizeUser(nu);
    }

    case 'updateUser': {
      requireRole(user, ['SUPER_ADMIN']);
      const target = db.USERS.find((u) => u.user_id === payload.user_id);
      if (!target) throw new Error('Pengguna tidak ditemukan.');
      if (payload.full_name) target.full_name = String(payload.full_name).trim();
      if (payload.role && VALID_ROLES.includes(payload.role)) target.role = payload.role;
      if (payload.santri_id !== undefined) target.santri_id = String(payload.santri_id || '');
      if (payload.status === 'Aktif' || payload.status === 'Nonaktif') target.status = payload.status;
      if (payload.foto_url !== undefined) target.foto_url = sanitizeFotoUrl(payload.foto_url);
      if (payload.password && String(payload.password).length >= 6) {
        target.password_hash = hashPassword(String(payload.password));
      }
      logAktivitas(db, user.user_id, 'UBAH_USER', 'PENGGUNA', `Memperbarui akun ${target.username}`, ip);
      saveDb(db);
      return sanitizeUser(target);
    }

    case 'deactivateUser': {
      requireRole(user, ['SUPER_ADMIN']);
      if (payload.user_id === user.user_id) throw new Error('Tidak dapat menonaktifkan akun yang sedang aktif.');
      const target = db.USERS.find((u) => u.user_id === payload.user_id);
      if (!target) throw new Error('Pengguna tidak ditemukan.');
      target.status = 'Nonaktif';
      logAktivitas(db, user.user_id, 'NONAKTIFKAN_USER', 'PENGGUNA', `Menonaktifkan akun ${target.username}`, ip);
      saveDb(db);
      return sanitizeUser(target);
    }

    // PENGATURAN & KATEGORI
    case 'getPengaturan':
      return {
        items: db.PENGATURAN,
        map: Object.fromEntries(db.PENGATURAN.map((s) => [s.setting_key, s.setting_value])),
      };

    case 'updatePengaturan': {
      requireRole(user, ['SUPER_ADMIN']);
      const updates = payload.settings || {};
      const nowIso = new Date().toISOString();
      for (const [key, val] of Object.entries(updates)) {
        const found = db.PENGATURAN.find((s) => s.setting_key === key);
        if (found) {
          found.setting_value = String(val);
          found.updated_at = nowIso;
        } else {
          db.PENGATURAN.push({ setting_key: key, setting_value: String(val), description: '', updated_at: nowIso });
        }
      }
      logAktivitas(db, user.user_id, 'UPDATE_PENGATURAN', 'PENGATURAN', 'Memperbarui konfigurasi aplikasi', ip);
      saveDb(db);
      return {
        items: db.PENGATURAN,
        map: Object.fromEntries(db.PENGATURAN.map((s) => [s.setting_key, s.setting_value])),
      };
    }

    case 'getKategori':
      return db.KATEGORI;

    case 'saveKategori': {
      requireRole(user, ['SUPER_ADMIN', 'ADMIN_KEUANGAN']);
      const name = String(payload.category_name || '').trim();
      if (!name) throw new Error('Nama kategori wajib diisi.');
      if (payload.category_id) {
        const found = db.KATEGORI.find((c) => c.category_id === payload.category_id);
        if (found) {
          found.category_name = name;
          found.transaction_type = payload.transaction_type || found.transaction_type;
          found.status = payload.status || found.status;
        }
      } else {
        db.KATEGORI.push({
          category_id: generateID('KAT'),
          category_name: name,
          transaction_type: payload.transaction_type || 'PENGELUARAN',
          status: payload.status || 'Aktif',
        });
      }
      saveDb(db);
      return db.KATEGORI;
    }

    case 'backupDatabase': {
      requireRole(user, ['SUPER_ADMIN', 'BENDAHARA']);
      logAktivitas(db, user.user_id, 'BACKUP_DATABASE', 'PENGATURAN', 'Mengunduh cadangan seluruh data sistem', ip);
      saveDb(db);
      return {
        exported_at: new Date().toISOString(),
        tables: {
          USERS: db.USERS.map(sanitizeUser),
          SANTRI: db.SANTRI,
          TRANSAKSI: db.TRANSAKSI,
          PENGAJUAN_PENCAIRAN: db.PENGAJUAN_PENCAIRAN,
          MUTASI_SALDO: db.MUTASI_SALDO,
          LOG_AKTIVITAS: db.LOG_AKTIVITAS,
          PENGATURAN: db.PENGATURAN,
          KATEGORI: db.KATEGORI,
        },
      };
    }

    default:
      throw new Error(`Endpoint action "${action}" tidak dikenali.`);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(express.text({ limit: '10mb', type: 'text/plain' }));

  const handleApi = async (req: express.Request, res: express.Response) => {
    try {
      const rawBody =
        typeof req.body === 'string' && req.body.trim()
          ? JSON.parse(req.body)
          : req.body && typeof req.body === 'object'
            ? req.body
            : {};
      const payload = { ...req.query, ...rawBody };
      const action = String(payload.action || 'health');
      const ip = req.ip || '127.0.0.1';
      const data = await withLock(() => handleGasAction(action, payload, ip));
      res.json({
        success: true,
        message: 'Berhasil.',
        data,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(200).json({
        success: false,
        message: err?.message || 'Terjadi kesalahan pada server.',
        data: null,
        timestamp: new Date().toISOString(),
      });
    }
  };

  app.get('/api/gas', handleApi);
  app.post('/api/gas', handleApi);

  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIMUS dev server berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer();
