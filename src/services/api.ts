import { ApiResponse } from '../types';
import { getApiUrl, getAuthToken, isUsingGoogleAppsScript } from '../config/apiConfig';

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function callApi<T>(
  action: string,
  payload: Record<string, unknown> = {},
  options?: { skipAuth?: boolean; overrideUrl?: string }
): Promise<T> {
  const url = options?.overrideUrl || getApiUrl();
  const token = options?.skipAuth ? '' : getAuthToken();

  const body = JSON.stringify({
    action,
    token,
    ...payload,
  });

  let response: Response;
  try {
    // Use text/plain to prevent CORS preflight rejections when targeting Google Apps Script Web App
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body,
      redirect: 'follow',
    });
  } catch {
    if (isUsingGoogleAppsScript() || (options?.overrideUrl && options.overrideUrl.startsWith('http'))) {
      throw new ApiError(
        'Tidak dapat terhubung ke Google Apps Script. Pastikan URL Web App berakhiran /exec dan pengaturan Deploy "Who has access" dipilih "Anyone".'
      );
    }
    throw new ApiError('Tidak dapat terhubung ke server aplikasi. Pastikan server sedang berjalan.');
  }

  if (!response.ok) {
    throw new ApiError(`Gagal menghubungi server (HTTP ${response.status}).`);
  }

  let parsed: ApiResponse<T>;
  try {
    parsed = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError(
      'Respons server bukan format JSON yang valid. Pastikan URL Google Apps Script berakhiran /exec dan akses diset ke "Anyone".'
    );
  }

  if (!parsed.success) {
    throw new ApiError(parsed.message || 'Permintaan gagal diproses.');
  }

  return parsed.data;
}
