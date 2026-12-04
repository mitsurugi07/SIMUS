export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN_KEUANGAN'
  | 'BENDAHARA'
  | 'PETUGAS_KASIR'
  | 'PENGAWAS'
  | 'SANTRI';

export interface User {
  user_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  santri_id: string;
  foto_url?: string;
  status: 'Aktif' | 'Nonaktif';
  created_at: string;
  last_login: string;
}

export interface Santri {
  santri_id: string;
  nis: string;
  nama: string;
  jenis_kelamin: 'Laki-laki' | 'Perempuan';
  kelas: string;
  kamar: string;
  nama_wali: string;
  no_whatsapp: string;
  tanggal_masuk: string;
  status: 'Aktif' | 'Nonaktif';
  created_at: string;
  tempat_lahir?: string;
  tanggal_lahir?: string;
  alamat?: string;
  foto_url?: string;
  saldo_terakhir: number;
  total_masuk?: number;
  total_keluar?: number;
}

export type JenisTransaksi = 'SETORAN' | 'PENCAIRAN' | 'KOREKSI';

export type StatusTransaksi =
  | 'Menunggu verifikasi'
  | 'Terverifikasi'
  | 'Ditolak'
  | 'Selesai';

export interface Transaksi {
  transaction_id: string;
  tanggal: string;
  santri_id: string;
  jenis_transaksi: JenisTransaksi;
  kategori: string;
  nominal: number;
  keterangan: string;
  metode: string;
  reference_number: string;
  bukti_url: string;
  status: StatusTransaksi;
  petugas_id: string;
  created_at: string;
  verified_by: string;
  verified_at: string;
  nama_santri?: string;
  nis?: string;
  kelas?: string;
  petugas_nama?: string;
  verified_by_nama?: string;
}

export type StatusPencairan =
  | 'Menunggu persetujuan'
  | 'Disetujui'
  | 'Ditolak'
  | 'Selesai';

export interface PengajuanPencairan {
  request_id: string;
  santri_id: string;
  tanggal_pengajuan: string;
  nominal: number;
  keperluan: string;
  status: StatusPencairan;
  approved_by: string;
  approved_at: string;
  completed_by: string;
  completed_at: string;
  transaction_id: string;
  nama_santri?: string;
  nis?: string;
  kelas?: string;
  saldo_saat_ini?: number;
  approved_by_nama?: string;
  completed_by_nama?: string;
}

export interface MutasiSaldo {
  mutation_id: string;
  transaction_id: string;
  santri_id: string;
  tanggal: string;
  tipe: string;
  saldo_masuk: number;
  saldo_keluar: number;
  saldo_akhir: number;
  keterangan: string;
  nama_santri?: string;
  nis?: string;
}

export interface ActivityLog {
  log_id: string;
  user_id: string;
  aktivitas: string;
  modul: string;
  detail: string;
  timestamp: string;
  ip_address: string;
  actor_name?: string;
  actor_role?: string;
}

export interface PengaturanItem {
  setting_key: string;
  setting_value: string;
  description: string;
  updated_at: string;
}

export interface KategoriItem {
  category_id: string;
  category_name: string;
  transaction_type: 'PEMASUKAN' | 'PENGELUARAN' | 'KOREKSI';
  status: 'Aktif' | 'Nonaktif';
}

export interface DashboardData {
  kpi: {
    total_saldo: number;
    santri_aktif: number;
    pemasukan_bulan_ini: number;
    pengeluaran_bulan_ini: number;
    transaksi_hari_ini: number;
    menunggu_persetujuan: number;
  };
  chart_bulanan: Array<{
    bulan: string;
    ym: string;
    pemasukan: number;
    pengeluaran: number;
    jumlah_transaksi: number;
  }>;
  transaksi_terbaru: Transaksi[];
  pengajuan_terbaru: PengajuanPencairan[];
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  timestamp?: string;
}

export interface AuditRekonsiliasiItem {
  santri_id: string;
  nis: string;
  nama: string;
  saldo_buku_transaksi: number;
  saldo_mutasi: number;
  selisih: number;
  status_rekonsiliasi: 'Cocok' | 'Selisih';
}

export interface AuditReport {
  rekonsiliasi: AuditRekonsiliasiItem[];
  total_selisih_kas: number;
  duplikat_transaksi: Array<{
    original_id: string;
    duplicate_id: string;
    santri_id: string;
    jenis_transaksi: string;
    nominal: number;
    tanggal: string;
  }>;
  riwayat_koreksi: Transaksi[];
  riwayat_persetujuan: ActivityLog[];
  riwayat_perubahan: ActivityLog[];
}
