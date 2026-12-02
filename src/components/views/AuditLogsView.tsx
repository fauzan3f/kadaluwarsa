'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { auditLogsApi, isApiError, type AuditLogResponse } from '@/lib/api';
import { fefoSpecimenAuditLogs } from '@/data/site';
import { formatDateTimeId, formatRoleLabel } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { AuthGateBanner } from './AuthGateBanner';

export function AuditLogsView() {
  const { user, isAuthenticated, isOwner } = useAuth();

  const [items, setItems] = useState<AuditLogResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(25);

  const [entityType, setEntityType] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [userIdFilter, setUserIdFilter] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadLogs = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const parsedUserId = userIdFilter.trim() ? Number(userIdFilter.trim()) : null;
        const res = await auditLogsApi.list(
          {
            entity_type: entityType.trim() || null,
            action: actionFilter.trim() || null,
            user_id: parsedUserId && Number.isFinite(parsedUserId) ? parsedUserId : null,
            page,
            limit,
          },
          signal
        );
        setItems(res.data.items);
        setTotal(res.data.total);
      } catch (err) {
        if (err instanceof Error && err.message === 'Permintaan dibatalkan.') return;
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [entityType, actionFilter, userIdFilter, page, limit]
  );

  useEffect(() => {
    if (!isAuthenticated || !isOwner) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadLogs(controller.signal));
    return () => controller.abort();
  }, [isAuthenticated, isOwner, loadLogs]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const forbidden = isApiError(error) && error.status === 403;

  return (
    <div className="page-shell">
      <section className="page-header">
        <p className="kicker">
          JEJAK AUDIT KEAMANAN // /API/V1/AUDIT-LOGS
        </p>
        <h1 className="page-header__title">
          Log Audit Keamanan
        </h1>
        <p className="page-header__desc">
          Catatan aktivitas bersifat immutable (tidak dapat diubah) untuk seluruh mutasi akun,
          bahan baku, batch, dan ambang pengingat. Khusus peran Pemilik.
        </p>
      </section>

      {!isAuthenticated ? (
        <>
          <AuthGateBanner
            moduleName="Log Audit Keamanan"
            description="Masuk menggunakan akun Pemilik untuk menelusuri jejak audit sistem."
          />

          <section className="ledger-section" aria-label="Pratinjau simulasi log audit keamanan">
            <div className="section-head">
              <div>
                <p className="kicker">PRATINJAU MODUL (DATA SIMULASI)</p>
                <h2 className="section-title">Contoh catatan audit immutable</h2>
              </div>
            </div>

            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Pengguna</th>
                    <th>Aksi</th>
                    <th>Entitas</th>
                    <th className="text-right">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {fefoSpecimenAuditLogs.map((log) => {
                    const isExpanded = expandedId === log.id;
                    return (
                      <Fragment key={log.id}>
                        <tr>
                          <td className="mono" data-label="Waktu">
                            {formatDateTimeId(log.created_at)}
                          </td>
                          <td className="mono" data-label="Pengguna">
                            {log.username_snapshot}
                          </td>
                          <td className="mono" data-label="Aksi">
                            <span className="audit-action-tag">{log.action}</span>
                          </td>
                          <td className="mono" data-label="Entitas">
                            {log.entity_type}
                          </td>
                          <td className="text-right" data-label="Detail">
                            <button
                              type="button"
                              className="btn-outline btn-outline--sm"
                              aria-expanded={isExpanded}
                              onClick={() => setExpandedId(isExpanded ? null : log.id)}
                            >
                              {isExpanded ? `Tutup #${log.id}` : `Detail #${log.id}`}
                            </button>
                          </td>
                        </tr>
                        {isExpanded && log.details && (
                          <tr className="audit-detail-row">
                            <td colSpan={5}>
                              <pre className="audit-json mono">
                                {JSON.stringify(log.details, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : !isOwner || forbidden ? (
        <div className="ledger-card" role="alert">
          <h2>Akses Terbatas (403 Forbidden)</h2>
          <p>
            Akun Anda saat ini berperan sebagai{' '}
            <strong>{formatRoleLabel(user?.role)}</strong>. Endpoint{' '}
            <code>GET /api/v1/audit-logs</code> hanya tersedia untuk peran <strong>Pemilik</strong>.
          </p>
        </div>
      ) : (
        <section className="ledger-section" aria-label="Filter dan tabel log audit">
          <div className="toolbar toolbar--grid">
            <div className="field">
              <label htmlFor="audit-entity">Tipe Entitas</label>
              <input
                id="audit-entity"
                type="text"
                maxLength={50}
                placeholder="Mis. batch, ingredient, auth"
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="audit-action">Aksi</label>
              <input
                id="audit-action"
                type="text"
                maxLength={30}
                placeholder="Mis. CREATE, UPDATE, DELETE"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="audit-user-id">ID Pengguna</label>
              <input
                id="audit-user-id"
                type="number"
                min={1}
                placeholder="Mis. 1"
                value={userIdFilter}
                onChange={(e) => {
                  setUserIdFilter(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="toolbar__btn-end">
              <button
                type="button"
                className="btn-outline"
                onClick={() => loadLogs()}
                disabled={loading}
              >
                {loading ? 'Memuat...' : 'Terapkan / Segarkan'}
              </button>
            </div>
          </div>

          {error ? (
            <ErrorBanner error={error} title="Gagal memuat log audit" onRetry={() => loadLogs()} />
          ) : null}

          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Pengguna</th>
                  <th>Aksi</th>
                  <th>Entitas</th>
                  <th>ID Entitas</th>
                  <th className="text-right">Detail</th>
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty">
                      Memuat jejak audit dari server...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty">
                      Tidak ada log audit yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  items.map((log) => {
                    const isExpanded = expandedId === log.id;
                    return (
                      <Fragment key={log.id}>
                        <tr>
                          <td className="mono" data-label="Waktu">
                            {formatDateTimeId(log.created_at)}
                          </td>
                          <td data-label="Pengguna">
                            <span className="mono">{log.username_snapshot}</span>
                            {log.user_id !== null && (
                              <span className="table-note mono">UID #{log.user_id}</span>
                            )}
                          </td>
                          <td className="mono" data-label="Aksi">
                            <span className="audit-action-tag">{log.action}</span>
                          </td>
                          <td className="mono" data-label="Entitas">
                            {log.entity_type}
                          </td>
                          <td className="mono" data-label="ID Entitas">
                            {log.entity_id !== null ? `#${log.entity_id}` : '-'}
                          </td>
                          <td className="text-right" data-label="Detail">
                            {log.details ? (
                              <button
                                type="button"
                                className="btn-outline btn-outline--sm"
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedId(isExpanded ? null : log.id)}
                              >
                                {isExpanded ? `Tutup #${log.id}` : `Detail #${log.id}`}
                              </button>
                            ) : (
                              <span className="mono">-</span>
                            )}
                          </td>
                        </tr>
                        {isExpanded && log.details && (
                          <tr className="audit-detail-row">
                            <td colSpan={6}>
                              <pre className="audit-json mono">
                                {JSON.stringify(log.details, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <span className="mono pagination__info">
              Halaman {page} dari {totalPages} ({total} total entri audit)
            </span>
            <div className="pagination__btns">
              <button
                type="button"
                className="btn-outline btn-outline--sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </button>
              <button
                type="button"
                className="btn-outline btn-outline--sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Berikutnya
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
