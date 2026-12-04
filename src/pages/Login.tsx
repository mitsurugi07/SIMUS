import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  User as UserIcon,
  Link2,
  Check,
  ArrowRight,
  ShieldCheck,
  Wallet,
  FileSpreadsheet,
  AlertCircle,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNotification } from '../contexts/NotificationContext';
import { getApiUrl, getStoredGasUrl, isUsingGoogleAppsScript, setStoredGasUrl } from '../config/apiConfig';
import { callApi } from '../services/api';
import { LogoPondok } from '../components/ui/LogoPondok';
import { SocialMediaLinks } from '../components/ui/SocialMediaLinks';

export default function Login() {
  const { login, settings, refreshSettings } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [showApiConfig, setShowApiConfig] = useState(false);
  const [gasUrl, setGasUrl] = useState(getStoredGasUrl());
  const [urlSaved, setUrlSaved] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connMsg, setConnMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const namaPondok = settings.nama_pondok || 'Pondok Pesantren Darul Hikmah';
  const alamatPondok = settings.alamat_pondok || '';
  const tahunAjaran = settings.tahun_ajaran || '2025/2026';
  const hasSocialLinks = Boolean(
    settings.sosmed_instagram || settings.sosmed_tiktok || settings.sosmed_youtube
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const loggedUser = await login(username.trim(), password);
      notify('Berhasil Masuk', `Selamat datang, ${loggedUser.full_name}.`, 'success');
      navigate('/dashboard');
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal masuk. Periksa kembali username dan password.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveApiUrl = async () => {
    setConnMsg(null);
    setStoredGasUrl(gasUrl);
    setUrlSaved(true);
    await refreshSettings();
    setTimeout(() => setUrlSaved(false), 2000);
  };

  const handleResetLocalApi = async () => {
    setGasUrl('');
    setStoredGasUrl('');
    setConnMsg({ ok: true, text: 'Dikembalikan ke server lokal (/api/gas).' });
    await refreshSettings();
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnMsg(null);
    try {
      const target = gasUrl.trim() || getApiUrl();
      await callApi('publicSettings', {}, { skipAuth: true, overrideUrl: target });
      setConnMsg({ ok: true, text: `Koneksi berhasil ke ${target}` });
    } catch (err: any) {
      setConnMsg({ ok: false, text: err.message || 'Gagal terhubung ke endpoint.' });
    } finally {
      setTestingConn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Mobile Visual Header Banner */}
      <div className="lg:hidden relative h-44 sm:h-52 bg-emerald-950 overflow-hidden shrink-0">
        {!imgFailed ? (
          <img
            src="/src/assets/images/pesantren_courtyard_login_1796324204842.jpg"
            alt={`Lingkungan ${namaPondok}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-emerald-950/60 to-slate-950/30 flex flex-col justify-end p-5 text-white">
          <div className="flex items-center gap-3">
            <LogoPondok
              logoUrl={settings.logo_url}
              sizeClass="w-11 h-11 ring-2 ring-white/25 shadow-md"
            />
            <div className="min-w-0">
              <p className="text-xs text-emerald-200 font-medium">
                SIMUS · Tahun Ajaran {tahunAjaran}
              </p>
              <p className="text-base font-bold tracking-tight text-white truncate">
                {namaPondok}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Left Form Column */}
      <div className="lg:col-span-5 flex-1 flex flex-col justify-between bg-white px-6 py-8 sm:px-12 lg:px-14 xl:px-16 border-r border-slate-200">
        {/* Desktop Brand Lockup */}
        <div className="hidden lg:flex items-center gap-3.5">
          <LogoPondok
            logoUrl={settings.logo_url}
            sizeClass="w-11 h-11 ring-1 ring-slate-200 shadow-xs"
          />
          <div className="min-w-0">
            <p className="text-base font-bold text-slate-900 tracking-tight leading-tight">
              SIMUS
            </p>
            <p className="text-xs text-slate-500 truncate mt-0.5">{namaPondok}</p>
          </div>
        </div>

        {/* Main Auth Content */}
        <div className="max-w-md w-full mx-auto my-auto py-4 lg:py-8 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-emerald-800">
                {settings.login_form_kicker || 'Sistem Uang Saku Santri'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Tahun Ajaran {tahunAjaran}</span>
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight leading-tight text-balance">
              {settings.login_form_title || 'Masuk ke Portal Keuangan Pondok'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {settings.login_form_subtitle ||
                'Kelola setoran wali santri, pencairan uang saku harian, mutasi saldo, dan laporan keuangan secara aman.'}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Username Akun
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username Anda"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 bg-slate-50/40 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-10 pr-11 py-2.5 rounded-lg border border-slate-300 bg-slate-50/40 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1.5 rounded-md transition-colors"
                  aria-label="Tampilkan atau sembunyikan password"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 rounded-lg bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 active:scale-[0.99] transition-all disabled:opacity-60 inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <span>{loading ? 'Memverifikasi Akun...' : 'Masuk ke SIMUS'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Official Pondok Social Media */}
          {hasSocialLinks && (
            <div className="rounded-xl bg-gradient-to-br from-emerald-50/90 via-white to-amber-50/60 border border-emerald-200/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-emerald-950">
                  Ikuti Media Sosial Resmi Pondok
                </p>
                <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                  Kanal Resmi
                </span>
              </div>
              <SocialMediaLinks
                variant="login"
                instagram={settings.sosmed_instagram}
                tiktok={settings.sosmed_tiktok}
                youtube={settings.sosmed_youtube}
              />
            </div>
          )}

          {/* Collapsible Endpoint Config */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowApiConfig(!showApiConfig)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-emerald-800 transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Pengaturan Koneksi Database</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    showApiConfig ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <span className="text-[11px] font-mono text-slate-500">
                {isUsingGoogleAppsScript() ? 'Google Sheets' : 'Server Lokal'}
              </span>
            </div>

            {showApiConfig && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tempel URL Web App Google Apps Script (<code className="font-mono">/exec</code>) untuk tersambung ke Google Sheets, atau kosongkan untuk server lokal.
                </p>
                <input
                  type="url"
                  value={gasUrl}
                  onChange={(e) => setGasUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveApiUrl}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    {urlSaved && <Check className="w-3.5 h-3.5" />}
                    <span>{urlSaved ? 'Tersimpan' : 'Simpan URL'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={testingConn}
                    onClick={handleTestConnection}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    {testingConn ? 'Menguji...' : 'Uji Koneksi'}
                  </button>
                  {gasUrl && (
                    <button
                      type="button"
                      onClick={handleResetLocalApi}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                    >
                      Pakai Server Lokal
                    </button>
                  )}
                </div>
                {connMsg && (
                  <p className={`text-xs ${connMsg.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                    {connMsg.text}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Subtle Institutional Footer */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="truncate">{alamatPondok || namaPondok}</span>
          <span className="whitespace-nowrap">Akses dikelola Admin Pesantren</span>
        </div>
      </div>

      {/* Right Editorial Showcase Column */}
      <div className="hidden lg:flex lg:col-span-7 relative bg-emerald-950 overflow-hidden items-stretch">
        {!imgFailed ? (
          <img
            src="/src/assets/images/pesantren_courtyard_login_1796324204842.jpg"
            alt={`Halaman ${namaPondok}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-900" />
        )}

        {/* Subtle Islamic Geometric Lattice Hairline Accent */}
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-[0.06] pointer-events-none text-emerald-100"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="pesantren-lattice" width="64" height="64" patternUnits="userSpaceOnUse">
              <path
                d="M32 0L64 32L32 64L0 32Z M16 16H48V48H16Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pesantren-lattice)" />
        </svg>

        {/* Measured Contrast Scrim */}
        <div className="relative z-10 w-full flex flex-col justify-between p-12 xl:p-16 bg-gradient-to-t from-slate-950/92 via-emerald-950/55 to-slate-950/45 text-white">
          {/* Top Metadata Strip */}
          <div className="flex items-center justify-between gap-4 text-xs text-emerald-100/90">
            <div className="flex items-center gap-2.5">
              <span className="font-semibold tracking-wide text-white">{namaPondok}</span>
              <span aria-hidden="true" className="text-emerald-300/60">·</span>
              <span>Tahun Ajaran {tahunAjaran}</span>
            </div>
            <span className="text-emerald-200/80">Transparan &amp; Akuntabel</span>
          </div>

          {/* Bottom Editorial Anchor */}
          <div className="space-y-8 max-w-2xl">
            <div className="space-y-3">
              <p className="text-xs font-medium text-emerald-300 tracking-wide">
                {settings.login_hero_kicker || 'Tata Kelola Keuangan Pesantren Modern'}
              </p>
              <h2 className="text-3xl xl:text-4xl font-bold leading-tight tracking-tight text-white text-balance">
                {settings.login_hero_title || 'Amanah Mengelola Simpanan dan Uang Saku Santri'}
              </h2>
              <p className="text-sm xl:text-base text-slate-200/90 leading-relaxed max-w-xl">
                {settings.login_hero_subtitle ||
                  'Dirancang khusus untuk pengurus pondok pesantren, bendahara, kasir, pengawas, dan wali santri agar setiap rupiah tercatat rapi dan mudah diaudit.'}
              </p>
            </div>

            {/* 3 Architectural Pillars separated cleanly */}
            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
              <div className="space-y-1.5">
                <ShieldCheck className="w-5 h-5 text-emerald-300" />
                <p className="text-sm font-semibold text-white">Setoran Terverifikasi</p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Verifikasi setoran beserta bukti transfer sebelum saldo bertambah.
                </p>
              </div>
              <div className="space-y-1.5">
                <Wallet className="w-5 h-5 text-emerald-300" />
                <p className="text-sm font-semibold text-white">Pencairan Terkendali</p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Batas harian terukur, persetujuan admin, dan struk kasir siap cetak.
                </p>
              </div>
              <div className="space-y-1.5">
                <FileSpreadsheet className="w-5 h-5 text-emerald-300" />
                <p className="text-sm font-semibold text-white">Audit Google Sheets</p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Mutasi saldo otomatis dengan log aktivitas dan rekonsiliasi real-time.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
