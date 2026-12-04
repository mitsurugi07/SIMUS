import { useEffect, useState } from 'react';
import { Pencil, Printer, X, Phone, MapPin, Calendar, Home, BookOpen, Wallet } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Santri } from '../../types';
import { formatDateID, formatIDR } from '../../utils/format';
import { useAuth } from '../../contexts/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { LogoPondok } from '../ui/LogoPondok';
import { StatusLabel } from '../ui/StatusLabel';

function normalizePhotoUrl(raw?: string): string {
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

function NisBarcode({ code }: { code: string }) {
  const clean = String(code || '0000000');
  const bars: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    bars.push((ch % 3) + 1, ((ch >> 2) % 2) + 1, ((ch >> 4) % 3) + 1);
  }
  let x = 2;
  const rects = bars.map((w, idx) => {
    const isDark = idx % 2 === 0;
    const el = isDark ? (
      <rect key={idx} x={x} y={0} width={w * 1.4} height={24} fill="#0f172a" />
    ) : null;
    x += w * 1.4 + 0.9;
    return el;
  });

  return (
    <svg
      viewBox={`0 0 ${Math.max(80, Math.ceil(x + 2))} 24`}
      className="h-4 w-24 shrink-0 opacity-85"
      aria-label={`Kode batang NIS ${clean}`}
    >
      {rects}
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = String(name || 'S').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

export function KartuAnggotaCard({ santri }: { santri: Santri }) {
  const { settings } = useAuth();
  const [photoFailed, setPhotoFailed] = useState(false);
  const resolvedPhotoUrl = normalizePhotoUrl(santri.foto_url);

  useEffect(() => {
    setPhotoFailed(false);
  }, [santri.santri_id, resolvedPhotoUrl]);

  const namaPondok = settings.nama_pondok || 'Pondok Pesantren Darul Hikmah';
  const alamatPondok = settings.alamat_pondok || 'Sistem Manajemen Uang Saku Santri (SIMUS)';
  const tahunAjaran = settings.tahun_ajaran || '2025/2026';

  const ttlText = [
    santri.tempat_lahir,
    santri.tanggal_lahir ? formatDateID(santri.tanggal_lahir) : '',
  ]
    .filter(Boolean)
    .join(', ');

  const qrPayload = [
    `SIMUS · ${namaPondok}`,
    `ID: ${santri.santri_id}`,
    `NIS: ${santri.nis}`,
    `Nama: ${santri.nama}`,
    `Kelas/Kamar: ${santri.kelas || '-'} / ${santri.kamar || '-'}`,
    `Status: ${santri.status}`,
  ].join('\n');

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm max-w-[520px] w-full mx-auto print:shadow-none print:border-slate-300">
      {/* Header Kartu Pondok */}
      <div className="relative bg-emerald-900 text-white px-4 py-2.5 overflow-hidden">
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-[0.08] pointer-events-none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="kts-lattice" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M20 0L40 20L20 40L0 20Z" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#kts-lattice)" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <LogoPondok
              logoUrl={settings.logo_url}
              sizeClass="w-8 h-8 ring-1 ring-white/25 bg-white/10"
            />
            <div className="min-w-0">
              <p className="text-[13px] font-bold tracking-tight text-white truncate">{namaPondok}</p>
              <p className="text-[10px] text-emerald-100/85 truncate">{alamatPondok}</p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[10px] font-semibold tracking-wider text-emerald-200">
              KARTU ANGGOTA
            </p>
            <p className="text-[10px] font-mono text-white/90">TA {tahunAjaran}</p>
          </div>
        </div>
      </div>

      {/* Isi Kartu — Proporsi Kartu ID Ringkas */}
      <div className="px-4 py-3.5">
        <div className="flex flex-col sm:flex-row gap-3.5 sm:gap-4 items-center sm:items-start">
          {/* Pas Foto / Monogram */}
          <div className="flex sm:flex-col items-center gap-2 shrink-0">
            <div className="w-[84px] h-[104px] rounded-lg border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
              {resolvedPhotoUrl && !photoFailed ? (
                <img
                  src={resolvedPhotoUrl}
                  alt={santri.nama}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-emerald-800 to-emerald-950 flex flex-col items-center justify-center text-white">
                  <span className="text-lg font-bold tracking-tight">{getInitials(santri.nama)}</span>
                  <span className="text-[9px] text-emerald-200 mt-0.5 font-mono">{santri.nis}</span>
                </div>
              )}
            </div>
            <StatusLabel status={santri.status} />
          </div>

          {/* Identitas Utama */}
          <div className="flex-1 min-w-0 w-full">
            <div className="border-b border-slate-100 pb-1.5 mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <p className="text-[15px] font-bold text-slate-900 leading-snug">
                {santri.nama}
              </p>
              <div className="flex items-center gap-1 text-[10px] text-slate-500 font-mono">
                <span className="font-semibold text-emerald-800">NIS {santri.nis}</span>
                <span aria-hidden="true">·</span>
                <span>{santri.santri_id}</span>
              </div>
            </div>

            <div className="space-y-2 text-[11px]">
              {/* Baris 1: TTL, Jenis Kelamin, Kelas & Kamar berdekatan rapi */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-start gap-x-6 gap-y-2">
                <div className="min-w-0">
                  <span className="block text-[10px] font-medium text-slate-400">Tempat, Tgl Lahir</span>
                  <span className="font-medium text-slate-800 leading-snug block">
                    {ttlText || '-'}
                  </span>
                </div>
                <div className="shrink-0">
                  <span className="block text-[10px] font-medium text-slate-400">Jenis Kelamin</span>
                  <span className="font-medium text-slate-800 leading-snug block">
                    {santri.jenis_kelamin}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1 shrink-0">
                  <span className="block text-[10px] font-medium text-slate-400">Kelas &amp; Kamar</span>
                  <span className="font-medium text-slate-800 leading-snug block">
                    {santri.kelas || '-'} · {santri.kamar || '-'}
                  </span>
                </div>
              </div>

              {/* Baris 2: Wali Santri & Alamat Asal */}
              <div className="grid grid-cols-1 sm:flex sm:items-start gap-x-6 gap-y-2 pt-0.5">
                <div className="sm:max-w-[140px] shrink-0">
                  <span className="block text-[10px] font-medium text-slate-400">Wali Santri</span>
                  <span className="font-medium text-slate-800 block leading-snug">
                    {santri.nama_wali || '-'}
                  </span>
                  {santri.no_whatsapp && (
                    <span className="text-[10px] font-mono text-slate-500 block">
                      {santri.no_whatsapp}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <span className="block text-[10px] font-medium text-slate-400">Alamat Asal</span>
                  <span className="font-medium text-slate-800 leading-snug line-clamp-2 block">
                    {santri.alamat || '-'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Barcode & QR Code Santri */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div>
            <p className="text-[10px] font-medium text-slate-700 truncate">
              Kartu Identitas Santri · Masuk {formatDateID(santri.tanggal_masuk)}
            </p>
            <p className="text-[9px] text-slate-500 truncate">
              Berlaku selama berstatus santri aktif di {namaPondok}
            </p>
          </div>
          <NisBarcode code={santri.nis} />
        </div>
        <div className="p-1 bg-white border border-slate-200 rounded-lg shrink-0 print:border-slate-300">
          <QRCodeSVG
            value={qrPayload}
            size={52}
            level="M"
            marginSize={1}
            fgColor="#0f172a"
            bgColor="#ffffff"
            title={`QR Identitas ${santri.nama} (${santri.nis})`}
          />
        </div>
      </div>
    </div>
  );
}

interface KartuAnggotaProfileProps {
  santri: Santri;
  onEdit?: () => void;
}

export function KartuAnggotaProfile({ santri, onEdit }: KartuAnggotaProfileProps) {
  const perms = usePermissions();

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Profil &amp; Kartu Anggota Santri</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Kartu identitas resmi santri beserta ringkasan saldo dan kontak wali.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {perms.canManageSantri && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5 text-emerald-700" />
              <span>Edit Identitas Santri</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Kartu Anggota</span>
          </button>
        </div>
      </div>

      {/* Kartu Utama */}
      <KartuAnggotaCard santri={santri} />

      {/* Ringkasan Detail Profil & Keuangan (disembunyikan saat cetak kartu) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-[920px] mx-auto no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <p className="text-sm font-semibold text-slate-900">Ringkasan Identitas Pondok</p>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5">
              <BookOpen className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-slate-500">Kelas Pendidikan:</span>{' '}
                <span className="font-medium text-slate-900">{santri.kelas || '-'}</span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Home className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-slate-500">Kamar / Asrama:</span>{' '}
                <span className="font-medium text-slate-900">{santri.kamar || '-'}</span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-slate-500">Terdaftar Masuk:</span>{' '}
                <span className="font-medium font-mono text-slate-900">
                  {formatDateID(santri.tanggal_masuk)}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-slate-500">Wali &amp; WhatsApp:</span>{' '}
                <span className="font-medium text-slate-900">
                  {santri.nama_wali || '-'} ({santri.no_whatsapp || '-'})
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-slate-500">Alamat Asal:</span>{' '}
                <span className="font-medium text-slate-900">{santri.alamat || 'Belum dilengkapi'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">Informasi Uang Saku Santri</p>
              <p className="text-xs text-slate-500 mt-0.5">Terhitung dari mutasi saldo sah</p>
            </div>
            <Wallet className="w-5 h-5 text-emerald-700" />
          </div>
          <div className="bg-emerald-50/70 border border-emerald-100 rounded-lg p-4">
            <p className="text-xs text-emerald-800 font-medium">Saldo Uang Saku Saat Ini</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-900 mt-1">
              {formatIDR(santri.saldo_terakhir)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs pt-1 border-t border-slate-100">
            <div>
              <span className="block text-slate-500">Total Pemasukan</span>
              <span className="font-semibold font-mono tabular-nums text-slate-900">
                {formatIDR(santri.total_masuk || 0)}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Total Pencairan</span>
              <span className="font-semibold font-mono tabular-nums text-slate-900">
                {formatIDR(santri.total_keluar || 0)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface KartuAnggotaModalProps {
  santri: Santri | null;
  onClose: () => void;
  onEdit?: (santri: Santri) => void;
}

export function KartuAnggotaModal({ santri, onClose, onEdit }: KartuAnggotaModalProps) {
  const perms = usePermissions();
  if (!santri) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-[580px] w-full shadow-xl overflow-hidden my-auto print:border-0 print:shadow-none">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 no-print">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Kartu Anggota Santri</h3>
            <p className="text-xs text-slate-500">{santri.nama} · NIS {santri.nis}</p>
          </div>
          <div className="flex items-center gap-2">
            {perms.canManageSantri && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(santri)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5 text-emerald-700" />
                <span>Edit Identitas</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Kartu</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 bg-slate-50/70 print:bg-white print:p-0 space-y-4">
          <KartuAnggotaCard santri={santri} />

          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-3 gap-3 text-xs max-w-[520px] mx-auto no-print">
            <div>
              <span className="block text-slate-500">Saldo Terakhir</span>
              <span className="font-bold font-mono tabular-nums text-emerald-800">
                {formatIDR(santri.saldo_terakhir)}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Total Setoran</span>
              <span className="font-semibold font-mono tabular-nums text-slate-900">
                {formatIDR(santri.total_masuk || 0)}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Total Pencairan</span>
              <span className="font-semibold font-mono tabular-nums text-slate-900">
                {formatIDR(santri.total_keluar || 0)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
