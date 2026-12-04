import { CheckCircle2, Clock, XCircle, ShieldCheck } from 'lucide-react';

interface StatusLabelProps {
  status: string;
}

export function StatusLabel({ status }: StatusLabelProps) {
  const s = String(status || '').trim();

  if (['Terverifikasi', 'Selesai', 'Aktif', 'Cocok'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }

  if (['Disetujui'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-xs font-medium whitespace-nowrap">
        <ShieldCheck className="w-3.5 h-3.5 text-sky-700 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }

  if (['Menunggu verifikasi', 'Menunggu persetujuan'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-50 text-red-800 border border-red-200 text-xs font-medium whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
      <span>{s || '-'}</span>
    </span>
  );
}
