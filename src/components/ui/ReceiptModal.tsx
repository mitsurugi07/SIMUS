import { Printer, X } from 'lucide-react';
import { Transaksi } from '../../types';
import { formatDateID, formatDateTimeID, formatIDR } from '../../utils/format';
import { useAuth } from '../../contexts/AuthContext';
import { StatusLabel } from './StatusLabel';
import { LogoPondok } from './LogoPondok';

interface ReceiptModalProps {
  transaksi: Transaksi | null;
  onClose: () => void;
}

export function ReceiptModal({ transaksi, onClose }: ReceiptModalProps) {
  const { settings } = useAuth();
  if (!transaksi) return null;

  const isSetoran = transaksi.jenis_transaksi === 'SETORAN';
  const title = isSetoran
    ? 'BUKTI SETORAN UANG SAKU SANTRI'
    : transaksi.jenis_transaksi === 'PENCAIRAN'
      ? 'BUKTI PENCAIRAN UANG SAKU SANTRI'
      : 'BUKTI KOREKSI SALDO SANTRI';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 no-print">
          <h3 className="text-base font-semibold text-slate-900">Pratinjau Bukti Transaksi</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Bukti</span>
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

        <div className="p-6 space-y-5" id="printable-receipt">
          <div className="text-center border-b border-slate-200 pb-4 flex flex-col items-center">
            <div className="mb-2">
              <LogoPondok logoUrl={settings.logo_url} sizeClass="w-11 h-11" />
            </div>
            <p className="text-base font-bold text-slate-900">{settings.nama_pondok || 'Pondok Pesantren'}</p>
            <p className="text-xs text-slate-500 mt-0.5">{settings.alamat_pondok || 'Layanan Keuangan Uang Saku Santri (SIMUS)'}</p>
            <p className="text-sm font-semibold text-emerald-800 mt-3 tracking-wide">{title}</p>
          </div>

          <div className="grid grid-cols-2 gap-y-2.5 text-sm">
            <span className="text-slate-500">ID Transaksi</span>
            <span className="font-mono font-medium text-slate-900 text-right">{transaksi.transaction_id}</span>

            <span className="text-slate-500">Tanggal</span>
            <span className="font-mono text-slate-900 text-right">{formatDateID(transaksi.tanggal)}</span>

            <span className="text-slate-500">Nama Santri</span>
            <span className="font-medium text-slate-900 text-right">{transaksi.nama_santri || transaksi.santri_id}</span>

            <span className="text-slate-500">NIS / Kelas</span>
            <span className="font-mono text-slate-700 text-right">
              {transaksi.nis || '-'} · {transaksi.kelas || '-'}
            </span>

            <span className="text-slate-500">Metode & Kategori</span>
            <span className="text-slate-900 text-right">
              {transaksi.metode} · {transaksi.kategori}
            </span>

            <span className="text-slate-500">No. Referensi</span>
            <span className="font-mono text-slate-700 text-right">{transaksi.reference_number || '-'}</span>

            <span className="text-slate-500">Status</span>
            <div className="flex justify-end">
              <StatusLabel status={transaksi.status} />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Nominal Transaksi</span>
            <span className="text-xl font-bold font-mono tabular-nums text-emerald-800">
              {formatIDR(transaksi.nominal)}
            </span>
          </div>

          <div className="text-xs text-slate-600 border-t border-slate-200 pt-3 space-y-1">
            <p>
              <span className="font-medium text-slate-800">Keterangan:</span> {transaksi.keterangan || '-'}
            </p>
            <p>
              <span className="font-medium text-slate-800">Petugas Pencatat:</span> {transaksi.petugas_nama || transaksi.petugas_id}
              {transaksi.verified_by_nama && transaksi.verified_by_nama !== '-' && (
                <> · <span className="font-medium text-slate-800">Verifikator:</span> {transaksi.verified_by_nama}</>
              )}
            </p>
            <p className="text-slate-400 font-mono pt-1">
              Dicetak pada: {formatDateTimeID(new Date())}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
