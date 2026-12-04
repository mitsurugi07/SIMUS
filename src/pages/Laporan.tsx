import { useEffect, useState, useCallback } from 'react';
import { Download, Printer } from 'lucide-react';
import { laporanService } from '../services/laporanService';
import { AuditReport, Santri, Transaksi } from '../types';
import { exportToCSV, formatDateID, formatIDR, toInputDateISO } from '../utils/format';
import { usePermissions } from '../hooks/usePermissions';
import { useAuth } from '../contexts/AuthContext';
import { StatusLabel } from '../components/ui/StatusLabel';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/StateViews';

type ReportTab =
  | 'pemasukan_harian'
  | 'pengeluaran_harian'
  | 'bulanan'
  | 'tahunan'
  | 'saldo_semua'
  | 'per_santri'
  | 'per_petugas'
  | 'rekonsiliasi'
  | 'tertunda';

export default function Laporan() {
  const perms = usePermissions();
  const { user, settings } = useAuth();

  const [tab, setTab] = useState<ReportTab>(perms.isSantri ? 'per_santri' : 'pemasukan_harian');
  const [tanggal, setTanggal] = useState(toInputDateISO());
  const [bulan, setBulan] = useState(toInputDateISO().substring(0, 7));
  const [selectedSantri, setSelectedSantri] = useState(user?.santri_id || '');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [harianData, setHarianData] = useState<{
    total_pemasukan: number;
    total_pengeluaran: number;
    pemasukan: Transaksi[];
    pengeluaran: Transaksi[];
    tertunda: Transaksi[];
  } | null>(null);

  const [bulananData, setBulananData] = useState<{
    ringkasan_bulanan: { total_pemasukan: number; total_pengeluaran: number; jumlah_transaksi: number };
    ringkasan_tahunan: { total_pemasukan: number; total_pengeluaran: number; jumlah_transaksi: number };
    transaksi_bulanan: Transaksi[];
    rekap_petugas: Array<{
      petugas_id: string;
      petugas_nama: string;
      jumlah: number;
      total_setoran: number;
      total_pencairan: number;
    }>;
  } | null>(null);

  const [santriReport, setSantriReport] = useState<{
    daftar_saldo: Santri[];
    detail_santri: { santri: Santri; transaksi: Transaksi[]; mutasi: any[] } | null;
  } | null>(null);

  const [auditData, setAuditData] = useState<AuditReport | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (['pemasukan_harian', 'pengeluaran_harian', 'tertunda'].includes(tab)) {
        const res = await laporanService.getLaporanHarian(tanggal);
        setHarianData(res);
      } else if (['bulanan', 'tahunan', 'per_petugas'].includes(tab)) {
        const res = await laporanService.getLaporanBulanan(bulan, bulan.substring(0, 4));
        setBulananData(res);
      } else if (['saldo_semua', 'per_santri'].includes(tab)) {
        const sid = perms.isSantri ? user?.santri_id : selectedSantri || undefined;
        const res = await laporanService.getLaporanSantri(sid);
        setSantriReport(res);
        if (!selectedSantri && res.daftar_saldo.length > 0 && tab === 'per_santri') {
          setSelectedSantri(res.daftar_saldo[0].santri_id);
        }
      } else if (tab === 'rekonsiliasi') {
        const res = await laporanService.getAuditReport();
        setAuditData(res);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal memuat laporan.');
    } finally {
      setLoading(false);
    }
  }, [tab, tanggal, bulan, selectedSantri, perms.isSantri, user?.santri_id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const allReportTabs: Array<{ id: ReportTab; label: string; staffOnly?: boolean }> = [
    { id: 'pemasukan_harian', label: '1. Pemasukan Harian', staffOnly: true },
    { id: 'pengeluaran_harian', label: '2. Pengeluaran Harian', staffOnly: true },
    { id: 'bulanan', label: '3. Bulanan', staffOnly: true },
    { id: 'tahunan', label: '4. Tahunan', staffOnly: true },
    { id: 'saldo_semua', label: '5. Saldo Seluruh Santri', staffOnly: true },
    { id: 'per_santri', label: '6. Per Santri' },
    { id: 'per_petugas', label: '7. Per Petugas', staffOnly: true },
    { id: 'rekonsiliasi', label: '8. Rekonsiliasi Saldo', staffOnly: true },
    { id: 'tertunda', label: '9. Transaksi Tertunda', staffOnly: true },
  ];
  const reportTabs = allReportTabs.filter((t) => !t.staffOnly || perms.canAccessFullReports);

  const handleExport = () => {
    if (tab === 'pemasukan_harian' && harianData) {
      exportToCSV(
        `laporan-pemasukan-${tanggal}.csv`,
        ['ID Transaksi', 'Tanggal', 'Santri', 'Metode', 'Nominal', 'Keterangan'],
        harianData.pemasukan.map((t) => [t.transaction_id, formatDateID(t.tanggal), t.nama_santri || '', t.metode, t.nominal, t.keterangan])
      );
    } else if (tab === 'pengeluaran_harian' && harianData) {
      exportToCSV(
        `laporan-pengeluaran-${tanggal}.csv`,
        ['ID Transaksi', 'Tanggal', 'Santri', 'Nominal', 'Keterangan'],
        harianData.pengeluaran.map((t) => [t.transaction_id, formatDateID(t.tanggal), t.nama_santri || '', t.nominal, t.keterangan])
      );
    } else if (tab === 'tertunda' && harianData) {
      exportToCSV(
        `laporan-tertunda-${tanggal}.csv`,
        ['ID Transaksi', 'Tanggal', 'Santri', 'Nominal', 'Status'],
        harianData.tertunda.map((t) => [t.transaction_id, formatDateID(t.tanggal), t.nama_santri || '', t.nominal, t.status])
      );
    } else if (['bulanan', 'tahunan'].includes(tab) && bulananData) {
      exportToCSV(
        `laporan-bulanan-${bulan}.csv`,
        ['ID Transaksi', 'Tanggal', 'Santri', 'Jenis', 'Nominal', 'Status'],
        bulananData.transaksi_bulanan.map((t) => [t.transaction_id, formatDateID(t.tanggal), t.nama_santri || '', t.jenis_transaksi, t.nominal, t.status])
      );
    } else if (tab === 'per_petugas' && bulananData) {
      exportToCSV(
        `laporan-petugas-${bulan}.csv`,
        ['Petugas', 'Jumlah Transaksi', 'Total Setoran', 'Total Pencairan'],
        bulananData.rekap_petugas.map((p) => [p.petugas_nama, p.jumlah, p.total_setoran, p.total_pencairan])
      );
    } else if (tab === 'saldo_semua' && santriReport) {
      exportToCSV(
        `laporan-saldo-santri.csv`,
        ['NIS', 'Nama Santri', 'Kelas', 'Total Masuk', 'Total Keluar', 'Saldo Akhir'],
        santriReport.daftar_saldo.map((s) => [s.nis, s.nama, s.kelas, s.total_masuk || 0, s.total_keluar || 0, s.saldo_terakhir])
      );
    } else if (tab === 'per_santri' && santriReport?.detail_santri) {
      exportToCSV(
        `laporan-santri-${santriReport.detail_santri.santri.nis}.csv`,
        ['ID Transaksi', 'Tanggal', 'Jenis', 'Nominal', 'Status', 'Keterangan'],
        santriReport.detail_santri.transaksi.map((t) => [t.transaction_id, formatDateID(t.tanggal), t.jenis_transaksi, t.nominal, t.status, t.keterangan])
      );
    } else if (tab === 'rekonsiliasi' && auditData) {
      exportToCSV(
        `laporan-rekonsiliasi.csv`,
        ['NIS', 'Nama Santri', 'Saldo Buku Transaksi', 'Saldo Mutasi', 'Selisih', 'Status'],
        auditData.rekonsiliasi.map((r) => [r.nis, r.nama, r.saldo_buku_transaksi, r.saldo_mutasi, r.selisih, r.status_rekonsiliasi])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Laporan Keuangan</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Pelaporan resmi harian, bulanan, tahunan, per santri, per petugas, dan rekonsiliasi saldo.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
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
            <span>Cetak Laporan</span>
          </button>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-1.5 no-print">
        {reportTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-emerald-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Contextual Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4 no-print">
        {['pemasukan_harian', 'pengeluaran_harian', 'tertunda'].includes(tab) && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-700">Tanggal Laporan:</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        )}
        {['bulanan', 'tahunan', 'per_petugas'].includes(tab) && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-700">Periode Bulan:</label>
            <input
              type="month"
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        )}
        {tab === 'per_santri' && !perms.isSantri && santriReport && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-700">Pilih Santri:</label>
            <select
              value={selectedSantri}
              onChange={(e) => setSelectedSantri(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            >
              {santriReport.daftar_saldo.map((s) => (
                <option key={s.santri_id} value={s.santri_id}>
                  {s.nis} — {s.nama}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Print Header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <h1 className="text-lg font-bold">{settings.nama_pondok || 'Pondok Pesantren'}</h1>
        <p className="text-xs text-slate-600">
          {reportTabs.find((r) => r.id === tab)?.label} · Dicetak {formatDateID(new Date())}
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReport} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {tab === 'pemasukan_harian' && harianData && (
            <div>
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  Pemasukan Harian ({formatDateID(tanggal)})
                </span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  Total: {formatIDR(harianData.total_pemasukan)}
                </span>
              </div>
              {harianData.pemasukan.length === 0 ? (
                <div className="p-6"><EmptyState title="Nihil" description="Tidak ada pemasukan terverifikasi pada tanggal ini." /></div>
              ) : (
                <TxSimpleTable rows={harianData.pemasukan} />
              )}
            </div>
          )}

          {tab === 'pengeluaran_harian' && harianData && (
            <div>
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  Pengeluaran Harian ({formatDateID(tanggal)})
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  Total: {formatIDR(harianData.total_pengeluaran)}
                </span>
              </div>
              {harianData.pengeluaran.length === 0 ? (
                <div className="p-6"><EmptyState title="Nihil" description="Tidak ada pencairan selesai pada tanggal ini." /></div>
              ) : (
                <TxSimpleTable rows={harianData.pengeluaran} />
              )}
            </div>
          )}

          {tab === 'tertunda' && harianData && (
            <div>
              <div className="px-5 py-4 border-b border-slate-200">
                <span className="text-sm font-semibold text-slate-900">
                  Transaksi Menunggu Verifikasi ({formatDateID(tanggal)})
                </span>
              </div>
              {harianData.tertunda.length === 0 ? (
                <div className="p-6"><EmptyState title="Bersih" description="Tidak ada transaksi tertunda pada tanggal ini." /></div>
              ) : (
                <TxSimpleTable rows={harianData.tertunda} />
              )}
            </div>
          )}

          {['bulanan', 'tahunan'].includes(tab) && bulananData && (
            <div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-200 bg-slate-50/60">
                <div>
                  <p className="text-xs text-slate-500">
                    {tab === 'tahunan' ? `Pemasukan Tahun ${bulan.substring(0, 4)}` : `Pemasukan Bulan ${bulan}`}
                  </p>
                  <p className="text-lg font-bold font-mono text-emerald-700 tabular-nums mt-0.5">
                    {formatIDR(
                      tab === 'tahunan'
                        ? bulananData.ringkasan_tahunan.total_pemasukan
                        : bulananData.ringkasan_bulanan.total_pemasukan
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">
                    {tab === 'tahunan' ? `Pengeluaran Tahun ${bulan.substring(0, 4)}` : `Pengeluaran Bulan ${bulan}`}
                  </p>
                  <p className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                    {formatIDR(
                      tab === 'tahunan'
                        ? bulananData.ringkasan_tahunan.total_pengeluaran
                        : bulananData.ringkasan_bulanan.total_pengeluaran
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Transaksi</p>
                  <p className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                    {tab === 'tahunan'
                      ? bulananData.ringkasan_tahunan.jumlah_transaksi
                      : bulananData.ringkasan_bulanan.jumlah_transaksi}
                  </p>
                </div>
              </div>
              <TxSimpleTable rows={bulananData.transaksi_bulanan} />
            </div>
          )}

          {tab === 'per_petugas' && bulananData && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-4 py-3">Nama Petugas</th>
                    <th className="px-4 py-3 text-right">Jumlah Transaksi</th>
                    <th className="px-4 py-3 text-right">Total Setoran</th>
                    <th className="px-4 py-3 text-right">Total Pencairan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bulananData.rekap_petugas.map((p) => (
                    <tr key={p.petugas_id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{p.petugas_nama}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{p.jumlah}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">{formatIDR(p.total_setoran)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">{formatIDR(p.total_pencairan)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'saldo_semua' && santriReport && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-4 py-3">NIS</th>
                    <th className="px-4 py-3">Nama Santri</th>
                    <th className="px-4 py-3">Kelas</th>
                    <th className="px-4 py-3 text-right">Total Masuk</th>
                    <th className="px-4 py-3 text-right">Total Keluar</th>
                    <th className="px-4 py-3 text-right">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {santriReport.daftar_saldo.map((s) => (
                    <tr key={s.santri_id}>
                      <td className="px-4 py-3 font-mono text-slate-600">{s.nis}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{s.nama}</td>
                      <td className="px-4 py-3 text-slate-600">{s.kelas}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">{formatIDR(s.total_masuk)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{formatIDR(s.total_keluar)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">{formatIDR(s.saldo_terakhir)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'per_santri' && santriReport?.detail_santri && (
            <div>
              <div className="p-5 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{santriReport.detail_santri.santri.nama}</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    NIS {santriReport.detail_santri.santri.nis} · {santriReport.detail_santri.santri.kelas} · {santriReport.detail_santri.santri.kamar}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Saldo Akhir</p>
                  <p className="text-xl font-bold font-mono text-emerald-800 tabular-nums">
                    {formatIDR(santriReport.detail_santri.santri.saldo_terakhir)}
                  </p>
                </div>
              </div>
              <TxSimpleTable rows={santriReport.detail_santri.transaksi} />
            </div>
          )}

          {tab === 'rekonsiliasi' && auditData && (
            <div className="overflow-x-auto">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">Rekonsiliasi Buku Transaksi vs Mutasi Saldo</span>
                <span className="font-mono font-semibold text-sm text-slate-900">
                  Total Selisih: {formatIDR(auditData.total_selisih_kas)}
                </span>
              </div>
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-4 py-3">NIS</th>
                    <th className="px-4 py-3">Nama Santri</th>
                    <th className="px-4 py-3 text-right">Buku Transaksi</th>
                    <th className="px-4 py-3 text-right">Mutasi Saldo</th>
                    <th className="px-4 py-3 text-right">Selisih</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditData.rekonsiliasi.map((r) => (
                    <tr key={r.santri_id}>
                      <td className="px-4 py-3 font-mono text-slate-600">{r.nis}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{r.nama}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatIDR(r.saldo_buku_transaksi)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatIDR(r.saldo_mutasi)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatIDR(r.selisih)}</td>
                      <td className="px-4 py-3"><StatusLabel status={r.status_rekonsiliasi} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TxSimpleTable({ rows }: { rows: Transaksi[] }) {
  if (rows.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-slate-500">
        Tidak ada transaksi pada periode ini.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <th className="px-4 py-3">ID Transaksi</th>
            <th className="px-4 py-3">Tanggal</th>
            <th className="px-4 py-3">Santri</th>
            <th className="px-4 py-3">Jenis & Keterangan</th>
            <th className="px-4 py-3 text-right">Nominal</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((t) => (
            <tr key={t.transaction_id}>
              <td className="px-4 py-3 font-mono text-xs text-slate-700">{t.transaction_id}</td>
              <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">{formatDateID(t.tanggal)}</td>
              <td className="px-4 py-3 font-medium text-slate-900">{t.nama_santri}</td>
              <td className="px-4 py-3 text-xs text-slate-600">{t.jenis_transaksi} — {t.keterangan}</td>
              <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatIDR(t.nominal)}</td>
              <td className="px-4 py-3"><StatusLabel status={t.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
