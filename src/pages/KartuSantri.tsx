import { useEffect, useState, useCallback, useMemo } from 'react';
import { Search, IdCard } from 'lucide-react';
import { santriService } from '../services/santriService';
import { Santri } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { KartuAnggotaProfile } from '../components/santri/KartuAnggotaSantri';
import { SantriFormModal } from '../components/santri/SantriFormModal';
import { CardGridSkeleton, EmptyState, ErrorState } from '../components/ui/StateViews';

export default function KartuSantri() {
  const { user } = useAuth();
  const perms = usePermissions();

  const [items, setItems] = useState<Santri[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await santriService.getAll();
      setItems(list);
      setSelectedId((prev) => {
        if (perms.isSantri && user?.santri_id) return user.santri_id;
        if (prev && list.some((s) => s.santri_id === prev)) return prev;
        return list[0]?.santri_id || '';
      });
    } catch (err: any) {
      setError(err.message || 'Gagal memuat profil kartu anggota santri.');
    } finally {
      setLoading(false);
    }
  }, [perms.isSantri, user?.santri_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter((s) =>
      `${s.nama} ${s.nis} ${s.kelas} ${s.kamar}`.toLowerCase().includes(q)
    );
  }, [items, search]);

  const activeSantri = useMemo(() => {
    if (perms.isSantri) {
      return items.find((s) => s.santri_id === user?.santri_id) || items[0] || null;
    }
    return items.find((s) => s.santri_id === selectedId) || filteredOptions[0] || null;
  }, [items, filteredOptions, selectedId, perms.isSantri, user?.santri_id]);

  if (loading) {
    return <CardGridSkeleton count={3} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadData} />;
  }

  if (items.length === 0 || !activeSantri) {
    return (
      <EmptyState
        title="Data Kartu Anggota Belum Tersedia"
        description={
          perms.isSantri
            ? 'Akun Anda belum ditautkan ke data santri. Hubungi Super Admin atau Admin Keuangan.'
            : 'Belum ada data santri yang terdaftar di sistem.'
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Selector Bar for Admin / Pengurus */}
      {!perms.isSantri && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-800 shrink-0">
            <IdCard className="w-4 h-4 text-emerald-700" />
            <span>Pilih Santri:</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 flex-1 max-w-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIS, atau kelas..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <select
              value={activeSantri.santri_id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 min-w-[220px]"
            >
              {filteredOptions.length === 0 ? (
                <option value="">Tidak ada santri cocok</option>
              ) : (
                filteredOptions.map((s) => (
                  <option key={s.santri_id} value={s.santri_id}>
                    {s.nama} ({s.nis}) — {s.kelas || '-'}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      )}

      <KartuAnggotaProfile
        santri={activeSantri}
        onEdit={perms.canManageSantri ? () => setEditOpen(true) : undefined}
      />

      {perms.canManageSantri && (
        <SantriFormModal
          open={editOpen}
          editing={activeSantri}
          onClose={() => setEditOpen(false)}
          onSaved={async (saved) => {
            setSelectedId(saved.santri_id);
            await loadData();
          }}
        />
      )}
    </div>
  );
}
