import React from 'react';

interface StatCardProps {
  label: string;
  value: string;
  subtext?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'emerald' | 'amber' | 'slate';
}

export function StatCard({ label, value, subtext, icon: Icon, tone = 'default' }: StatCardProps) {
  const iconBox =
    tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
        <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5 truncate">
          {value}
        </p>
        {subtext && <p className="text-xs text-slate-500 mt-1 truncate">{subtext}</p>}
      </div>
      <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${iconBox}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}
