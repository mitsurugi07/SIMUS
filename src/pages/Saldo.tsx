import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Wallet, ArrowDownLeft, ArrowUpRight, SlidersHorizontal, Search, X } from 'lucide-react';
import { saldoService, SaldoOverview } from '../services/saldoService';
import { MutasiSaldo, Santri } from '../types';
import { formatDateTimeID, formatIDR } from '../utils/format';
import { usePermissions } from '../hooks/usePermissions';
import { useNotification } from '../contexts/NotificationContext';
import { StatCard } from '../components/dashboard/StatCard';
import { DataTable, ColumnDef } from '../components/tables/DataTable';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/StateViews';

export default function Saldo() {
  const perms = usePermissions();
  const { notify } = useNotification();

  const [overview, setOverview] = useState<SaldoOverview | null>(null);
  const [mutasi, setMutasi] = useState<MutasiSaldo[]>([]);
  const [selectedSantriId, setSelectedSantriId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Adjustment modal
  const [koreksiOpen, setKoreksiOpen] = useState(false);
  const [koreksiSantri, setKoreksiSantri] = useState('');
  const [koreksiArah, setKoreksiArah] = useState<'TAMBAH' | 'KURANG'>('TAMBAH');
  const [koreksiNominal, setKoreksiNominal] = useState('');
  const [koreksiAlasan, setKoreksiAlasan] = useState('');
  const [koreksiLoading, setKoreksiLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, mut] = await Promise.all([
        saldoService.getOverview(),
        saldoService.getMutasi(selectedSantriId ? { santri_id: selectedSantriId } : {}),
      ]);
      setOverview(ov);
      setMutasi(mut);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data saldo.');
    } finally {
      setLoading(false);
    }
  }, [selectedSantriId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredSantri = useMemo(() => {
    if (!overview) return [];
    if (!search.trim()) return overview.items;
    const q = search.toLowerCase();
    return overview.items.filter((s) =>
      `${s.nama} ${s.nis} ${s.kelas}`.toLowerCase().includes(q)
    );
  }, [overview, search]);

  const handleSubmitKoreksi = async (e: React.FormEvent) => {
    e.preventDefault();
    setKoreksiLoading(true);
    try {
      await saldoService.createKoreksi({
        santri_id: koreksiSantri,
        arah: koreksiArah,
        nominal: Number(koreksiNominal),
        alasan: koreksiAlasan.trim(),
      });
      notify('Koreksi Saldo Berhasil', 'Mutasi penyesuaian saldo telah dicatat ke buku audit.', 'success');
      setKoreksiOpen(false);
      setKoreksiNominal('');
      setKoreksiAlasan('');
      await loadData();
    } catch (err: any) {
      notify('Koreksi Gagal', err.message, 'error');
    } finally {
      setKoreksiLoading(false);
    }
  };

  const santriColumns: ColumnDef<Santri>[] = [
    {
      key: 'nis',
      header: 'NIS',
      sortable: true,
      sortValue: (s) => s.nis,
      render: (s) => <span className="font-mono text-slate-700">{s.nis}</span>,
    },
    {
      key: 'nama',
      header: 'Nama Santri',
      sortable: true,
      sortValue: (s) => s.nama,
      render: (s) => (
        <div>
          <p className="font-medium text-slate-900">{s.nama}</p>
          <p className="text-xs text-slate-500">{s.kelas} · {s.kamar}</p>
        </div>
      ),
    },
    {
      key: 'masuk',
      header: 'Total Masuk',
      align: 'right',
      sortable: true,
      sortValue: (s) => s.total_masuk || 0,
      render: (s) => (
        <span className="font-mono tabular-nums text-emerald-700">
          {formatIDR(s.total_masuk)}
        </span>
      ),
    },
    {
      key: 'keluar',
      header: 'Total Keluar',
      align: 'right',
      sortable: true,
      sortValue: (s) => s.total_keluar || 0,
      render: (s) => (
        <span className="font-mono tabular-nums text-slate-700">
          {formatIDR(s.total_keluar)}
        </span>
      ),
    },
    {
      key: 'saldo',
      header: 'Saldo Akhir',
      align: 'right',
      sortable: true,
      sortValue: (s) => s.saldo_terakhir,
      render: (s) => (
        <span className="font-mono font-bold tabular-nums text-slate-900">
          {formatIDR(s.saldo_terakhir)}
        </span>
      ),
    },
  ];

  const mutasiColumns: ColumnDef<MutasiSaldo>[] = [
    {
      key: 'tanggal',
      header: 'Waktu Mutasi',
      sortable: true,
      sortValue: (m) => m.tanggal,
      render: (m) => (
        <span className="font-mono text-xs tabular-nums text-slate-600">
          {formatDateTimeID(m.tanggal)}
        </span>
      ),
    },
    {
      key: 'santri',
      header: 'Santri',
      render: (m) => (
        <div>
          <p className="font-medium text-slate-900">{m.nama_santri}</p>
          <p className="text-[11px] font-mono text-slate-400">{m.transaction_id}</p>
        </div>
      ),
    },
    {
      key: 'keterangan',
      header: 'Tipe & Keterangan',
      render: (m) => (
        <div>
          <p className="text-xs font-semibold text-slate-700">{m.tipe}</p>
          <p className="text-xs text-slate-500">{m.keterangan}</p>
        </div>
      ),
    },
    {
      key: 'masuk',
      header: 'Masuk',
      align: 'right',
      render: (m) => (
        <span className="font-mono tabular-nums text-emerald-700">
          {m.saldo_masuk > 0 ? `+${formatIDR(m.saldo_masuk)}` : '-'}
        </span>
      ),
    },
    {
      key: 'keluar',
      header: 'Keluar',
      align: 'right',
      render: (m) => (
        <span className="font-mono tabular-nums text-red-700">
          {m.saldo_keluar > 0 ? `-${formatIDR(m.saldo_keluar)}` : '-'}
        </span>
      ),
    },
    {
      key: 'akhir',
      header: 'Saldo Akhir',
      align: 'right',
      render: (m) => (
        <span className="font-mono font-semibold tabular-nums text-slate-900">
          {formatIDR(m.saldo_akhir)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Manajemen Saldo & Mutasi</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Saldo dihitung otomatis berdasarkan rumus: Saldo Awal + Total Pemasukan - Total Pengeluaran.
          </p>
        </div>
        {perms.canAdjustSaldo && (
          <button
            type="button"
            onClick={() => {
              setKoreksiSantri(overview?.items[0]?.santri_id || '');
              setKoreksiOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 self-start sm:self-auto"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Transaksi Koreksi Saldo</span>
          </button>
        )}
      </div>

      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label={perms.isSantri ? 'Saldo Akhir Pribadi' : 'Total Saldo Terhimpun'}
            value={formatIDR(overview.summary.total_saldo)}
            icon={Wallet}
            tone="emerald"
          />
          <StatCard
            label="Akumulasi Saldo Masuk"
            value={formatIDR(overview.summary.total_masuk)}
            icon={ArrowDownLeft}
            tone="emerald"
          />
          <StatCard
            label="Akumulasi Saldo Keluar"
            value={formatIDR(overview.summary.total_keluar)}
            icon={ArrowUpRight}
            tone="slate"
          />
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : (
        <div className="space-y-6">
          {!perms.isSantri && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-slate-900">
                  Akun Saldo Per Santri <span className="text-xs font-normal text-slate-500">(Klik baris untuk menyaring mutasi)</span>
                </h3>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama atau NIS santri..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
              {filteredSantri.length === 0 ? (
                <EmptyState title="Santri Tidak Ditemukan" description="Tidak ada akun saldo yang cocok." />
              ) : (
                <DataTable
                  data={filteredSantri}
                  columns={santriColumns}
                  rowKey={(s) => s.santri_id}
                  pageSize={8}
                  onRowClick={(s) => setSelectedSantriId((prev) => (prev === s.santri_id ? '' : s.santri_id))}
                />
              )}
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Riwayat Mutasi Saldo
                {selectedSantriId && (
                  <button
                    type="button"
                    onClick={() => setSelectedSantriId('')}
                    className="ml-3 text-xs font-medium text-emerald-700 hover:underline"
                  >
                    Tampilkan Semua Santri
                  </button>
                )}
              </h3>
            </div>
            {mutasi.length === 0 ? (
              <EmptyState
                title="Belum Ada Mutasi Saldo"
                description="Mutasi tercatat otomatis setelah setoran diverifikasi atau pencairan diselesaikan."
              />
            ) : (
              <DataTable data={mutasi} columns={mutasiColumns} rowKey={(m) => m.mutation_id} pageSize={10} />
            )}
          </div>
        </div>
      )}

      {/* Koreksi Saldo Modal */}
      {koreksiOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={handleSubmitKoreksi}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Transaksi Koreksi Saldo</h3>
              <button
                type="button"
                onClick={() => setKoreksiOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Saldo tidak dapat diubah secara langsung. Setiap penyesuaian menghasilkan transaksi koreksi resmi dan tercatat di log audit.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Santri *</label>
              <select
                required
                value={koreksiSantri}
                onChange={(e) => setKoreksiSantri(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Pilih Santri...</option>
                {overview?.items.map((s) => (
                  <option key={s.santri_id} value={s.santri_id}>
                    {s.nis} — {s.nama} ({formatIDR(s.saldo_terakhir)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Arah Penyesuaian</label>
                <select
                  value={koreksiArah}
                  onChange={(e) => setKoreksiArah(e.target.value as 'TAMBAH' | 'KURANG')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="TAMBAH">Tambah (+)</option>
                  <option value="KURANG">Kurangi (-)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nominal (Rp) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={koreksiNominal}
                  onChange={(e) => setKoreksiNominal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alasan Wajib Koreksi *</label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={koreksiAlasan}
                onChange={(e) => setKoreksiAlasan(e.target.value)}
                placeholder="Contoh: Koreksi selisih pencatatan setoran tunai tgl 01/12/2026"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setKoreksiOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={koreksiLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
              >
                {koreksiLoading ? 'Memproses...' : 'Catat Koreksi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
