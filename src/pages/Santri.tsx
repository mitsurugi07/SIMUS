import { useEffect, useState, useCallback, useMemo } from 'react';
import { Plus, Search, Pencil, Ban, Trash2, IdCard } from 'lucide-react';
import { santriService } from '../services/santriService';
import { Santri as SantriType } from '../types';
import { formatDateID, formatIDR } from '../utils/format';
import { usePermissions } from '../hooks/usePermissions';
import { useNotification } from '../contexts/NotificationContext';
import { DataTable, ColumnDef } from '../components/tables/DataTable';
import { StatusLabel } from '../components/ui/StatusLabel';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/StateViews';
import { KartuAnggotaModal } from '../components/santri/KartuAnggotaSantri';
import { SantriFormModal } from '../components/santri/SantriFormModal';

export default function Santri() {
  const perms = usePermissions();
  const { notify } = useNotification();

  const [items, setItems] = useState<SantriType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('');
  const [filterKamar, setFilterKamar] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SantriType | null>(null);
  const [kartuSantri, setKartuSantri] = useState<SantriType | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'deactivate' | 'delete' | 'cleanup_nonaktif';
    santri?: SantriType;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await santriService.getAll();
      setItems(data);
      setKartuSantri((prev) =>
        prev ? data.find((s) => s.santri_id === prev.santri_id) || null : null
      );
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data santri.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kelasOptions = useMemo(
    () => Array.from(new Set(items.map((s) => s.kelas).filter(Boolean))).sort(),
    [items]
  );
  const kamarOptions = useMemo(
    () => Array.from(new Set(items.map((s) => s.kamar).filter(Boolean))).sort(),
    [items]
  );

  const filtered = useMemo(() => {
    return items.filter((s) => {
      if (filterKelas && s.kelas !== filterKelas) return false;
      if (filterKamar && s.kamar !== filterKamar) return false;
      if (filterStatus && s.status !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !`${s.nama} ${s.nis} ${s.santri_id} ${s.nama_wali}`.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [items, filterKelas, filterKamar, filterStatus, search]);

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (s: SantriType) => {
    setEditing(s);
    setModalOpen(true);
  };

  const nonaktifCount = useMemo(
    () => items.filter((s) => s.status === 'Nonaktif').length,
    [items]
  );

  const handleConfirm = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      if (confirmAction.type === 'cleanup_nonaktif') {
        const res = await santriService.cleanupNonaktif();
        notify(
          'Santri Nonaktif Dihapus',
          `${res.deleted_santri} santri nonaktif dan ${res.deleted_transaksi} transaksi berhasil dihapus.`,
          'success'
        );
      } else if (confirmAction.type === 'deactivate' && confirmAction.santri) {
        await santriService.deactivate(confirmAction.santri.santri_id);
        notify('Santri Dinonaktifkan', `${confirmAction.santri.nama} kini berstatus Nonaktif.`, 'info');
      } else if (confirmAction.santri) {
        const hasHistory =
          (confirmAction.santri.total_masuk || 0) > 0 ||
          (confirmAction.santri.total_keluar || 0) > 0 ||
          confirmAction.santri.saldo_terakhir !== 0;
        await santriService.remove(confirmAction.santri.santri_id, hasHistory);
        notify('Santri Dihapus', `Data ${confirmAction.santri.nama} beserta saldo & riwayatnya berhasil dihapus.`, 'success');
      }
      setConfirmAction(null);
      await loadData();
    } catch (err: any) {
      notify('Tindakan Ditolak', err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const columns: ColumnDef<SantriType>[] = [
    {
      key: 'nis',
      header: 'NIS / ID',
      sortable: true,
      sortValue: (s) => s.nis,
      render: (s) => (
        <div>
          <p className="font-mono font-semibold text-slate-900">{s.nis}</p>
          <p className="text-[11px] font-mono text-slate-400">{s.santri_id}</p>
        </div>
      ),
    },
    {
      key: 'nama',
      header: 'Nama Lengkap',
      sortable: true,
      sortValue: (s) => s.nama,
      render: (s) => (
        <div>
          <p className="font-medium text-slate-900">{s.nama}</p>
          <p className="text-xs text-slate-500">
            {s.jenis_kelamin} · Masuk {formatDateID(s.tanggal_masuk)}
          </p>
        </div>
      ),
    },
    {
      key: 'kelas',
      header: 'Kelas & Kamar',
      sortable: true,
      sortValue: (s) => s.kelas,
      render: (s) => (
        <div>
          <p className="text-slate-900">{s.kelas || '-'}</p>
          <p className="text-xs text-slate-500">{s.kamar || '-'}</p>
        </div>
      ),
    },
    {
      key: 'wali',
      header: 'Wali Santri',
      render: (s) => (
        <div>
          <p className="text-slate-900">{s.nama_wali || '-'}</p>
          <p className="text-xs font-mono text-slate-500">{s.no_whatsapp || '-'}</p>
        </div>
      ),
    },
    {
      key: 'saldo',
      header: 'Saldo Terakhir',
      align: 'right',
      sortable: true,
      sortValue: (s) => s.saldo_terakhir,
      render: (s) => (
        <span className="font-mono font-semibold tabular-nums text-emerald-800">
          {formatIDR(s.saldo_terakhir)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (s) => s.status,
      render: (s) => <StatusLabel status={s.status} />,
    },
    {
      key: 'aksi',
      header: 'Aksi',
      align: 'right' as const,
      render: (s: SantriType) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setKartuSantri(s)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 whitespace-nowrap"
            title="Lihat & cetak kartu anggota santri"
          >
            <IdCard className="w-3.5 h-3.5" />
            <span>Kartu</span>
          </button>
          {perms.canManageSantri && (
            <>
              <button
                type="button"
                onClick={() => openEdit(s)}
                className="p-1.5 rounded-md text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                title="Edit identitas santri"
              >
                <Pencil className="w-4 h-4" />
              </button>
              {s.status === 'Aktif' && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'deactivate', santri: s })}
                  className="p-1.5 rounded-md text-slate-600 hover:text-amber-700 hover:bg-amber-50"
                  title="Nonaktifkan santri"
                >
                  <Ban className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'delete', santri: s })}
                className="p-1.5 rounded-md text-slate-600 hover:text-red-700 hover:bg-red-50"
                title="Hapus santri beserta saldo & riwayat transaksinya"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className={kartuSantri ? 'space-y-5 no-print' : 'space-y-5'}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Manajemen Data Santri</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Kelola direktori santri, kartu anggota, informasi wali, kelas, kamar asrama, dan status keaktifan.
            </p>
          </div>
          {perms.canManageSantri && (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {nonaktifCount > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'cleanup_nonaktif' })}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus {nonaktifCount} Santri Nonaktif</span>
                </button>
              )}
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Santri</span>
              </button>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIS, atau wali..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Semua Kelas</option>
            {kelasOptions.map((k) => (
              <option key={k} value={k}>
                Kelas {k}
              </option>
            ))}
          </select>
          <select
            value={filterKamar}
            onChange={(e) => setFilterKamar(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Semua Kamar</option>
            {kamarOptions.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">Semua Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Nonaktif">Nonaktif</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Data Santri Tidak Ditemukan"
            description="Belum ada data santri yang cocok dengan filter pencarian Anda."
          />
        ) : (
          <DataTable data={filtered} columns={columns} rowKey={(s) => s.santri_id} pageSize={10} />
        )}
      </div>

      {/* Member Card Preview Modal */}
      <KartuAnggotaModal
        santri={kartuSantri}
        onClose={() => setKartuSantri(null)}
        onEdit={(s) => openEdit(s)}
      />

      {/* Add/Edit Modal */}
      <SantriFormModal
        open={modalOpen}
        editing={editing}
        onClose={() => setModalOpen(false)}
        onSaved={loadData}
      />

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'cleanup_nonaktif'
            ? `Hapus ${nonaktifCount} Santri Nonaktif`
            : confirmAction?.type === 'delete'
              ? 'Hapus Permanen Data Santri'
              : 'Nonaktifkan Santri'
        }
        message={
          confirmAction?.type === 'cleanup_nonaktif'
            ? `Semua santri berstatus Nonaktif (${nonaktifCount} santri) beserta seluruh sisa saldo dan riwayat transaksinya akan dihapus permanen.`
            : confirmAction?.type === 'delete' && confirmAction.santri
              ? `Hapus permanen data santri ${confirmAction.santri.nama} (${confirmAction.santri.status})? Seluruh saldo (${formatIDR(confirmAction.santri.saldo_terakhir)}) dan riwayat transaksinya juga akan ikut terhapus.`
              : `Ubah status santri ${confirmAction?.santri?.nama || ''} menjadi Nonaktif? Santri nonaktif tidak dapat melakukan transaksi baru.`
        }
        confirmLabel={
          confirmAction?.type === 'cleanup_nonaktif'
            ? 'Hapus Semua Nonaktif'
            : confirmAction?.type === 'delete'
              ? 'Hapus Permanen'
              : 'Nonaktifkan'
        }
        variant="danger"
        loading={actionLoading}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  );
}
