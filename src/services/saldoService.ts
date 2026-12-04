import { callApi } from './api';
import { MutasiSaldo, Santri } from '../types';

export interface SaldoOverview {
  summary: {
    total_saldo: number;
    total_masuk: number;
    total_keluar: number;
    jumlah_santri: number;
  };
  items: Santri[];
}

export const saldoService = {
  getOverview: () => callApi<SaldoOverview>('getSaldo'),

  getBySantri: (santri_id: string) =>
    callApi<{
      santri: Santri;
      balance: { santri_id: string; total_masuk: number; total_keluar: number; saldo_akhir: number };
      mutasi: MutasiSaldo[];
    }>('getSaldoBySantri', { santri_id }),

  getMutasi: (filters?: { santri_id?: string; tipe?: string }) =>
    callApi<MutasiSaldo[]>('getMutasiSaldo', filters || {}),

  createKoreksi: (payload: {
    santri_id: string;
    arah: 'TAMBAH' | 'KURANG';
    nominal: number;
    alasan: string;
    tanggal?: string;
  }) => callApi('createKoreksiSaldo', payload),

  resetSaldoSantri: (santri_id: string, alasan?: string) =>
    callApi<{
      santri_id: string;
      deleted_transaksi: number;
      deleted_mutasi: number;
      deleted_pengajuan: number;
    }>('resetSaldoSantri', { santri_id, alasan }),

  resetDataKeuangan: (payload: {
    mode: 'PERIODE' | 'KEUANGAN_SAJA' | 'TOTAL_MULAI_AWAL';
    bulan?: string;
    confirm_text: string;
  }) =>
    callApi<{
      mode: string;
      bulan?: string;
      deleted_santri?: number;
      deleted_transaksi: number;
      deleted_mutasi: number;
      deleted_pengajuan: number;
    }>('resetDataKeuangan', payload),
};
