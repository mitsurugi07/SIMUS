import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  Users,
  TrendingUp,
  TrendingDown,
  Activity,
  Clock,
  ArrowRight,
  RefreshCw,
  IdCard,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { laporanService } from '../services/laporanService';
import { DashboardData } from '../types';
import { formatDateID, formatIDR } from '../utils/format';
import { StatCard } from '../components/dashboard/StatCard';
import { StatusLabel } from '../components/ui/StatusLabel';
import { CardGridSkeleton, EmptyState, ErrorState } from '../components/ui/StateViews';
import { usePermissions } from '../hooks/usePermissions';
import { useAuth } from '../contexts/AuthContext';
import { SocialMediaLinks } from '../components/ui/SocialMediaLinks';

export default function Dashboard() {
  const perms = usePermissions();
  const { settings } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await laporanService.getDashboard();
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <CardGridSkeleton count={6} />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Data dashboard tidak tersedia.'} onRetry={loadDashboard} />;
  }

  const { kpi, chart_bulanan, transaksi_terbaru, pengajuan_terbaru } = data;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {perms.isSantri ? 'Ringkasan Uang Saku Pribadi' : 'Ringkasan Keuangan Santri'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {perms.isSantri
              ? 'Pantau saldo terkini, riwayat setoran, dan status pengajuan pencairan Anda.'
              : 'Ikhtisar saldo, arus kas bulanan, transaksi hari ini, dan antrean persetujuan.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {perms.isSantri && (
            <Link
              to="/kartu-santri"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
            >
              <IdCard className="w-3.5 h-3.5" />
              <span>Kartu Anggota Saya</span>
            </Link>
          )}
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Muat Ulang Data</span>
          </button>
        </div>
      </div>

      {/* 6 KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          label={perms.isSantri ? 'Saldo Pribadi Saat Ini' : 'Total Saldo Seluruh Santri'}
          value={formatIDR(kpi.total_saldo)}
          subtext="Terhitung dari buku mutasi sah"
          icon={Wallet}
          tone="emerald"
        />
        <StatCard
          label="Total Pemasukan Bulan Ini"
          value={formatIDR(kpi.pemasukan_bulan_ini)}
          subtext="Setoran berstatus Terverifikasi"
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard
          label="Total Pengeluaran Bulan Ini"
          value={formatIDR(kpi.pengeluaran_bulan_ini)}
          subtext="Pencairan berstatus Selesai"
          icon={TrendingDown}
          tone="slate"
        />
        {!perms.isSantri && (
          <StatCard
            label="Jumlah Santri Aktif"
            value={String(kpi.santri_aktif)}
            subtext="Terdaftar dalam sistem aktif"
            icon={Users}
            tone="default"
          />
        )}
        <StatCard
          label="Jumlah Transaksi Hari Ini"
          value={String(kpi.transaksi_hari_ini)}
          subtext={`Tanggal ${formatDateID(new Date())}`}
          icon={Activity}
          tone="default"
        />
        <StatCard
          label="Menunggu Persetujuan"
          value={String(kpi.menunggu_persetujuan)}
          subtext="Pengajuan pencairan terbuka"
          icon={Clock}
          tone={kpi.menunggu_persetujuan > 0 ? 'amber' : 'default'}
        />
      </div>

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Arus Pemasukan & Pengeluaran</h3>
              <p className="text-xs text-slate-500">Perbandingan nominal terverifikasi 6 bulan terakhir</p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart_bulanan} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bulan" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}rb`}
                />
                <Tooltip
                  formatter={(value: any) => formatIDR(Number(value))}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="pemasukan"
                  name="Pemasukan"
                  stroke="#047857"
                  fill="#10B981"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="pengeluaran"
                  name="Pengeluaran"
                  stroke="#475569"
                  fill="#94A3B8"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Volume Transaksi Bulanan</h3>
            <p className="text-xs text-slate-500">Jumlah transaksi sah per bulan</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart_bulanan} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bulan" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="jumlah_transaksi"
                  name="Jumlah Transaksi"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Latest Transactions & Latest Withdrawal Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Transaksi Terbaru</h3>
            <Link
              to="/transaksi"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {transaksi_terbaru.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum Ada Transaksi"
                description="Transaksi setoran dan pencairan yang tercatat akan tampil di sini."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">Santri</th>
                    <th className="px-4 py-2.5">Jenis</th>
                    <th className="px-4 py-2.5 text-right">Nominal</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {transaksi_terbaru.map((tx) => (
                    <tr key={tx.transaction_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateID(tx.tanggal)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{tx.nama_santri}</p>
                        <p className="text-[11px] font-mono text-slate-500">{tx.transaction_id}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{tx.jenis_transaksi}</td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          tx.jenis_transaksi === 'SETORAN' ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {tx.jenis_transaksi === 'SETORAN' ? '+' : '-'}
                        {formatIDR(Math.abs(tx.nominal))}
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel status={tx.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Pengajuan Pencairan Terbaru</h3>
            <Link
              to="/pencairan"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
            >
              <span>Kelola</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {pengajuan_terbaru.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Tidak Ada Pengajuan"
                description="Belum ada pengajuan pencairan uang saku yang masuk."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pengajuan_terbaru.map((req) => (
                <div key={req.request_id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{req.nama_santri}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{req.keperluan}</p>
                    <p className="text-[11px] font-mono text-slate-400 mt-1">
                      {req.request_id} · {formatDateID(req.tanggal_pengajuan)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1.5">
                    <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                      {formatIDR(req.nominal)}
                    </p>
                    <StatusLabel status={req.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <SocialMediaLinks
        variant="card"
        pondokName={settings.nama_pondok}
        instagram={settings.sosmed_instagram}
        tiktok={settings.sosmed_tiktok}
        youtube={settings.sosmed_youtube}
      />
    </div>
  );
}
