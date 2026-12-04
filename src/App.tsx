import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { AppLayout } from './components/layout/AppLayout';
import { UserRole } from './types';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Santri from './pages/Santri';
import Saldo from './pages/Saldo';
import Setoran from './pages/Setoran';
import Pencairan from './pages/Pencairan';
import TransaksiPage from './pages/Transaksi';
import Laporan from './pages/Laporan';
import Pengawasan from './pages/Pengawasan';
import Pengaturan from './pages/Pengaturan';
import KartuSantri from './pages/KartuSantri';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm text-slate-500">Memuat sesi SIMUS...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <AppLayout>{children}</AppLayout>;
}

function RequireRole({
  roles,
  children,
}: {
  roles: UserRole[];
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <NotificationProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <Dashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/santri"
              element={
                <RequireAuth>
                  <RequireRole roles={['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR', 'PENGAWAS']}>
                    <Santri />
                  </RequireRole>
                </RequireAuth>
              }
            />
            <Route
              path="/kartu-santri"
              element={
                <RequireAuth>
                  <KartuSantri />
                </RequireAuth>
              }
            />
            <Route
              path="/saldo"
              element={
                <RequireAuth>
                  <Saldo />
                </RequireAuth>
              }
            />
            <Route
              path="/setoran"
              element={
                <RequireAuth>
                  <RequireRole roles={['SUPER_ADMIN', 'ADMIN_KEUANGAN', 'BENDAHARA', 'PETUGAS_KASIR']}>
                    <Setoran />
                  </RequireRole>
                </RequireAuth>
              }
            />
            <Route
              path="/pencairan"
              element={
                <RequireAuth>
                  <Pencairan />
                </RequireAuth>
              }
            />
            <Route
              path="/transaksi"
              element={
                <RequireAuth>
                  <TransaksiPage />
                </RequireAuth>
              }
            />
            <Route
              path="/laporan"
              element={
                <RequireAuth>
                  <Laporan />
                </RequireAuth>
              }
            />
            <Route
              path="/pengawasan"
              element={
                <RequireAuth>
                  <RequireRole roles={['SUPER_ADMIN', 'PENGAWAS', 'BENDAHARA']}>
                    <Pengawasan />
                  </RequireRole>
                </RequireAuth>
              }
            />
            <Route
              path="/pengaturan"
              element={
                <RequireAuth>
                  <RequireRole roles={['SUPER_ADMIN']}>
                    <Pengaturan />
                  </RequireRole>
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </NotificationProvider>
  );
}
