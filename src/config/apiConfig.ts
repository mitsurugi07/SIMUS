const STORAGE_API_KEY = 'simus_gas_api_url';
const STORAGE_TOKEN_KEY = 'simus_auth_token';

export function getStoredGasUrl(): string {
  try {
    return localStorage.getItem(STORAGE_API_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredGasUrl(url: string): void {
  const clean = url.trim();
  if (clean) {
    localStorage.setItem(STORAGE_API_KEY, clean);
  } else {
    localStorage.removeItem(STORAGE_API_KEY);
  }
}

export function getApiUrl(): string {
  const custom = getStoredGasUrl();
  if (custom) return custom;
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && String(envUrl).trim()) {
    return String(envUrl).trim();
  }
  return '/api/gas';
}

export function isUsingGoogleAppsScript(): boolean {
  const url = getApiUrl();
  return url.startsWith('http://') || url.startsWith('https://');
}

export function getAuthToken(): string {
  try {
    return localStorage.getItem(STORAGE_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token: string): void {
  if (token) {
    localStorage.setItem(STORAGE_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
  }
}
