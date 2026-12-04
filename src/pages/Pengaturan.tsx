import React, { useEffect, useState, useCallback } from 'react';
import { Save, Download, Plus, Ban, CheckCircle2, Link2, X, Upload, RotateCcw, Pencil, Trash2, CalendarX2, UserX } from 'lucide-react';
import { laporanService } from '../services/laporanService';
import { authService } from '../services/authService';
import { santriService } from '../services/santriService';
import { KategoriItem, Santri, User, UserRole } from '../types';
import { ROLE_LABELS, formatDateTimeID } from '../utils/format';
import { compressSquareAvatar } from '../utils/imageCompress';
import { useAuth } from '../contexts/AuthContext';
import { useNotification } from '../contexts/NotificationContext';
import { getApiUrl, getStoredGasUrl, setStoredGasUrl } from '../config/apiConfig';
import { StatusLabel } from '../components/ui/StatusLabel';
import { ErrorState, TableSkeleton } from '../components/ui/StateViews';
import { LogoPondok } from '../components/ui/LogoPondok';
import { SocialMediaLinks } from '../components/ui/SocialMediaLinks';
import { UserAvatar } from '../components/ui/UserAvatar';
import { ResetDataModal } from '../components/saldo/ResetDataModal';

export default function Pengaturan() {
  const { user: currentUser, refreshUser, refreshSettings } = useAuth();
  const { notify } = useNotification();

  const [tab, setTab] = useState<'umum' | 'pengguna' | 'kategori' | 'api'>('umum');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [savingSettings, setSavingSettings] = useState(false);

  const [users, setUsers] = useState<User[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [categories, setCategories] = useState<KategoriItem[]>([]);

  // User modal (Create / Edit)
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    full_name: '',
    role: 'PETUGAS_KASIR' as UserRole,
    santri_id: '',
    foto_url: '',
  });
  const [savingUser, setSavingUser] = useState(false);

  // Category form
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'PEMASUKAN' | 'PENGELUARAN'>('PENGELUARAN');

  // API config
  const [gasUrl, setGasUrl] = useState(getStoredGasUrl());
  const [testingApi, setTestingApi] = useState(false);

  // Reset modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetInitialMode, setResetInitialMode] = useState<'PERIODE' | 'SANTRI_NONAKTIF' | 'KEUANGAN_SAJA' | 'TOTAL_MULAI_AWAL'>('KEUANGAN_SAJA');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [peng, usr, str, kat] = await Promise.all([
        laporanService.getPengaturan(),
        authService.getUsers(),
        santriService.getAll(),
        laporanService.getKategori(),
      ]);
      setSettingsForm(peng.map);
      setUsers(usr);
      setSantriList(str);
      setCategories(kat);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat pengaturan sistem.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await laporanService.updatePengaturan(settingsForm);
      await refreshSettings();
      notify('Pengaturan Disimpan', 'Identitas pondok dan kebijakan keuangan telah diperbarui.', 'success');
    } catch (err: any) {
      notify('Gagal Menyimpan', err.message, 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const openCreateUserModal = () => {
    setEditingUser(null);
    setUserForm({
      username: '',
      password: '',
      full_name: '',
      role: 'PETUGAS_KASIR',
      santri_id: '',
      foto_url: '',
    });
    setUserModalOpen(true);
  };

  const openEditUserModal = (u: User) => {
    setEditingUser(u);
    setUserForm({
      username: u.username,
      password: '',
      full_name: u.full_name,
      role: u.role,
      santri_id: u.santri_id || '',
      foto_url: u.foto_url || '',
    });
    setUserModalOpen(true);
  };

  const handleUserAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressSquareAvatar(file);
      setUserForm((prev) => ({ ...prev, foto_url: compressed }));
      notify('Foto Siap Disimpan', 'Klik simpan akun untuk menerapkan foto profil ini.', 'info');
    } catch (err: any) {
      notify('Gagal Memproses Foto', err.message, 'error');
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      if (editingUser) {
        await authService.updateUser({
          user_id: editingUser.user_id,
          full_name: userForm.full_name,
          role: userForm.role,
          santri_id: userForm.role === 'SANTRI' ? userForm.santri_id : '',
          foto_url: userForm.foto_url,
          ...(userForm.password.trim().length >= 6 ? { password: userForm.password.trim() } : {}),
        });
        if (currentUser?.user_id === editingUser.user_id) {
          await refreshUser();
        }
        notify('Akun Diperbarui', `Data akun @${editingUser.username} berhasil diperbarui.`, 'success');
      } else {
        await authService.createUser(userForm);
        notify('Akun Dibuat', `Akun @${userForm.username} berhasil ditambahkan.`, 'success');
      }
      setUserModalOpen(false);
      setEditingUser(null);
      setUserForm({ username: '', password: '', full_name: '', role: 'PETUGAS_KASIR', santri_id: '', foto_url: '' });
      await loadAll();
    } catch (err: any) {
      notify(editingUser ? 'Gagal Memperbarui Akun' : 'Gagal Membuat Akun', err.message, 'error');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleUserStatus = async (u: User) => {
    try {
      if (u.status === 'Aktif') {
        await authService.deactivateUser(u.user_id);
        notify('Akun Dinonaktifkan', `Akun @${u.username} dinonaktifkan.`, 'info');
      } else {
        await authService.updateUser({ user_id: u.user_id, status: 'Aktif' });
        notify('Akun Diaktifkan', `Akun @${u.username} diaktifkan kembali.`, 'success');
      }
      await loadAll();
    } catch (err: any) {
      notify('Gagal Mengubah Status', err.message, 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      const updated = await laporanService.saveKategori({
        category_name: catName.trim(),
        transaction_type: catType,
      });
      setCategories(updated);
      setCatName('');
      notify('Kategori Ditambahkan', 'Kategori transaksi baru telah tersimpan.', 'success');
    } catch (err: any) {
      notify('Gagal Menyimpan Kategori', err.message, 'error');
    }
  };

  const handleBackupDatabase = async () => {
    try {
      const snapshot = await laporanService.backupDatabase();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `simus-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify('Backup Berhasil', 'Seluruh data Google Sheets / database telah diunduh.', 'success');
    } catch (err: any) {
      notify('Backup Gagal', err.message, 'error');
    }
  };

  const handleTestAndSaveApi = async () => {
    setTestingApi(true);
    try {
      setStoredGasUrl(gasUrl);
      await laporanService.getPublicSettings();
      notify('Koneksi API Valid', `Endpoint aktif: ${getApiUrl()}`, 'success');
    } catch (err: any) {
      notify('Uji Koneksi Gagal', err.message, 'error');
    } finally {
      setTestingApi(false);
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Format Tidak Didukung', 'Pilih file gambar (PNG, JPG, WebP, atau SVG).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 192;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/png');
          setSettingsForm((prev) => ({ ...prev, logo_url: compressed }));
          notify('Logo Siap Disimpan', 'Klik tombol "Simpan Pengaturan" untuk menerapkan logo baru.', 'info');
        }
      };
      img.onerror = () => {
        notify('Gagal Membaca Gambar', 'File gambar tidak dapat diproses.', 'error');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  if (loading) return <TableSkeleton rows={6} cols={4} />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pengaturan Sistem & Pengguna</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Konfigurasi identitas pondok, kebijakan pencairan, manajemen akun role, API Google Apps Script, dan cadangan database.
          </p>
        </div>
        <button
          type="button"
          onClick={handleBackupDatabase}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Backup Database (JSON)</span>
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
          { id: 'umum', label: 'Identitas & Kebijakan' },
          { id: 'pengguna', label: 'Akun Pengguna & Role' },
          { id: 'kategori', label: 'Kategori Transaksi' },
          { id: 'api', label: 'Integrasi Google Apps Script' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'umum' && (
        <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pondok Pesantren</label>
              <input
                type="text"
                value={settingsForm.nama_pondok || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, nama_pondok: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tahun Ajaran Aktif</label>
              <input
                type="text"
                value={settingsForm.tahun_ajaran || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, tahun_ajaran: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Pondok Pesantren</label>
              <input
                type="text"
                value={settingsForm.alamat_pondok || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, alamat_pondok: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Aplikasi</label>
              <input
                type="text"
                value={settingsForm.nama_aplikasi || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, nama_aplikasi: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="sm:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <LogoPondok logoUrl={settingsForm.logo_url} sizeClass="w-14 h-14" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Logo Pondok Pesantren</p>
                    <p className="text-xs text-slate-500">
                      Ditampilkan pada sidebar, halaman login, dan bukti cetak transaksi.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Logo</span>
                    <input type="file" accept="image/*" onChange={handleLogoFileChange} className="hidden" />
                  </label>
                  {settingsForm.logo_url && (
                    <button
                      type="button"
                      onClick={() => setSettingsForm({ ...settingsForm, logo_url: '' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Logo Bawaan</span>
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Atau masukkan URL Logo eksternal
                </label>
                <input
                  type="text"
                  value={settingsForm.logo_url || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, logo_url: e.target.value })}
                  placeholder="https://... (otomatis terisi jika upload file)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Batas Maksimal Pengajuan Santri (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={settingsForm.batas_pencairan_harian || '250000'}
                onChange={(e) => setSettingsForm({ ...settingsForm, batas_pencairan_harian: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notifikasi Transaksi</label>
              <select
                value={settingsForm.notifikasi_transaksi || 'true'}
                onChange={(e) => setSettingsForm({ ...settingsForm, notifikasi_transaksi: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="true">Aktif</option>
                <option value="false">Nonaktif</option>
              </select>
            </div>

            <div className="sm:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Promosi Media Sosial Pondok</p>
                <p className="text-xs text-slate-500">
                  Masukkan tautan penuh atau username (@akun). Nama akun otomatis diambil dari tautan dan ditampilkan di halaman Login, Sidebar, dan Dashboard.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Instagram</label>
                  <input
                    type="text"
                    value={settingsForm.sosmed_instagram || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, sosmed_instagram: e.target.value })}
                    placeholder="https://instagram.com/namaakun"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">TikTok</label>
                  <input
                    type="text"
                    value={settingsForm.sosmed_tiktok || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, sosmed_tiktok: e.target.value })}
                    placeholder="https://tiktok.com/@namaakun"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">YouTube</label>
                  <input
                    type="text"
                    value={settingsForm.sosmed_youtube || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, sosmed_youtube: e.target.value })}
                    placeholder="https://youtube.com/@namaakun"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
              {(settingsForm.sosmed_instagram || settingsForm.sosmed_tiktok || settingsForm.sosmed_youtube) && (
                <div className="pt-1">
                  <p className="text-[11px] text-slate-500 mb-1.5">Pratinjau nama akun &amp; tautan aktif:</p>
                  <SocialMediaLinks
                    instagram={settingsForm.sosmed_instagram}
                    tiktok={settingsForm.sosmed_tiktok}
                    youtube={settingsForm.sosmed_youtube}
                  />
                </div>
              )}
            </div>

            <div className="sm:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Diksi &amp; Teks Halaman Depan (Login)</p>
                <p className="text-xs text-slate-500">
                  Atur kalimat sambutan dan headline pada halaman Login sesuai gaya bahasa pondok pesantren. Kosongkan untuk memakai teks bawaan.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Label Atas Form Login</label>
                  <input
                    type="text"
                    value={settingsForm.login_form_kicker || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, login_form_kicker: e.target.value })}
                    placeholder="Sistem Uang Saku Santri"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Judul Utama Form Login</label>
                  <input
                    type="text"
                    value={settingsForm.login_form_title || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, login_form_title: e.target.value })}
                    placeholder="Masuk ke Portal Keuangan Pondok"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi Form Login</label>
                  <textarea
                    rows={2}
                    value={settingsForm.login_form_subtitle || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, login_form_subtitle: e.target.value })}
                    placeholder="Kelola setoran wali santri, pencairan uang saku harian, mutasi saldo, dan laporan keuangan secara aman."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Label Atas Panel Kanan</label>
                  <input
                    type="text"
                    value={settingsForm.login_hero_kicker || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, login_hero_kicker: e.target.value })}
                    placeholder="Tata Kelola Keuangan Pesantren Modern"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Headline Utama Panel Kanan</label>
                  <input
                    type="text"
                    value={settingsForm.login_hero_title || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, login_hero_title: e.target.value })}
                    placeholder="Amanah Mengelola Simpanan dan Uang Saku Santri"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi Panel Kanan</label>
                  <textarea
                    rows={2}
                    value={settingsForm.login_hero_subtitle || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, login_hero_subtitle: e.target.value })}
                    placeholder="Dirancang khusus untuk pengurus pondok pesantren, bendahara, kasir, pengawas, dan wali santri agar setiap rupiah tercatat rapi dan mudah diaudit."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>
          </div>
        </form>
      )}

      {tab === 'umum' && (
        <div className="bg-white border border-red-200 rounded-xl p-6 max-w-3xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Reset &amp; Mulai Data Saldo dari Awal</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Hapus pemasukan bulan ini, bersihkan santri nonaktif beserta saldonya, atau kosongkan seluruh data keuangan untuk memulai periode baru.
              </p>
            </div>
            <button
              type="button"
              onClick={handleBackupDatabase}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 shrink-0 self-start"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Backup Dulu</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setResetInitialMode('PERIODE');
                setResetModalOpen(true);
              }}
              className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50/40 text-left transition-colors"
            >
              <CalendarX2 className="w-5 h-5 text-red-600 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-900">Hapus Pemasukan Bulan Ini</p>
                <p className="text-[11px] text-slate-500">Hapus transaksi pada bulan tertentu</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setResetInitialMode('SANTRI_NONAKTIF');
                setResetModalOpen(true);
              }}
              className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50/40 text-left transition-colors"
            >
              <UserX className="w-5 h-5 text-red-600 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-900">Hapus Semua Santri Nonaktif</p>
                <p className="text-[11px] text-slate-500">Hapus santri nonaktif beserta saldonya</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setResetInitialMode('KEUANGAN_SAJA');
                setResetModalOpen(true);
              }}
              className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50/40 text-left transition-colors"
            >
              <RotateCcw className="w-5 h-5 text-red-600 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-900">Mulai Saldo dari Rp 0</p>
                <p className="text-[11px] text-slate-500">Kosongkan transaksi, data santri tetap aman</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setResetInitialMode('TOTAL_MULAI_AWAL');
                setResetModalOpen(true);
              }}
              className="flex items-center gap-3 p-3 rounded-lg border border-red-200 bg-red-50/40 hover:bg-red-50 text-left transition-colors"
            >
              <Trash2 className="w-5 h-5 text-red-700 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-red-900">Reset Total Sistem</p>
                <p className="text-[11px] text-red-700">Kosongkan santri &amp; seluruh keuangan</p>
              </div>
            </button>
          </div>
        </div>
      )}

      {tab === 'pengguna' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateUserModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Akun Pengguna</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">Pengguna</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Hak Akses (Role)</th>
                  <th className="px-4 py-3">Login Terakhir</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.user_id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={u.full_name} fotoUrl={u.foto_url} sizeClass="w-8 h-8" />
                        <span className="font-medium text-slate-900">{u.full_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">@{u.username}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">{ROLE_LABELS[u.role]}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{formatDateTimeID(u.last_login)}</td>
                    <td className="px-4 py-3"><StatusLabel status={u.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          {u.status === 'Aktif' ? <Ban className="w-3.5 h-3.5 text-red-600" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />}
                          <span>{u.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'kategori' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddCategory} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Tambah Kategori Transaksi</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Kategori</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Misal: Pembelian Kitab"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Transaksi</label>
              <select
                value={catType}
                onChange={(e) => setCatType(e.target.value as 'PEMASUKAN' | 'PENGELUARAN')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="PEMASUKAN">PEMASUKAN</option>
                <option value="PENGELUARAN">PENGELUARAN</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800"
            >
              Simpan Kategori
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Nama Kategori</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c) => (
                  <tr key={c.category_id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{c.category_id}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{c.category_name}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700">{c.transaction_type}</td>
                    <td className="px-4 py-3"><StatusLabel status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'api' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-emerald-700" />
            <h3 className="text-base font-semibold text-slate-900">Koneksi Google Apps Script Web App</h3>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Saat deployment di Vercel, atur environment variable <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">VITE_API_URL</code> ke URL Web App Google Apps Script Anda. Anda juga dapat menguji atau mengganti endpoint secara langsung di bawah ini.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Endpoint Aktif Saat Ini</label>
            <p className="font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
              {getApiUrl()}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">URL Web App Google Apps Script (/exec)</label>
            <input
              type="url"
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="button"
            disabled={testingApi}
            onClick={handleTestAndSaveApi}
            className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50"
          >
            {testingApi ? 'Menguji Koneksi...' : 'Simpan & Uji Koneksi API'}
          </button>
        </div>
      )}

      {/* Create / Edit User Modal */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveUser}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingUser ? `Edit Akun @${editingUser.username}` : 'Tambah Akun Pengguna Baru'}
              </h3>
              <button type="button" onClick={() => setUserModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Foto Profil Akun */}
            <div className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
              <UserAvatar
                name={userForm.full_name || userForm.username}
                fotoUrl={userForm.foto_url}
                sizeClass="w-14 h-14"
                roundedClass="rounded-xl"
                textClass="text-base"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Foto</span>
                    <input type="file" accept="image/*" onChange={handleUserAvatarFile} className="hidden" />
                  </label>
                  {userForm.foto_url && (
                    <button
                      type="button"
                      onClick={() => setUserForm({ ...userForm, foto_url: '' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
                {!/^data:image\//i.test(userForm.foto_url.trim()) ? (
                  <input
                    type="url"
                    value={userForm.foto_url}
                    onChange={(e) => setUserForm({ ...userForm, foto_url: e.target.value })}
                    placeholder="Atau tempel URL foto profil..."
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono"
                  />
                ) : (
                  <p className="text-[11px] text-emerald-700 font-medium">Foto unggahan siap disimpan.</p>
                )}
              </div>
            </div>

            {!editingUser && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username *</label>
                <input
                  type="text"
                  required
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={userForm.full_name}
                onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editingUser ? 'Password Baru (kosongkan jika tidak diubah)' : 'Password Awal (min. 6 karakter) *'}
              </label>
              <input
                type="password"
                required={!editingUser}
                minLength={6}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role / Hak Akses *</label>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {Object.entries(ROLE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
            </div>
            {userForm.role === 'SANTRI' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Hubungkan ke Santri *</label>
                <select
                  required
                  value={userForm.santri_id}
                  onChange={(e) => setUserForm({ ...userForm, santri_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">Pilih santri...</option>
                  {santriList.map((s) => (
                    <option key={s.santri_id} value={s.santri_id}>{s.nis} — {s.nama}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setUserModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg">
                Batal
              </button>
              <button type="submit" disabled={savingUser} className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50">
                {savingUser ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Buat Akun'}
              </button>
            </div>
          </form>
        </div>
      )}
      <ResetDataModal
        open={resetModalOpen}
        initialMode={resetInitialMode}
        onClose={() => setResetModalOpen(false)}
        onCompleted={loadAll}
      />
    </div>
  );
}
