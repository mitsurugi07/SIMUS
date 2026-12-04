import { callApi } from './api';
import { PengajuanPencairan, Transaksi } from '../types';

export const transaksiService = {
  getAll: (filters?: {
    search?: string;
    jenis_transaksi?: string;
    status?: string;
    santri_id?: string;
    start_date?: string;
    end_date?: string;
  }) => callApi<Transaksi[]>('getTransaksi', filters || {}),

  getById: (transaction_id: string) =>
    callApi<Transaksi>('getTransaksiById', { transaction_id }),

  createSetoran: (payload: {
    santri_id: string;
    nominal: number;
    metode: 'Tunai' | 'Transfer';
    nama_penyetor: string;
    tanggal: string;
    kategori?: string;
    reference_number?: string;
    idempotency_key?: string;
    keterangan?: string;
    bukti_url?: string;
    bukti_base64?: string;
    bukti_filename?: string;
    bukti_mime?: string;
  }) => callApi<Transaksi>('createSetoran', payload),

  verifySetoran: (transaction_id: string) =>
    callApi<Transaksi>('verifySetoran', { transaction_id }),

  rejectSetoran: (transaction_id: string, alasan: string) =>
    callApi<Transaksi>('rejectSetoran', { transaction_id, alasan }),

  getPencairan: (filters?: { search?: string; status?: string; santri_id?: string }) =>
    callApi<PengajuanPencairan[]>('getPencairan', filters || {}),

  createPencairan: (payload: { santri_id?: string; nominal: number; keperluan: string }) =>
    callApi<PengajuanPencairan>('createPencairan', payload),

  approvePencairan: (request_id: string) =>
    callApi<PengajuanPencairan>('approvePencairan', { request_id }),

  rejectPencairan: (request_id: string, alasan: string) =>
    callApi<PengajuanPencairan>('rejectPencairan', { request_id, alasan }),

  completePencairan: (payload: {
    request_id: string;
    kategori?: string;
    bukti_url?: string;
    bukti_base64?: string;
    bukti_filename?: string;
    bukti_mime?: string;
  }) => callApi<{ request: PengajuanPencairan; transaksi: Transaksi }>('completePencairan', payload),

  deleteTransaksi: (transaction_id: string) =>
    callApi<{ deleted: boolean; transaction_id: string }>('deleteTransaksi', { transaction_id }),
};
