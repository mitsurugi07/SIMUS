import React, { useEffect, useState, useCallback } from 'react';
import { Check, XCircle, Printer, Plus, Upload } from 'lucide-react';
import { santriService } from '../services/santriService';
import { transaksiService } from '../services/transaksiService';
import { Santri, Transaksi } from '../types';
import { formatDateID, formatIDR, toInputDateISO } from '../utils/format';
import { usePermissions } from '../hooks/usePermissions';
import { useNotification } from '../contexts/NotificationContext';
import { DataTable, ColumnDef } from '../components/tables/DataTable';
import { StatusLabel } from '../components/ui/StatusLabel';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ReceiptModal } from '../components/ui/ReceiptModal';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/StateViews';

export default function Setoran() {
  const perms = usePermissions();
  const { notify } = useNotification();

  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [setoranList, setSetoranList] = useState<Transaksi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form state
  const [santriId, setSantriId] = useState('');
  const [metode, setMetode] = useState<'Tunai' | 'Transfer'>('Transfer');
  const [nominal, setNominal] = useState('');
  const [namaPenyetor, setNamaPenyetor] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [tanggal, setTanggal] = useState(toInputDateISO());
  const [keterangan, setKeterangan] = useState('');
  const [buktiFile, setBuktiFile] = useState<{ base64: string; name: string; mime: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [confirmTx, setConfirmTx] = useState<{ type: 'verify' | 'reject'; tx: Transaksi } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [receiptTx, setReceiptTx] = useState<Transaksi | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sData, tData] = await Promise.all([
        santriService.getAll({ status: 'Aktif' }),
        transaksiService.getAll({ jenis_transaksi: 'SETORAN' }),
      ]);
      setSantriList(sData);
      setSetoranList(tData);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data setoran.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setFormError('Ukuran file bukti maksimal 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setBuktiFile({
        base64: String(reader.result || ''),
        name: file.name,
        mime: file.type,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!santriId) {
      setFormError('Silakan pilih santri terlebih dahulu.');
      return;
    }
    if (!nominal || Number(nominal) <= 0) {
      setFormError('Nominal setoran harus lebih dari 0.');
      return;
    }
    if (!namaPenyetor.trim()) {
      setFormError('Nama penyetor wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await transaksiService.createSetoran({
        santri_id: santriId,
        metode,
        nominal: Number(nominal),
        nama_penyetor: namaPenyetor.trim(),
        tanggal,
        reference_number: referenceNumber.trim() || undefined,
        idempotency_key: referenceNumber.trim() || `SET-${santriId}-${Date.now()}`,
        keterangan: keterangan.trim(),
        bukti_base64: buktiFile?.base64,
        bukti_filename: buktiFile?.name,
        bukti_mime: buktiFile?.mime,
      });
      notify(
        'Setoran Dicatat',
        `Setoran ${created.transaction_id} menunggu verifikasi sebelum menambah saldo.`,
        'success'
      );
      setSantriId('');
      setNominal('');
      setNamaPenyetor('');
      setReferenceNumber('');
      setKeterangan('');
      setBuktiFile(null);
      await loadData();
    } catch (err: any) {
      const msg = err.message || 'Gagal mencatat setoran.';
      setFormError(msg);
      notify('Gagal Mencatat Setoran', msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOrReject = async (reason?: string) => {
    if (!confirmTx) return;
    setActionLoading(true);
    try {
      if (confirmTx.type === 'verify') {
        await transaksiService.verifySetoran(confirmTx.tx.transaction_id);
        notify(
          'Setoran Terverifikasi',
          `Saldo santri ${confirmTx.tx.nama_santri} bertambah ${formatIDR(confirmTx.tx.nominal)}.`,
          'success'
        );
      } else {
        await transaksiService.rejectSetoran(confirmTx.tx.transaction_id, reason || 'Ditolak verifikator');
        notify('Setoran Ditolak', `Setoran ${confirmTx.tx.transaction_id} ditandai Ditolak.`, 'info');
      }
      setConfirmTx(null);
      await loadData();
    } catch (err: any) {
      notify('Gagal Memproses', err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const columns: ColumnDef<Transaksi>[] = [
    {
      key: 'id',
      header: 'ID & Referensi',
      render: (t) => (
        <div>
          <p className="font-mono font-semibold text-slate-900">{t.transaction_id}</p>
          <p className="text-[11px] font-mono text-slate-500">Ref: {t.reference_number || '-'}</p>
        </div>
      ),
    },
    {
      key: 'tanggal',
      header: 'Tanggal',
      sortable: true,
      sortValue: (t) => t.tanggal,
      render: (t) => <span className="font-mono tabular-nums text-slate-700">{formatDateID(t.tanggal)}</span>,
    },
    {
      key: 'santri',
      header: 'Santri',
      sortable: true,
      sortValue: (t) => t.nama_santri || '',
      render: (t) => (
        <div>
          <p className="font-medium text-slate-900">{t.nama_santri}</p>
          <p className="text-xs text-slate-500">{t.metode} · {t.keterangan}</p>
        </div>
      ),
    },
    {
      key: 'nominal',
      header: 'Nominal',
      align: 'right',
      sortable: true,
      sortValue: (t) => t.nominal,
      render: (t) => (
        <span className="font-mono font-semibold tabular-nums text-emerald-700">
          {formatIDR(t.nominal)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status Verifikasi',
      sortable: true,
      sortValue: (t) => t.status,
      render: (t) => <StatusLabel status={t.status} />,
    },
    {
      key: 'aksi',
      header: 'Tindakan',
      align: 'right',
      render: (t) => (
        <div className="inline-flex items-center gap-1.5">
          {t.status === 'Menunggu verifikasi' && perms.canVerifySetoran && (
            <>
              <button
                type="button"
                onClick={() => setConfirmTx({ type: 'verify', tx: t })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Verifikasi</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmTx({ type: 'reject', tx: t })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Tolak</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setReceiptTx(t)}
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            title="Cetak Bukti Setoran"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Penerimaan Uang Saku (Setoran)</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Catat setoran tunai maupun transfer. Saldo santri hanya bertambah setelah transaksi diverifikasi.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {perms.canInputSetoran && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Plus className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">Input Setoran Baru</h3>
            </div>

            {!loading && santriList.length === 0 && (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
                Belum ada santri berstatus Aktif. Tambahkan data santri terlebih dahulu di menu <strong>Data Santri</strong>.
              </div>
            )}

            {formError && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pilih Santri *</label>
              <select
                required
                value={santriId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setSantriId(sid);
                  const found = santriList.find((s) => s.santri_id === sid);
                  if (found) setNamaPenyetor(found.nama_wali || '');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Pilih santri aktif...</option>
                {santriList.map((s) => (
                  <option key={s.santri_id} value={s.santri_id}>
                    {s.nis} — {s.nama} ({s.kelas})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Metode</label>
                <select
                  value={metode}
                  onChange={(e) => setMetode(e.target.value as 'Tunai' | 'Transfer')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Transfer">Transfer</option>
                  <option value="Tunai">Tunai</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Bayar</label>
                <input
                  type="date"
                  required
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nominal Setoran (Rp) *</label>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={nominal}
                onChange={(e) => setNominal(e.target.value)}
                placeholder="Contoh: 500000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Penyetor *</label>
              <input
                type="text"
                required
                value={namaPenyetor}
                onChange={(e) => setNamaPenyetor(e.target.value)}
                placeholder="Nama wali atau penyetor"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Referensi Transaksi</label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="No. resi bank / kuitansi kas"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Upload Bukti Pembayaran</label>
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4 text-slate-400" />
                <span className="truncate">{buktiFile ? buktiFile.name : 'Pilih gambar/PDF bukti bayar (opsional)'}</span>
                <input type="file" accept="image/*,.pdf" onChange={handleFileChange} className="hidden" />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan tambahan (opsional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors disabled:opacity-50"
            >
              {submitting ? 'Menyimpan Setoran...' : 'Simpan Setoran'}
            </button>
          </form>
        )}

        <div className={perms.canInputSetoran ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {loading ? (
            <TableSkeleton rows={6} cols={5} />
          ) : error ? (
            <ErrorState message={error} onRetry={loadData} />
          ) : setoranList.length === 0 ? (
            <EmptyState
              title="Belum Ada Data Setoran"
              description="Gunakan formulir di samping untuk mencatat penerimaan setoran uang saku."
            />
          ) : (
            <DataTable data={setoranList} columns={columns} rowKey={(t) => t.transaction_id} pageSize={8} />
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmTx)}
        title={confirmTx?.type === 'verify' ? 'Verifikasi Setoran' : 'Tolak Setoran'}
        message={
          confirmTx?.type === 'verify'
            ? `Konfirmasi verifikasi setoran ${confirmTx.tx.transaction_id} sebesar ${formatIDR(confirmTx.tx.nominal)} untuk ${confirmTx.tx.nama_santri}? Saldo santri akan otomatis bertambah.`
            : `Tolak setoran ${confirmTx?.tx.transaction_id} sebesar ${formatIDR(confirmTx?.tx.nominal)}?`
        }
        confirmLabel={confirmTx?.type === 'verify' ? 'Ya, Verifikasi' : 'Tolak Setoran'}
        variant={confirmTx?.type === 'verify' ? 'emerald' : 'danger'}
        requireReason={confirmTx?.type === 'reject'}
        reasonLabel="Alasan Penolakan"
        loading={actionLoading}
        onConfirm={handleVerifyOrReject}
        onCancel={() => setConfirmTx(null)}
      />

      <ReceiptModal transaksi={receiptTx} onClose={() => setReceiptTx(null)} />
    </div>
  );
}
