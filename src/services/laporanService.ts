import { callApi } from './api';
import {
  ActivityLog,
  AuditReport,
  DashboardData,
  KategoriItem,
  PengaturanItem,
  Santri,
  Transaksi,
} from '../types';

export const laporanService = {
  getDashboard: () => callApi<DashboardData>('getDashboard'),

  getLaporanHarian: (tanggal: string) =>
    callApi<{
      tanggal: string;
      total_pemasukan: number;
      total_pengeluaran: number;
      pemasukan: Transaksi[];
      pengeluaran: Transaksi[];
      tertunda: Transaksi[];
      semua_transaksi: Transaksi[];
    }>('getLaporanHarian', { tanggal }),

  getLaporanBulanan: (bulan: string, tahun?: string) =>
    callApi<{
      bulan: string;
      tahun: string;
      ringkasan_bulanan: { total_pemasukan: number; total_pengeluaran: number; jumlah_transaksi: number };
      ringkasan_tahunan: { total_pemasukan: number; total_pengeluaran: number; jumlah_transaksi: number };
      transaksi_bulanan: Transaksi[];
      rekap_petugas: Array<{
        petugas_id: string;
        petugas_nama: string;
        jumlah: number;
        total_setoran: number;
        total_pencairan: number;
      }>;
    }>('getLaporanBulanan', { bulan, tahun }),

  getLaporanSantri: (santri_id?: string) =>
    callApi<{
      daftar_saldo: Santri[];
      detail_santri: { santri: Santri; transaksi: Transaksi[]; mutasi: any[] } | null;
    }>('getLaporanSantri', santri_id ? { santri_id } : {}),

  getAuditReport: () => callApi<AuditReport>('getAuditReport'),

  getActivityLogs: (filters?: { modul?: string; user_id?: string; search?: string }) =>
    callApi<ActivityLog[]>('getActivityLogs', filters || {}),

  getPublicSettings: () =>
    callApi<Record<string, string>>('publicSettings', {}, { skipAuth: true }),

  getPengaturan: () =>
    callApi<{ items: PengaturanItem[]; map: Record<string, string> }>('getPengaturan'),

  updatePengaturan: (settings: Record<string, string>) =>
    callApi<{ items: PengaturanItem[]; map: Record<string, string> }>('updatePengaturan', { settings }),

  getKategori: () => callApi<KategoriItem[]>('getKategori'),

  saveKategori: (payload: Partial<KategoriItem> & { category_name: string }) =>
    callApi<KategoriItem[]>('saveKategori', payload),

  backupDatabase: () =>
    callApi<{ exported_at: string; tables: Record<string, any[]> }>('backupDatabase'),
};
