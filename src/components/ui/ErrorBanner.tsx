'use client';

import { getErrorMessage, isApiError } from '@/lib/api';

export function ErrorBanner({
  error,
  title = 'Gagal memuat data',
  onRetry,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}) {
  if (!error) return null;
  const apiErr = isApiError(error) ? error : null;
  const fieldEntries = apiErr ? Object.entries(apiErr.fieldErrors) : [];

  return (
    <div className="error-banner" role="alert">
      <div className="error-banner__head">
        <span className="error-banner__code">
          {apiErr ? (apiErr.status > 0 ? `HTTP ${apiErr.status}` : apiErr.code) : 'ERROR'}
        </span>
        <strong className="error-banner__title">{title}</strong>
      </div>
      <p className="error-banner__message">{getErrorMessage(error)}</p>
      {fieldEntries.length > 0 && (
        <ul className="error-banner__fields">
          {fieldEntries.map(([field, msg]) => (
            <li key={field}>
              <code>{field}</code>: {msg}
            </li>
          ))}
        </ul>
      )}
      {onRetry && (
        <div className="error-banner__actions">
          <button type="button" className="btn-outline btn-outline--sm" onClick={onRetry}>
            Coba Lagi
          </button>
        </div>
      )}
    </div>
  );
}
