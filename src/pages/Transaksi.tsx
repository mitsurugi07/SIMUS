import { useEffect, useState, useCallback } from 'react';
import { Download, Printer, Search, Trash2, CalendarX2 } from 'lucide-react';
import { transaksiService } from '../services/transaksiService';
import { santriService } from '../services/santriService';
import { Santri, Transaksi } from '../types';
import { exportToCSV, formatDateID, formatIDR } from '../utils/format';
import { usePermissions } from '../hooks/usePermissions';
import { useNotification } from '../contexts/NotificationContext';
import { DataTable, ColumnDef } from '../components/tables/DataTable';
import { StatusLabel } from '../components/ui/StatusLabel';
import { ReceiptModal } from '../components/ui/ReceiptModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ResetDataModal } from '../components/saldo/ResetDataModal';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/StateViews';

export default function TransaksiPage() {
  const perms = usePermissions();
  const { notify } = useNotification();
  const [items, setItems] = useState<Transaksi[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [jenis, setJenis] = useState('');
  const [status, setStatus] = useState('');
  const [santriId, setSantriId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [receiptTx, setReceiptTx] = useState<Transaksi | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaksi | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [txs, santri] = await Promise.all([
        transaksiService.getAll({
          search: search.trim() || undefined,
          jenis_transaksi: jenis || undefined,
          status: status || undefined,
          santri_id: santriId || undefined,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
        }),
        perms.canAccessSantriMenu ? santriService.getAll() : Promise.resolve([]),
      ]);
      setItems(txs);
      setSantriList(santri);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat riwayat transaksi.');
    } finally {
      setLoading(false);
    }
  }, [search, jenis, status, santriId, startDate, endDate, perms.canAccessSantriMenu]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExportCSV = () => {
    exportToCSV(
      `riwayat-transaksi-simus-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID Transaksi', 'Tanggal', 'NIS', 'Nama Santri', 'Jenis', 'Kategori', 'Metode', 'Nominal', 'Keterangan', 'Petugas', 'Status'],
      items.map((t) => [
        t.transaction_id,
        formatDateID(t.tanggal),
        t.nis || '',
        t.nama_santri || '',
        t.jenis_transaksi,
        t.kategori,
        t.metode,
        t.nominal,
        t.keterangan,
        t.petugas_nama || t.petugas_id,
        t.status,
      ])
    );
  };

  const handleDeleteTx = async () => {
    if (!deletingTx) return;
    setDeleteLoading(true);
    try {
      await transaksiService.deleteTransaksi(deletingTx.transaction_id);
      notify(
        'Transaksi Dihapus',
        `Transaksi ${deletingTx.transaction_id} dihapus dan saldo santri dihitung ulang.`,
        'success'
      );
      setDeletingTx(null);
      await loadData();
    } catch (err: any) {
      notify('Tidak Dapat Menghapus', err.message, 'error');
    } finally {
      setDeleteLoading(false);
    }
  };

  const columns: ColumnDef<Transaksi>[] = [
    {
      key: 'id',
      header: 'ID Transaksi',
      render: (t) => (
        <div>
          <p className="font-mono font-semibold text-slate-900">{t.transaction_id}</p>
          <p className="text-[11px] font-mono text-slate-400">{t.reference_number || '-'}</p>
        </div>
      ),
    },
    {
      key: 'tanggal',
      header: 'Tanggal',
      sortable: true,
      sortValue: (t) => t.tanggal,
      render: (t) => (
        <span className="font-mono tabular-nums text-slate-700 whitespace-nowrap">
          {formatDateID(t.tanggal)}
        </span>
      ),
    },
    {
      key: 'santri',
      header: 'Santri',
      sortable: true,
      sortValue: (t) => t.nama_santri || '',
      render: (t) => (
        <div>
          <p className="font-medium text-slate-900">{t.nama_santri}</p>
          <p className="text-xs font-mono text-slate-500">{t.nis}</p>
        </div>
      ),
    },
    {
      key: 'jenis',
      header: 'Jenis & Keterangan',
      render: (t) => (
        <div>
          <p className="text-xs font-semibold text-slate-800">{t.jenis_transaksi} · {t.metode}</p>
          <p className="text-xs text-slate-500 max-w-xs truncate">{t.keterangan}</p>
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
        <span
          className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
            t.jenis_transaksi === 'SETORAN'
              ? 'text-emerald-700'
              : t.jenis_transaksi === 'PENCAIRAN'
                ? 'text-slate-900'
                : 'text-amber-700'
          }`}
        >
          {t.jenis_transaksi === 'SETORAN' ? '+' : t.jenis_transaksi === 'PENCAIRAN' ? '-' : ''}
          {formatIDR(t.nominal)}
        </span>
      ),
    },
    {
      key: 'petugas',
      header: 'Petugas',
      render: (t) => <span className="text-xs text-slate-700">{t.petugas_nama || '-'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (t) => t.status,
      render: (t) => <StatusLabel status={t.status} />,
    },
    {
      key: 'cetak',
      header: 'Aksi',
      align: 'right',
      render: (t) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setReceiptTx(t)}
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            title="Cetak Bukti Transaksi"
          >
            <Printer className="w-4 h-4" />
          </button>
          {perms.canDeleteTransaksi && (
            <button
              type="button"
              onClick={() => setDeletingTx(t)}
              className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50"
              title="Hapus Transaksi & Mutasi Terkait"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Riwayat Transaksi</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Daftar seluruh transaksi uang saku beserta filter, ekspor CSV, dan cetak bukti PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {perms.canResetData && (
            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
            >
              <CalendarX2 className="w-4 h-4" />
              <span>Hapus Bulan Ini / Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={items.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak PDF</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 no-print">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ID, santri, atau keterangan..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <select
          value={jenis}
          onChange={(e) => setJenis(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
        >
          <option value="">Semua Jenis</option>
          <option value="SETORAN">SETORAN</option>
          <option value="PENCAIRAN">PENCAIRAN</option>
          <option value="KOREKSI">KOREKSI</option>
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
        >
          <option value="">Semua Status</option>
          <option value="Menunggu verifikasi">Menunggu verifikasi</option>
          <option value="Terverifikasi">Terverifikasi</option>
          <option value="Selesai">Selesai</option>
          <option value="Ditolak">Ditolak</option>
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          title="Tanggal Mulai"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          title="Tanggal Akhir"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
        {perms.canAccessSantriMenu && santriList.length > 0 && (
          <select
            value={santriId}
            onChange={(e) => setSantriId(e.target.value)}
            className="lg:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Semua Santri</option>
            {santriList.map((s) => (
              <option key={s.santri_id} value={s.santri_id}>
                {s.nis} — {s.nama}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={8} cols={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Tidak Ada Riwayat Transaksi"
          description="Belum ada transaksi yang sesuai dengan kriteria filter Anda."
        />
      ) : (
        <DataTable data={items} columns={columns} rowKey={(t) => t.transaction_id} pageSize={12} />
      )}

      <ReceiptModal transaksi={receiptTx} onClose={() => setReceiptTx(null)} />

      <ConfirmModal
        open={Boolean(deletingTx)}
        title="Hapus Transaksi Permanen"
        message={
          deletingTx
            ? `Hapus transaksi ${deletingTx.transaction_id} (${deletingTx.jenis_transaksi} sebesar ${formatIDR(deletingTx.nominal)} untuk ${deletingTx.nama_santri})? Mutasi saldo terkait akan dihapus dan saldo santri dihitung ulang otomatis.`
            : ''
        }
        confirmLabel="Hapus Transaksi"
        variant="danger"
        loading={deleteLoading}
        onConfirm={handleDeleteTx}
        onCancel={() => setDeletingTx(null)}
      />

      <ResetDataModal
        open={resetModalOpen}
        initialMode="PERIODE"
        onClose={() => setResetModalOpen(false)}
        onCompleted={loadData}
      />
    </div>
  );
}
