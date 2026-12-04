import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  FileBarChart2,
  ShieldAlert,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  KeyRound,
  ChevronDown,
  IdCard,
  Camera,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { usePermissions } from '../../hooks/usePermissions';
import { ROLE_LABELS, formatDateTimeID } from '../../utils/format';
import { authService } from '../../services/authService';
import { isUsingGoogleAppsScript } from '../../config/apiConfig';
import { compressSquareAvatar } from '../../utils/imageCompress';
import { LogoPondok } from '../ui/LogoPondok';
import { SocialMediaLinks } from '../ui/SocialMediaLinks';
import { UserAvatar } from '../ui/UserAvatar';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, settings, logout, refreshUser } = useAuth();
  const { notifications, unreadCount, markAllRead, notify } = useNotification();
  const perms = usePermissions();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passLoading, setPassLoading] = useState(false);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileFotoUrl, setProfileFotoUrl] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const navItems: NavItem[] = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, visible: true },
    { to: '/santri', label: 'Data Santri', icon: Users, visible: perms.canAccessSantriMenu },
    { to: '/kartu-santri', label: 'Kartu Anggota', icon: IdCard, visible: true },
    { to: '/saldo', label: 'Manajemen Saldo', icon: Wallet, visible: true },
    { to: '/setoran', label: 'Penerimaan Setoran', icon: ArrowDownToLine, visible: perms.canInputSetoran || perms.canVerifySetoran },
    { to: '/pencairan', label: 'Pencairan Uang Saku', icon: ArrowUpFromLine, visible: true },
    { to: '/transaksi', label: 'Riwayat Transaksi', icon: History, visible: true },
    { to: '/laporan', label: 'Laporan Keuangan', icon: FileBarChart2, visible: perms.canAccessLaporan },
    { to: '/pengawasan', label: 'Pengawasan & Audit', icon: ShieldAlert, visible: perms.canAccessAudit },
    { to: '/pengaturan', label: 'Pengaturan', icon: Settings, visible: perms.canAccessPengaturan },
  ].filter((item) => item.visible);

  const activeNav = navItems.find((n) => location.pathname.startsWith(n.to));

  const openProfileModal = () => {
    setProfileOpen(false);
    setMobileOpen(false);
    setProfileName(user?.full_name || '');
    setProfileFotoUrl(user?.foto_url || '');
    setProfileModalOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressSquareAvatar(file);
      setProfileFotoUrl(compressed);
      notify('Foto Siap Disimpan', 'Klik "Simpan Profil" untuk menerapkan foto profil baru.', 'info');
    } catch (err: any) {
      notify('Gagal Memproses Foto', err.message, 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileName.trim().length < 2) {
      notify('Validasi Gagal', 'Nama lengkap minimal 2 karakter.', 'error');
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await authService.updateOwnProfile({
        full_name: profileName.trim(),
        foto_url: profileFotoUrl.trim(),
      });
      await refreshUser();
      setProfileModalOpen(false);
      if (isUsingGoogleAppsScript() && profileFotoUrl.trim() && !updated.foto_url) {
        notify(
          'Backend Google Apps Script Belum Diperbarui',
          'Foto profil belum tersimpan di Google Sheets. Perbarui Database.gs, Auth.gs, & Code.gs lalu Deploy New version.',
          'error'
        );
      } else {
        notify('Profil Diperbarui', 'Foto profil dan identitas akun Anda telah disimpan.', 'success');
      }
    } catch (err: any) {
      notify('Gagal Menyimpan Profil', err.message, 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) {
      notify('Validasi Gagal', 'Password baru minimal 6 karakter.', 'error');
      return;
    }
    setPassLoading(true);
    try {
      await authService.changePassword(oldPass, newPass);
      notify('Password Diperbarui', 'Password akun Anda berhasil diubah.', 'success');
      setPasswordModalOpen(false);
      setOldPass('');
      setNewPass('');
    } catch (err: any) {
      notify('Gagal Ubah Password', err.message, 'error');
    } finally {
      setPassLoading(false);
    }
  };

  const isUploadedDataUri = /^data:image\//i.test(profileFotoUrl.trim());

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center gap-3">
        <LogoPondok logoUrl={settings.logo_url} sizeClass="w-9 h-9" />
        <div className="min-w-0">
          <p className="text-base font-bold tracking-tight text-slate-900 truncate">SIMUS</p>
          <p className="text-xs text-slate-500 truncate">{settings.nama_pondok || 'Pondok Pesantren'}</p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu Utama">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
        {user && (
          <button
            type="button"
            onClick={openProfileModal}
            className="w-full flex items-center gap-2.5 p-2 -mx-1 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 transition-colors text-left"
            title="Ubah foto & profil akun"
          >
            <UserAvatar name={user.full_name} fotoUrl={user.foto_url} sizeClass="w-9 h-9" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 truncate">{user.full_name}</p>
              <p className="text-[11px] text-slate-500 truncate">{ROLE_LABELS[user.role]}</p>
            </div>
            <Camera className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        )}

        {(settings.sosmed_instagram || settings.sosmed_tiktok || settings.sosmed_youtube) && (
          <div className="pt-2 border-t border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500 mb-1.5">Media Sosial Pondok</p>
            <SocialMediaLinks
              instagram={settings.sosmed_instagram}
              tiktok={settings.sosmed_tiktok}
              youtube={settings.sosmed_youtube}
            />
          </div>
        )}

        <div className="text-[11px] text-slate-500">
          Tahun Ajaran {settings.tahun_ajaran || '2025/2026'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 no-print">
        <div className="fixed inset-y-0 left-0 w-64">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-64 z-50">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Buka navigasi"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
              <span className="hidden sm:inline whitespace-nowrap">SIMUS</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {activeNav?.label || 'Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Notification Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setProfileOpen(false);
                  if (!notifOpen) markAllRead();
                }}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Notifikasi"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-600" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">Notifikasi Aktivitas</span>
                    <span className="text-xs text-slate-500">{notifications.length} item</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">
                        Belum ada notifikasi baru pada sesi ini.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-3.5 text-xs">
                          <p className="font-semibold text-slate-900">{n.title}</p>
                          <p className="text-slate-600 mt-0.5">{n.message}</p>
                          <p className="text-slate-400 font-mono mt-1">{formatDateTimeID(n.timestamp)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <UserAvatar name={user?.full_name} fotoUrl={user?.foto_url} sizeClass="w-8 h-8" />
                <div className="hidden sm:block text-left max-w-[160px]">
                  <p className="text-xs font-semibold text-slate-900 truncate">{user?.full_name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {user ? ROLE_LABELS[user.role] : ''}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
                    <UserAvatar
                      name={user?.full_name}
                      fotoUrl={user?.foto_url}
                      sizeClass="w-10 h-10"
                      textClass="text-sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{user?.full_name}</p>
                      <p className="text-xs text-slate-500 font-mono truncate">@{user?.username}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openProfileModal}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Camera className="w-4 h-4 text-emerald-700" />
                    <span>Foto &amp; Profil Akun</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setPasswordModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <KeyRound className="w-4 h-4 text-slate-500" />
                    <span>Ubah Password</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-700 hover:bg-red-50"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Edit Own Profile & Photo Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 no-print">
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Foto &amp; Profil Akun</h3>
                <p className="text-xs text-slate-500 font-mono">
                  @{user?.username} · {user ? ROLE_LABELS[user.role] : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <UserAvatar
                name={profileName || user?.full_name}
                fotoUrl={profileFotoUrl}
                sizeClass="w-16 h-16"
                roundedClass="rounded-xl"
                textClass="text-lg"
              />
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Foto</span>
                    <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                  </label>
                  {profileFotoUrl && (
                    <button
                      type="button"
                      onClick={() => setProfileFotoUrl('')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Foto otomatis diringkas agar tersimpan cepat di database &amp; Google Sheets.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Atau URL Foto Profil Eksternal
              </label>
              {isUploadedDataUri ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center justify-between gap-2">
                  <span>Foto hasil unggahan siap disimpan.</span>
                  <button
                    type="button"
                    onClick={() => setProfileFotoUrl('')}
                    className="text-emerald-700 font-semibold hover:underline shrink-0"
                  >
                    Ganti URL
                  </button>
                </div>
              ) : (
                <input
                  type="url"
                  value={profileFotoUrl}
                  onChange={(e) => setProfileFotoUrl(e.target.value)}
                  placeholder="https://... atau link Google Drive"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Tampilan</label>
              <input
                type="text"
                required
                minLength={2}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={profileSaving}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
              >
                {profileSaving ? 'Menyimpan...' : 'Simpan Profil'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Password Modal */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 no-print">
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Ubah Password Akun</h3>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password Lama</label>
              <input
                type="password"
                required
                value={oldPass}
                onChange={(e) => setOldPass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password Baru (min. 6 karakter)</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={passLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
              >
                {passLoading ? 'Menyimpan...' : 'Simpan Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
