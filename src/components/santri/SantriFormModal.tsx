import React, { useEffect, useState } from 'react';
import { Upload, RotateCcw, X, User } from 'lucide-react';
import { santriService } from '../../services/santriService';
import { Santri } from '../../types';
import { toInputDateISO } from '../../utils/format';
import { useNotification } from '../../contexts/NotificationContext';

interface SantriFormModalProps {
  open: boolean;
  editing: Santri | null;
  onClose: () => void;
  onSaved: (saved: Santri) => void | Promise<void>;
}

interface SantriFormState {
  nis: string;
  nama: string;
  jenis_kelamin: 'Laki-laki' | 'Perempuan';
  kelas: string;
  kamar: string;
  nama_wali: string;
  no_whatsapp: string;
  tanggal_masuk: string;
  status: 'Aktif' | 'Nonaktif';
  tempat_lahir: string;
  tanggal_lahir: string;
  alamat: string;
  foto_url: string;
}

function normalizePhotoPreviewUrl(raw?: string): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  const driveMatch =
    val.match(/drive\.google\.com\/file\/d\/([^/]+)/i) ||
    val.match(/drive\.google\.com\/open\?id=([^&]+)/i) ||
    val.match(/drive\.google\.com\/uc\?.*id=([^&]+)/i);
  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
  }
  return val;
}

const createInitialState = (s?: Santri | null): SantriFormState => ({
  nis: s?.nis || '',
  nama: s?.nama || '',
  jenis_kelamin: s?.jenis_kelamin === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
  kelas: s?.kelas || '',
  kamar: s?.kamar || '',
  nama_wali: s?.nama_wali || '',
  no_whatsapp: s?.no_whatsapp || '',
  tanggal_masuk: s?.tanggal_masuk ? toInputDateISO(s.tanggal_masuk) : toInputDateISO(),
  status: s?.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
  tempat_lahir: s?.tempat_lahir || '',
  tanggal_lahir: s?.tanggal_lahir ? toInputDateISO(s.tanggal_lahir) : '',
  alamat: s?.alamat || '',
  foto_url: s?.foto_url || '',
});

export function SantriFormModal({ open, editing, onClose, onSaved }: SantriFormModalProps) {
  const { notify } = useNotification();
  const [form, setForm] = useState<SantriFormState>(() => createInitialState(editing));
  const [submitting, setSubmitting] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(createInitialState(editing));
      setPhotoError('');
      setPreviewFailed(false);
    }
  }, [open, editing]);

  if (!open) return null;

  const isUploadedDataUri = form.foto_url.startsWith('data:');
  const resolvedPreview = normalizePhotoPreviewUrl(form.foto_url);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    setPreviewFailed(false);
    if (!file.type.startsWith('image/')) {
      setPhotoError('File harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const attempts = [
          { maxW: 240, maxH: 280, quality: 0.8 },
          { maxW: 200, maxH: 240, quality: 0.7 },
          { maxW: 160, maxH: 190, quality: 0.6 },
          { maxW: 130, maxH: 155, quality: 0.5 },
        ];
        let compressed = '';
        for (const attempt of attempts) {
          const scale = Math.min(1, attempt.maxW / img.width, attempt.maxH / img.height);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const candidate = canvas.toDataURL('image/jpeg', attempt.quality);
          compressed = candidate;
          if (candidate.length <= 36000) break;
        }
        if (!compressed || compressed.length > 45000) {
          setPhotoError('Foto gagal dikompres agar muat di sel Google Sheets. Coba pilih foto lain.');
          return;
        }
        setForm((prev) => ({ ...prev, foto_url: compressed }));
      };
      img.onerror = () => setPhotoError('File gambar tidak dapat dibaca.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let saved: Santri;
      if (editing) {
        saved = await santriService.update({ santri_id: editing.santri_id, ...form });
        const hasExtendedFields =
          saved && ('alamat' in saved || 'foto_url' in saved || 'tanggal_lahir' in saved);
        if (!hasExtendedFields) {
          notify(
            'Backend Google Apps Script Belum Diperbarui',
            'Data dasar tersimpan, namun alamat/tanggal lahir/foto belum tersimpan karena Web App GAS masih versi lama. Perbarui Database.gs & Santri.gs lalu Deploy → Manage deployments → Edit → New version.',
            'error'
          );
        } else {
          notify('Identitas Santri Diperbarui', `Data ${form.nama} berhasil disimpan.`, 'success');
        }
      } else {
        saved = await santriService.create(form);
        notify('Santri Ditambahkan', `${form.nama} berhasil didaftarkan.`, 'success');
      }
      await onSaved(saved);
      onClose();
    } catch (err: any) {
      notify('Gagal Menyimpan', err.message || 'Terjadi kesalahan saat menyimpan data santri.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {editing ? 'Edit Identitas & Kartu Santri' : 'Tambah Santri Baru'}
            </h3>
            {editing && (
              <p className="text-xs font-mono text-slate-500 mt-0.5">
                {editing.santri_id} · NIS {editing.nis}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Foto Kartu Anggota */}
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-20 rounded-lg border border-slate-300 bg-white overflow-hidden flex items-center justify-center shrink-0">
              {resolvedPreview && !previewFailed ? (
                <img
                  src={resolvedPreview}
                  alt={form.nama || 'Foto Santri'}
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-slate-400" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Foto Kartu Anggota Santri</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {isUploadedDataUri
                  ? 'Foto sudah terunggah dan siap disimpan langsung ke database (tidak perlu link eksternal).'
                  : 'Klik Upload Foto untuk memilih gambar dari perangkat (otomatis disimpan tanpa perlu link penyimpanan).'}
              </p>
              {photoError && <p className="text-xs text-red-700 mt-1">{photoError}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>{form.foto_url ? 'Ganti Foto' : 'Upload Foto'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
            {form.foto_url && (
              <button
                type="button"
                onClick={() => {
                  setPreviewFailed(false);
                  setForm((prev) => ({ ...prev, foto_url: '' }));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Hapus Foto</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">NIS *</label>
            <input
              type="text"
              required
              value={form.nis}
              onChange={(e) => setForm({ ...form, nis: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap *</label>
            <input
              type="text"
              required
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Kelamin</label>
            <select
              value={form.jenis_kelamin}
              onChange={(e) =>
                setForm({ ...form, jenis_kelamin: e.target.value as 'Laki-laki' | 'Perempuan' })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="Laki-laki">Laki-laki</option>
              <option value="Perempuan">Perempuan</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Status Keaktifan</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as 'Aktif' | 'Nonaktif' })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="Aktif">Aktif</option>
              <option value="Nonaktif">Nonaktif</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tempat Lahir</label>
            <input
              type="text"
              value={form.tempat_lahir}
              onChange={(e) => setForm({ ...form, tempat_lahir: e.target.value })}
              placeholder="Misal: Surabaya"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Lahir</label>
            <input
              type="date"
              value={form.tanggal_lahir}
              onChange={(e) => setForm({ ...form, tanggal_lahir: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
            <input
              type="text"
              value={form.kelas}
              onChange={(e) => setForm({ ...form, kelas: e.target.value })}
              placeholder="Misal: 11 IPA"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kamar / Asrama</label>
            <input
              type="text"
              value={form.kamar}
              onChange={(e) => setForm({ ...form, kamar: e.target.value })}
              placeholder="Misal: Al-Farabi 02"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Wali Santri</label>
            <input
              type="text"
              value={form.nama_wali}
              onChange={(e) => setForm({ ...form, nama_wali: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">No. WhatsApp Wali</label>
            <input
              type="text"
              value={form.no_whatsapp}
              onChange={(e) => setForm({ ...form, no_whatsapp: e.target.value })}
              placeholder="08xxxxxxxxxx"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Masuk Pondok</label>
            <input
              type="date"
              value={form.tanggal_masuk}
              onChange={(e) => setForm({ ...form, tanggal_masuk: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              URL Foto Eksternal (Opsional, jika tidak upload)
            </label>
            <input
              type="text"
              value={isUploadedDataUri ? '' : form.foto_url}
              onChange={(e) => {
                setPreviewFailed(false);
                setForm({ ...form, foto_url: e.target.value });
              }}
              placeholder={isUploadedDataUri ? 'Memakai foto hasil upload' : 'https://...'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Asal Santri</label>
            <textarea
              rows={2}
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
              placeholder="Alamat lengkap rumah orang tua / wali santri"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Identitas'}
          </button>
        </div>
      </form>
    </div>
  );
}
