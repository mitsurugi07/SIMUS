import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types';

export function usePermissions() {
  const { user } = useAuth();
  const role: UserRole = user?.role || 'SANTRI';

  const hasRole = (...roles: UserRole[]) => roles.includes(role);

  return {
    role,
    isSantri: role === 'SANTRI',
    isSuperAdmin: role === 'SUPER_ADMIN',
    canAccessSantriMenu: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS'),
    canManageSantri: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN'),
    canInputSetoran: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR'),
    canVerifySetoran: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA'),
    canRequestPencairan: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR', 'SANTRI'),
    canApprovePencairan: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA'),
    canCompletePencairan: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'PETUGAS_KASIR'),
    canAdjustSaldo: hasRole('SUPER_ADMIN', 'BENDAHARA'),
    canDeleteTransaksi: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA'),
    canResetData: hasRole('SUPER_ADMIN'),
    canAccessLaporan: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PENGAWAS', 'SANTRI'),
    canAccessFullReports: hasRole('SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PENGAWAS'),
    canAccessAudit: hasRole('SUPER_ADMIN', 'PENGAWAS', 'BENDAHARA'),
    canAccessPengaturan: hasRole('SUPER_ADMIN'),
    canBackupDatabase: hasRole('SUPER_ADMIN', 'BENDAHARA'),
  };
}
