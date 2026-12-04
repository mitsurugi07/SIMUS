import { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, AlertTriangle, Search, FileText, RefreshCw } from 'lucide-react';
import { laporanService } from '../services/laporanService';
import { ActivityLog, AuditReport } from '../types';
import { formatDateTimeID, formatIDR, formatDateID } from '../utils/format';
import { StatCard } from '../components/dashboard/StatCard';
import { DataTable, ColumnDef } from '../components/tables/DataTable';
import { StatusLabel } from '../components/ui/StatusLabel';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/StateViews';

export default function Pengawasan() {
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [modul, setModul] = useState('');
  const [activeTab, setActiveTab] = useState<'logs' | 'rekonsiliasi' | 'duplikat' | 'koreksi'>('logs');

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [auditRes, logRes] = await Promise.all([
        laporanService.getAuditReport(),
        laporanService.getActivityLogs({
          modul: modul || undefined,
          search: search.trim() || undefined,
        }),
      ]);
      setAudit(auditRes);
      setLogs(logRes);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data audit.');
    } finally {
      setLoading(false);
    }
  }, [modul, search]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  const logColumns: ColumnDef<ActivityLog>[] = [
    {
      key: 'timestamp',
      header: 'Waktu',
      sortable: true,
      sortValue: (l) => l.timestamp,
      render: (l) => (
        <span className="font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
          {formatDateTimeID(l.timestamp)}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Pengguna',
      render: (l) => (
        <div>
          <p className="font-medium text-slate-900">{l.actor_name || l.user_id}</p>
          <p className="text-[11px] font-mono text-slate-500">{l.actor_role}</p>
        </div>
      ),
    },
    {
      key: 'modul',
      header: 'Modul & Aktivitas',
      render: (l) => (
        <div>
          <p className="text-xs font-semibold text-emerald-800">{l.modul} · {l.aktivitas}</p>
          <p className="text-xs text-slate-600">{l.detail}</p>
        </div>
      ),
    },
    {
      key: 'ip',
      header: 'Sumber',
      render: (l) => <span className="font-mono text-xs text-slate-400">{l.ip_address}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pengawasan & Audit Sistem</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Log aktivitas bersifat permanen (append-only), dilengkapi rekonsiliasi saldo dan deteksi transaksi ganda.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAudit}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Periksa Ulang Audit</span>
        </button>
      </div>

      {audit && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="Total Selisih Kas (Rekonsiliasi)"
            value={formatIDR(audit.total_selisih_kas)}
            subtext={audit.total_selisih_kas === 0 ? 'Buku transaksi cocok 100% dengan mutasi' : 'Perlu pemeriksaan segera'}
            icon={ShieldCheck}
            tone={audit.total_selisih_kas === 0 ? 'emerald' : 'amber'}
          />
          <StatCard
            label="Indikasi Transaksi Ganda"
            value={String(audit.duplikat_transaksi.length)}
            subtext="Pengecekan kesamaan nominal & tanggal"
            icon={AlertTriangle}
            tone={audit.duplikat_transaksi.length > 0 ? 'amber' : 'default'}
          />
          <StatCard
            label="Riwayat Koreksi Saldo"
            value={String(audit.riwayat_koreksi.length)}
            subtext="Penyesuaian manual beralasan"
            icon={FileText}
            tone="default"
          />
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
          { id: 'logs', label: 'Log Aktivitas' },
          { id: 'rekonsiliasi', label: 'Rekonsiliasi Saldo' },
          { id: 'duplikat', label: 'Deteksi Transaksi Ganda' },
          { id: 'koreksi', label: 'Riwayat Koreksi' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as any)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAudit} />
      ) : activeTab === 'logs' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari aktivitas, nama petugas, atau detail..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <select
              value={modul}
              onChange={(e) => setModul(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">Semua Modul</option>
              <option value="AUTH">AUTH</option>
              <option value="SANTRI">SANTRI</option>
              <option value="SETORAN">SETORAN</option>
              <option value="PENCAIRAN">PENCAIRAN</option>
              <option value="SALDO">SALDO</option>
              <option value="PENGGUNA">PENGGUNA</option>
              <option value="PENGATURAN">PENGATURAN</option>
            </select>
          </div>
          {logs.length === 0 ? (
            <EmptyState title="Belum Ada Log" description="Tidak ada catatan aktivitas sesuai filter." />
          ) : (
            <DataTable data={logs} columns={logColumns} rowKey={(l) => l.log_id} pageSize={12} />
          )}
        </div>
      ) : activeTab === 'rekonsiliasi' && audit ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">NIS</th>
                <th className="px-4 py-3">Santri</th>
                <th className="px-4 py-3 text-right">Saldo Buku Transaksi</th>
                <th className="px-4 py-3 text-right">Saldo Mutasi</th>
                <th className="px-4 py-3 text-right">Selisih</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {audit.rekonsiliasi.map((r) => (
                <tr key={r.santri_id}>
                  <td className="px-4 py-3 font-mono text-slate-600">{r.nis}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.nama}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatIDR(r.saldo_buku_transaksi)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatIDR(r.saldo_mutasi)}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatIDR(r.selisih)}</td>
                  <td className="px-4 py-3"><StatusLabel status={r.status_rekonsiliasi} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'duplikat' && audit ? (
        audit.duplikat_transaksi.length === 0 ? (
          <EmptyState
            title="Tidak Ada Transaksi Ganda"
            description="Sistem tidak menemukan transaksi dengan santri, nominal, jenis, dan tanggal yang identik."
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">ID Awal</th>
                  <th className="px-4 py-3">ID Terindikasi Ganda</th>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audit.duplikat_transaksi.map((d) => (
                  <tr key={d.duplicate_id}>
                    <td className="px-4 py-3 font-mono text-xs">{d.original_id}</td>
                    <td className="px-4 py-3 font-mono text-xs text-amber-700 font-semibold">{d.duplicate_id}</td>
                    <td className="px-4 py-3">{d.jenis_transaksi}</td>
                    <td className="px-4 py-3 font-mono text-xs">{formatDateID(d.tanggal)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatIDR(d.nominal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : audit && audit.riwayat_koreksi.length === 0 ? (
        <EmptyState title="Belum Ada Koreksi Saldo" description="Belum pernah ada transaksi penyesuaian saldo." />
      ) : (
        audit && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">ID Koreksi</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Keterangan & Alasan</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audit.riwayat_koreksi.map((k) => (
                  <tr key={k.transaction_id}>
                    <td className="px-4 py-3 font-mono text-xs">{k.transaction_id}</td>
                    <td className="px-4 py-3 font-mono text-xs">{formatDateID(k.tanggal)}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{k.keterangan}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatIDR(k.nominal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
