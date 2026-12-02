import type { HTTPValidationError, ValidationErrorItem } from './types';

export type ApiErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'SERVER_ERROR'
  | 'API_FAILURE';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly fieldErrors: Record<string, string>;
  readonly raw?: unknown;

  constructor(options: {
    message: string;
    status: number;
    code: ApiErrorCode;
    fieldErrors?: Record<string, string>;
    raw?: unknown;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors ?? {};
    this.raw = options.raw;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

export function extractFieldErrors(detail: ValidationErrorItem[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const item of detail) {
    const locParts = item.loc.filter((part) => part !== 'body' && part !== 'query' && part !== 'path');
    const key = locParts.length > 0 ? String(locParts[locParts.length - 1]) : 'general';
    if (!fields[key]) {
      fields[key] = item.msg;
    }
  }
  return fields;
}

function statusToCode(status: number): ApiErrorCode {
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 422) return 'VALIDATION_ERROR';
  if (status >= 500) return 'SERVER_ERROR';
  return 'API_FAILURE';
}

function defaultMessageForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Permintaan tidak valid. Periksa kembali data yang dimasukkan.';
    case 401:
      return 'Sesi berakhir atau kredensial tidak valid. Silakan masuk kembali.';
    case 403:
      return 'Akses ditolak. Tindakan ini hanya diizinkan untuk peran pemilik.';
    case 404:
      return 'Data yang diminta tidak ditemukan di server.';
    case 409:
      return 'Data bentrok dengan catatan yang sudah ada.';
    case 422:
      return 'Validasi data gagal. Periksa kolom yang ditandai.';
    default:
      if (status >= 500) {
        return 'Terjadi gangguan pada server backend. Coba beberapa saat lagi.';
      }
      return `Permintaan gagal dengan kode HTTP ${status}.`;
  }
}

export function parseHttpError(status: number, payload: unknown): ApiError {
  const code = statusToCode(status);

  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;

    // FastAPI 422 HTTPValidationError: { detail: ValidationError[] }
    if (Array.isArray(record.detail)) {
      const items = (record as unknown as HTTPValidationError).detail;
      const fieldErrors = extractFieldErrors(items);
      const firstMsg = items[0]?.msg;
      return new ApiError({
        message: firstMsg ? `Validasi gagal: ${firstMsg}` : defaultMessageForStatus(422),
        status,
        code: 'VALIDATION_ERROR',
        fieldErrors,
        raw: payload,
      });
    }

    // Standard FastAPI { detail: string }
    if (typeof record.detail === 'string' && record.detail.trim()) {
      return new ApiError({
        message: record.detail,
        status,
        code,
        raw: payload,
      });
    }

    // StandardResponse { success: false, message: string }
    if (typeof record.message === 'string' && record.message.trim()) {
      return new ApiError({
        message: record.message,
        status,
        code,
        raw: payload,
      });
    }
  }

  return new ApiError({
    message: defaultMessageForStatus(status),
    status,
    code,
    raw: payload,
  });
}

export function getErrorMessage(err: unknown): string {
  if (isApiError(err)) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Terjadi kesalahan yang tidak terduga.';
}
