import React, { useEffect, useState } from 'react';
import { AlertTriangle, CalendarX2, RotateCcw, Trash2, UserX, X } from 'lucide-react';
import { saldoService } from '../../services/saldoService';
import { santriService } from '../../services/santriService';
import { useNotification } from '../../contexts/NotificationContext';

type ResetMode = 'PERIODE' | 'SANTRI_NONAKTIF' | 'KEUANGAN_SAJA' | 'TOTAL_MULAI_AWAL';

interface ResetDataModalProps {
  open: boolean;
  initialMode?: ResetMode;
  onClose: () => void;
  onCompleted: () => Promise<void> | void;
}

export function ResetDataModal({
  open,
  initialMode = 'PERIODE',
  onClose,
  onCompleted,
}: ResetDataModalProps) {
  const { notify } = useNotification();
  const [mode, setMode] = useState<ResetMode>(initialMode);
  const [bulan, setBulan] = useState(() => new Date().toISOString().slice(0, 7));
  const [confirmText, setConfirmText] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setConfirmText('');
    }
  }, [open, initialMode]);

  if (!open) return null;

  const isConfirmed = confirmText.trim().toUpperCase() === 'RESET';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;
    setLoading(true);
    try {
      if (mode === 'SANTRI_NONAKTIF') {
        const res = await santriService.cleanupNonaktif();
        notify(
          'Santri Nonaktif Dibersihkan',
          res.deleted_santri > 0
            ? `${res.deleted_santri} santri nonaktif dan ${res.deleted_transaksi} transaksi berhasil dihapus.`
            : 'Tidak ada santri berstatus Nonaktif yang perlu dihapus.',
          'success'
        );
      } else {
        const res = await saldoService.resetDataKeuangan({
          mode,
          bulan: mode === 'PERIODE' ? bulan : undefined,
          confirm_text: confirmText.trim(),
        });
        if (mode === 'PERIODE') {
          notify(
            'Data Periode Dihapus',
            `${res.deleted_transaksi} transaksi pada bulan ${bulan} berhasil dihapus.`,
            'success'
          );
        } else if (mode === 'KEUANGAN_SAJA') {
          notify(
            'Saldo Direset ke Rp 0',
            `${res.deleted_transaksi} transaksi dan ${res.deleted_mutasi} mutasi berhasil dikosongkan.`,
            'success'
          );
        } else {
          notify(
            'Reset Total Berhasil',
            'Seluruh data santri, saldo, dan transaksi telah dikosongkan untuk memulai dari awal.',
            'success'
          );
        }
      }
      onClose();
      await onCompleted();
    } catch (err: any) {
      notify('Reset Gagal', err.message || 'Gagal memproses penghapusan data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const options: Array<{
    id: ResetMode;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'PERIODE',
      title: 'Hapus Pemasukan & Transaksi Bulan Tertentu',
      desc: 'Menghapus transaksi setoran, pencairan, dan mutasi pada bulan yang dipilih agar hitungan bulan ini kembali Rp 0.',
      icon: CalendarX2,
    },
    {
      id: 'SANTRI_NONAKTIF',
      title: 'Hapus Semua Santri Nonaktif & Saldonya',
      desc: 'Menghapus permanen semua santri berstatus Nonaktif beserta seluruh sisa saldo dan riwayat transaksinya.',
      icon: UserX,
    },
    {
      id: 'KEUANGAN_SAJA',
      title: 'Mulai Saldo dari Rp 0 (Simpan Data Santri)',
      desc: 'Mengosongkan semua saldo, setoran, pencairan, dan mutasi ke Rp 0. Identitas santri, akun login, dan logo tetap utuh.',
      icon: RotateCcw,
    },
    {
      id: 'TOTAL_MULAI_AWAL',
      title: 'Reset Total Sistem dari Awal',
      desc: 'Menghapus seluruh santri, saldo, transaksi, dan log untuk memulai dari nol. Akun pengguna & identitas pondok tetap aman.',
      icon: Trash2,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto no-print">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4 my-auto"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Mulai Saldo &amp; Data dari Awal</h3>
              <p className="text-xs text-slate-500">Pilih cakupan data yang ingin dihapus atau direset.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {options.map((opt) => {
            const Icon = opt.icon;
            const selected = mode === opt.id;
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  selected
                    ? 'border-red-500 bg-red-50/50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="reset_mode"
                  checked={selected}
                  onChange={() => setMode(opt.id)}
                  className="mt-1 accent-red-600"
                />
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${selected ? 'text-red-700' : 'text-slate-500'}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">{opt.title}</p>
                  <p className="text-[11px] text-slate-600 leading-relaxed mt-0.5">{opt.desc}</p>
                </div>
              </label>
            );
          })}
        </div>

        {mode === 'PERIODE' && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pilih Bulan yang Ingin Dihapus
            </label>
            <input
              type="month"
              required
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        )}

        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
          <p className="text-xs text-amber-900 leading-relaxed">
            <strong>Perhatian:</strong> Data yang dihapus tidak dapat dikembalikan. Disarankan mengunduh{' '}
            <em>Backup Database (JSON)</em> di menu Pengaturan sebelum melanjutkan.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-800 mb-1">
              Ketik <span className="font-mono font-bold text-red-700">RESET</span> untuk mengonfirmasi:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Ketik RESET"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={loading || !isConfirmed}
            className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
          >
            {loading ? 'Memproses...' : 'Jalankan Reset'}
          </button>
        </div>
      </form>
    </div>
  );
}
