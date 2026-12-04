import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User } from '../types';
import { authService } from '../services/authService';
import { laporanService } from '../services/laporanService';
import { getAuthToken, setAuthToken } from '../config/apiConfig';

interface AuthContextValue {
  user: User | null;
  settings: Record<string, string>;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshSettings: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({
    nama_pondok: 'Pondok Pesantren Darul Hikmah',
    nama_aplikasi: 'SIMUS — Sistem Manajemen Uang Saku Santri',
    tahun_ajaran: '2025/2026',
    batas_pencairan_harian: '250000',
  });
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const pub = await laporanService.getPublicSettings();
      if (pub && typeof pub === 'object') {
        setSettings((prev) => ({ ...prev, ...pub }));
      }
    } catch {
      // Retain defaults if API URL is unreachable during initial config
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const current = await authService.getCurrentUser();
      setUser(current);
    } catch {
      setAuthToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
    refreshUser();
  }, [refreshSettings, refreshUser]);

  const login = async (username: string, password: string) => {
    const res = await authService.login(username, password);
    setAuthToken(res.token);
    setUser(res.user);
    await refreshSettings();
    return res.user;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // Ignore logout network error
    } finally {
      setAuthToken('');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, settings, loading, login, logout, refreshUser, refreshSettings }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
}
