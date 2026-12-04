import React, { useEffect, useState, useCallback } from 'react';
import { Check, XCircle, Banknote, Plus, Printer } from 'lucide-react';
import { santriService } from '../services/santriService';
import { transaksiService } from '../services/transaksiService';
import { PengajuanPencairan, Santri, Transaksi } from '../types';
import { formatDateTimeID, formatIDR } from '../utils/format';
import { usePermissions } from '../hooks/usePermissions';
import { useAuth } from '../contexts/AuthContext';
import { useNotification } from '../contexts/NotificationContext';
import { DataTable, ColumnDef } from '../components/tables/DataTable';
import { StatusLabel } from '../components/ui/StatusLabel';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ReceiptModal } from '../components/ui/ReceiptModal';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/StateViews';

export default function Pencairan() {
  const perms = usePermissions();
  const { user } = useAuth();
  const { notify } = useNotification();

  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [requests, setRequests] = useState<PengajuanPencairan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Form
  const [santriId, setSantriId] = useState('');
  const [nominal, setNominal] = useState('');
  const [keperluan, setKeperluan] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    type: 'approve' | 'reject' | 'complete';
    req: PengajuanPencairan;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [receiptTx, setReceiptTx] = useState<Transaksi | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sData, rData] = await Promise.all([
        santriService.getAll({ status: 'Aktif' }),
        transaksiService.getPencairan(statusFilter ? { status: statusFilter } : {}),
      ]);
      setSantriList(sData);
      setRequests(rData);
      if (perms.isSantri && user?.santri_id) {
        setSantriId(user.santri_id);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data pencairan.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, perms.isSantri, user?.santri_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedSantri = santriList.find((s) => s.santri_id === santriId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await transaksiService.createPencairan({
        santri_id: perms.isSantri ? undefined : santriId,
        nominal: Number(nominal),
        keperluan: keperluan.trim(),
      });
      notify(
        'Pengajuan Pencairan Terkirim',
        `Pengajuan ${created.request_id} sebesar ${formatIDR(created.nominal)} menunggu persetujuan.`,
        'success'
      );
      setNominal('');
      setKeperluan('');
      await loadData();
    } catch (err: any) {
      notify('Pengajuan Gagal', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (reason?: string) => {
    if (!confirmState) return;
    setActionLoading(true);
    try {
      if (confirmState.type === 'approve') {
        await transaksiService.approvePencairan(confirmState.req.request_id);
        notify('Pengajuan Disetujui', `Pengajuan ${confirmState.req.request_id} siap dicairkan kasir.`, 'success');
      } else if (confirmState.type === 'reject') {
        await transaksiService.rejectPencairan(confirmState.req.request_id, reason || 'Ditolak');
        notify('Pengajuan Ditolak', `Pengajuan ${confirmState.req.request_id} telah ditolak.`, 'info');
      } else {
        const res = await transaksiService.completePencairan({
          request_id: confirmState.req.request_id,
        });
        notify(
          'Pencairan Selesai',
          `Dana ${formatIDR(confirmState.req.nominal)} telah diserahkan & saldo santri berkurang.`,
          'success'
        );
        setReceiptTx(res.transaksi);
      }
      setConfirmState(null);
      await loadData();
    } catch (err: any) {
      notify('Gagal Memproses', err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const openReceiptByTxId = async (txId: string) => {
    try {
      const tx = await transaksiService.getById(txId);
      setReceiptTx(tx);
    } catch (err: any) {
      notify('Gagal Memuat Bukti', err.message, 'error');
    }
  };

  const columns: ColumnDef<PengajuanPencairan>[] = [
    {
      key: 'id',
      header: 'ID Pengajuan',
      render: (r) => (
        <div>
          <p className="font-mono font-semibold text-slate-900">{r.request_id}</p>
          <p className="text-[11px] font-mono text-slate-400">
            {formatDateTimeID(r.tanggal_pengajuan)}
          </p>
        </div>
      ),
    },
    {
      key: 'santri',
      header: 'Santri',
      sortable: true,
      sortValue: (r) => r.nama_santri || '',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.nama_santri}</p>
          <p className="text-xs text-slate-500">
            Saldo kini: <span className="font-mono">{formatIDR(r.saldo_saat_ini)}</span>
          </p>
        </div>
      ),
    },
    {
      key: 'keperluan',
      header: 'Keperluan',
      render: (r) => <p className="text-xs text-slate-700 max-w-xs">{r.keperluan}</p>,
    },
    {
      key: 'nominal',
      header: 'Nominal',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.nominal,
      render: (r) => (
        <span className="font-mono font-semibold tabular-nums text-slate-900">
          {formatIDR(r.nominal)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusLabel status={r.status} />,
    },
    {
      key: 'aksi',
      header: 'Tindakan',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          {r.status === 'Menunggu persetujuan' && perms.canApprovePencairan && (
            <>
              <button
                type="button"
                onClick={() => setConfirmState({ type: 'approve', req: r })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Setujui</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmState({ type: 'reject', req: r })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Tolak</span>
              </button>
            </>
          )}
          {r.status === 'Disetujui' && perms.canCompletePencairan && (
            <button
              type="button"
              onClick={() => setConfirmState({ type: 'complete', req: r })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>Cairkan Tunai</span>
            </button>
          )}
          {r.status === 'Selesai' && r.transaction_id && (
            <button
              type="button"
              onClick={() => openReceiptByTxId(r.transaction_id)}
              className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              title="Cetak Bukti Pencairan"
            >
              <Printer className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pencairan Uang Saku</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Alur terproteksi: Pengajuan → Persetujuan Petugas → Pencairan Tunai Kasir. Saldo berkurang hanya saat status Selesai.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
          {['', 'Menunggu persetujuan', 'Disetujui', 'Selesai', 'Ditolak'].map((st) => (
            <button
              key={st || 'all'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st || 'Semua'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {perms.canRequestPencairan && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Plus className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">Ajukan Pencairan Baru</h3>
            </div>

            {!perms.isSantri && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pilih Santri *</label>
                <select
                  required
                  value={santriId}
                  onChange={(e) => setSantriId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Pilih santri aktif...</option>
                  {santriList.map((s) => (
                    <option key={s.santri_id} value={s.santri_id}>
                      {s.nis} — {s.nama} ({formatIDR(s.saldo_terakhir)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedSantri && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                <span className="text-emerald-800 font-medium">Saldo Tersedia</span>
                <span className="font-mono font-bold text-emerald-900 tabular-nums">
                  {formatIDR(selectedSantri.saldo_terakhir)}
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nominal Pencairan (Rp) *</label>
              <input
                type="number"
                min={1000}
                max={selectedSantri ? selectedSantri.saldo_terakhir : undefined}
                required
                value={nominal}
                onChange={(e) => setNominal(e.target.value)}
                placeholder="Contoh: 100000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Keterangan Kebutuhan *</label>
              <textarea
                required
                rows={3}
                value={keperluan}
                onChange={(e) => setKeperluan(e.target.value)}
                placeholder="Misal: Pembelian kitab fiqih dan alat tulis"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || (selectedSantri ? Number(nominal) > selectedSantri.saldo_terakhir : false)}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors disabled:opacity-50"
            >
              {submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan Pencairan'}
            </button>
          </form>
        )}

        <div className={perms.canRequestPencairan ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {loading ? (
            <TableSkeleton rows={6} cols={5} />
          ) : error ? (
            <ErrorState message={error} onRetry={loadData} />
          ) : requests.length === 0 ? (
            <EmptyState
              title="Tidak Ada Pengajuan Pencairan"
              description="Belum ada pengajuan pencairan uang saku pada filter status ini."
            />
          ) : (
            <DataTable data={requests} columns={columns} rowKey={(r) => r.request_id} pageSize={8} />
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'approve'
            ? 'Setujui Pengajuan Pencairan'
            : confirmState?.type === 'reject'
              ? 'Tolak Pengajuan Pencairan'
              : 'Proses Pencairan Tunai'
        }
        message={
          confirmState?.type === 'approve'
            ? `Setujui pengajuan ${confirmState.req.request_id} sebesar ${formatIDR(confirmState.req.nominal)} untuk ${confirmState.req.nama_santri}?`
            : confirmState?.type === 'reject'
              ? `Tolak pengajuan ${confirmState?.req.request_id} dari ${confirmState?.req.nama_santri}?`
              : `Konfirmasi penyerahan uang tunai sebesar ${formatIDR(confirmState?.req.nominal)} kepada ${confirmState?.req.nama_santri}? Saldo santri akan langsung dikurangi.`
        }
        confirmLabel={
          confirmState?.type === 'approve'
            ? 'Ya, Setujui'
            : confirmState?.type === 'reject'
              ? 'Tolak Pengajuan'
              : 'Selesaikan Pencairan'
        }
        variant={confirmState?.type === 'reject' ? 'danger' : 'emerald'}
        requireReason={confirmState?.type === 'reject'}
        reasonLabel="Alasan Penolakan"
        loading={actionLoading}
        onConfirm={handleAction}
        onCancel={() => setConfirmState(null)}
      />

      <ReceiptModal transaksi={receiptTx} onClose={() => setReceiptTx(null)} />
    </div>
  );
}
