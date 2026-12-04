import { callApi } from './api';
import { Santri } from '../types';

export const santriService = {
  getAll: (filters?: { search?: string; kelas?: string; kamar?: string; status?: string }) =>
    callApi<Santri[]>('getSantri', filters || {}),

  getById: (santri_id: string) =>
    callApi<Santri>('getSantriById', { santri_id }),

  create: (payload: Omit<Santri, 'santri_id' | 'created_at' | 'saldo_terakhir'>) =>
    callApi<Santri>('createSantri', payload),

  update: (payload: Partial<Santri> & { santri_id: string }) =>
    callApi<Santri>('updateSantri', payload),

  deactivate: (santri_id: string) =>
    callApi<Santri>('deactivateSantri', { santri_id }),

  remove: (santri_id: string, force = false) =>
    callApi<{ deleted: boolean; santri_id: string; force?: boolean }>('deleteSantri', { santri_id, force }),

  cleanupNonaktif: () =>
    callApi<{ deleted_santri: number; deleted_transaksi: number; deleted_mutasi: number }>('cleanupNonaktifSantri'),
};
