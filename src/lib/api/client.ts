import { isSecureTransportUrl } from '@/lib/security/crypto';
import { isJwtExpired } from '@/lib/security/oidc';
import { ApiError, parseHttpError } from './errors';
import type { AuthUserSummary, StandardResponse } from './types';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') ||
  'https://be-manpro-production.up.railway.app';

const TOKEN_KEY = 'fefo_ledger_access_token';
const USER_KEY = 'fefo_ledger_user';
const DEFAULT_TIMEOUT_MS = 15000;

type UnauthorizedListener = (error: ApiError) => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(error: ApiError) {
  unauthorizedListeners.forEach((fn) => fn(error));
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAccessToken(token: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function getStoredUser(): AuthUserSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUserSummary) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: AuthUserSummary | null) {
  if (typeof window === 'undefined') return;
  try {
    if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function clearAuthSession() {
  setAccessToken(null);
  setStoredUser(null);
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  form?: Record<string, string | null | undefined>;
  auth?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export async function rawRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    query,
    body,
    form,
    auth = true,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal,
    headers: customHeaders = {},
  } = options;

  const url = buildUrl(path, query);
  if (!isSecureTransportUrl(API_BASE_URL)) {
    throw new ApiError({
      message: 'Koneksi API ditolak oleh kebijakan transport: wajib menggunakan HTTPS.',
      status: 0,
      code: 'API_FAILURE',
    });
  }

  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');

  if (auth) {
    const token = getAccessToken();
    if (token) {
      if (isJwtExpired(token)) {
        clearAuthSession();
        const expiredErr = new ApiError({
          message: 'Token akses JWT telah kedaluwarsa. Silakan masuk kembali.',
          status: 401,
          code: 'UNAUTHORIZED',
        });
        notifyUnauthorized(expiredErr);
        throw expiredErr;
      }
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let requestBody: BodyInit | undefined;
  if (form) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(form)) {
      if (v !== undefined && v !== null) params.set(k, v);
    }
    headers.set('Content-Type', 'application/x-www-form-urlencoded');
    requestBody = params.toString();
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    requestBody = JSON.stringify(body);
  }

  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new ApiError({
        message: 'Permintaan dibatalkan.',
        status: 0,
        code: 'CANCELLED',
      });
    }
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: requestBody,
      signal: controller.signal,
      cache: 'no-store',
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const text = await response.text();
    let parsed: unknown = null;

    if (text) {
      if (isJson) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { message: text };
        }
      } else {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { message: text };
        }
      }
    }

    if (!response.ok) {
      const apiErr = parseHttpError(response.status, parsed);
      if (response.status === 401 && auth) {
        notifyUnauthorized(apiErr);
      }
      throw apiErr;
    }

    if (
      parsed &&
      typeof parsed === 'object' &&
      'success' in parsed &&
      parsed.success === false
    ) {
      const msg =
        'message' in parsed && typeof parsed.message === 'string'
          ? parsed.message
          : 'Operasi gagal diproses oleh server.';
      throw new ApiError({
        message: msg,
        status: response.status,
        code: 'API_FAILURE',
        raw: parsed,
      });
    }

    return parsed as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;

    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timedOut) {
        throw new ApiError({
          message: 'Koneksi ke server melebihi batas waktu (timeout). Periksa jaringan Anda.',
          status: 0,
          code: 'TIMEOUT',
          raw: err,
        });
      }
      throw new ApiError({
        message: 'Permintaan dibatalkan.',
        status: 0,
        code: 'CANCELLED',
        raw: err,
      });
    }

    throw new ApiError({
      message: 'Tidak dapat terhubung ke server backend. Periksa koneksi internet Anda.',
      status: 0,
      code: 'NETWORK_ERROR',
      raw: err,
    });
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener('abort', onCallerAbort);
  }
}

export async function requestStandard<T>(
  path: string,
  options: RequestOptions = {}
): Promise<{ data: T; message: string }> {
  const res = await rawRequest<StandardResponse<T>>(path, options);
  return {
    data: res.data as T,
    message: res.message,
  };
}
