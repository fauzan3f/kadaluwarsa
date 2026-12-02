'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  batchesApi,
  ingredientsApi,
  type BatchResponse,
  type ExpirationStatus,
  type IngredientResponse,
} from '@/lib/api';
import { fefoSpecimenBatches } from '@/data/site';
import { formatDateId, formatDaysRemaining, formatQuantity } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { BatchFormModal } from '@/components/ui/BatchFormModal';
import { DayDotBadge } from '@/components/ui/DayDotBadge';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { AuthGateBanner } from './AuthGateBanner';

const STATUS_FILTERS: { value: ExpirationStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Semua Status' },
  { value: 'KEDALUWARSA', label: 'Kedaluwarsa' },
  { value: 'MENDEKATI_KEDALUWARSA', label: 'Mendekati' },
  { value: 'AMAN', label: 'Aman' },
];

export function BatchesView() {
  const { isAuthenticated, can } = useAuth();
  const { pushToast, pushError } = useToast();

  const [items, setItems] = useState<BatchResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [threshold, setThreshold] = useState<number>(7);
  const [page, setPage] = useState(1);
  const [limit] = useState(15);

  const [statusFilter, setStatusFilter] = useState<ExpirationStatus | 'ALL'>('ALL');
  const [ingredientFilter, setIngredientFilter] = useState<string>('');
  const [ingredients, setIngredients] = useState<IngredientResponse[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchResponse | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadIngredients = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await ingredientsApi.list({ page: 1, limit: 100 }, signal);
      setIngredients(res.data.items);
    } catch {
      // Non-blocking for filter dropdown
    }
  }, []);

  const loadBatches = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await batchesApi.list(
          {
            status: statusFilter === 'ALL' ? null : statusFilter,
            ingredient_id: ingredientFilter ? Number(ingredientFilter) : null,
            page,
            limit,
          },
          signal
        );
        setItems(res.data.items);
        setTotal(res.data.total);
        setThreshold(res.data.reminder_days_threshold);
      } catch (err) {
        if (err instanceof Error && err.message === 'Permintaan dibatalkan.') return;
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, ingredientFilter, page, limit]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadIngredients(controller.signal));
    return () => controller.abort();
  }, [isAuthenticated, loadIngredients]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadBatches(controller.signal));
    return () => controller.abort();
  }, [isAuthenticated, loadBatches]);

  const handleDelete = async (batch: BatchResponse) => {
    const decision = can('batch:delete', { batchStatus: batch.status });
    if (!decision.allowed) {
      pushToast({ kind: 'error', title: `Ditolak (${decision.ruleId})`, detail: decision.reason });
      return;
    }
    setDeletingId(batch.id);
    try {
      const res = await batchesApi.remove(batch.id);
      pushToast({
        kind: 'success',
        title: 'Batch Dihapus',
        detail: res.message,
      });
      loadBatches();
    } catch (err) {
      pushError(err, 'Gagal menghapus batch');
    } finally {
      setDeletingId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const simItems = fefoSpecimenBatches.filter((b) =>
    statusFilter === 'ALL' ? true : b.status === statusFilter
  );

  return (
    <div className="page-shell">
      <section className="page-header">
        <div className="page-header__row">
          <div>
            <p className="kicker">
              URUTAN FEFO (EXPIRY DATE ASC) // /API/V1/BATCHES
            </p>
            <h1 className="page-header__title">
              Daftar Batch Stok Bahan
            </h1>
            <p className="page-header__desc">
              Setiap batch diurutkan dari tanggal kedaluwarsa terdekat dengan ambang pengingat{' '}
              <strong className="mono nowrap">{threshold}&nbsp;hari</strong>.
            </p>
          </div>
          {isAuthenticated && (
            <button
              type="button"
              className="btn btn-primary"
              data-fill
              onClick={() => {
                setEditingBatch(null);
                setModalOpen(true);
              }}
            >
              <span className="btn__fill" aria-hidden="true" />
              <span>Tambah Batch</span>
            </button>
          )}
        </div>
      </section>

      {!isAuthenticated ? (
        <>
          <AuthGateBanner
            moduleName="Daftar Batch FEFO"
            description="Masuk untuk mencatat batch baru, memperbarui kuantitas stok, dan menyaring data produksi langsung."
          />

          <section className="ledger-section" aria-label="Pratinjau simulasi daftar batch FEFO">
            <div className="section-head">
              <div>
                <p className="kicker">PRATINJAU MODUL (DATA SIMULASI)</p>
                <h2 className="section-title">Contoh urutan FEFO berdasarkan status</h2>
              </div>
              <div className="chip-group" role="group" aria-label="Filter simulasi status">
                {STATUS_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    className={`filter-chip ${statusFilter === f.value ? 'is-active' : ''}`}
                    onClick={() => setStatusFilter(f.value)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Kode Batch</th>
                    <th>Bahan Baku</th>
                    <th>Kuantitas</th>
                    <th>Kedaluwarsa</th>
                    <th>Sisa Waktu</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {simItems.map((b) => (
                    <tr key={b.id}>
                      <td className="mono" data-label="Kode Batch">
                        {b.batch_code}
                      </td>
                      <td data-label="Bahan Baku">
                        <strong>{b.ingredient_name}</strong>
                        {b.notes && <p className="table-note">{b.notes}</p>}
                      </td>
                      <td className="mono" data-label="Kuantitas">
                        {formatQuantity(b.quantity, b.unit)}
                      </td>
                      <td className="mono" data-label="Kedaluwarsa">
                        {formatDateId(b.expiry_date)}
                      </td>
                      <td className="mono" data-label="Sisa Waktu">
                        {formatDaysRemaining(b.days_remaining)}
                      </td>
                      <td data-label="Status">
                        <DayDotBadge status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="ledger-section" aria-label="Filter dan daftar batch">
          <div className="toolbar">
            <div className="chip-group" role="group" aria-label="Filter status kedaluwarsa">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={`filter-chip ${statusFilter === f.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setStatusFilter(f.value);
                    setPage(1);
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="toolbar__right">
              <label htmlFor="filter-ingredient" className="sr-only">
                Filter berdasarkan bahan baku
              </label>
              <select
                id="filter-ingredient"
                className="toolbar__select"
                value={ingredientFilter}
                onChange={(e) => {
                  setIngredientFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Bahan Baku</option>
                {ingredients.map((ing) => (
                  <option key={ing.id} value={ing.id}>
                    {ing.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn-outline btn-outline--sm"
                onClick={() => loadBatches()}
                disabled={loading}
              >
                {loading ? 'Memuat...' : 'Segarkan'}
              </button>
            </div>
          </div>

          {error ? (
            <ErrorBanner error={error} title="Gagal memuat batch" onRetry={() => loadBatches()} />
          ) : null}

          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Kode Batch</th>
                  <th>Bahan Baku</th>
                  <th>Kuantitas</th>
                  <th>Kedaluwarsa</th>
                  <th>Sisa Waktu</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty">
                      Memuat daftar batch FEFO dari server...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty">
                      Tidak ada batch yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  items.map((b) => {
                    const editDecision = can('batch:update', { batchStatus: b.status });
                    const deleteDecision = can('batch:delete', { batchStatus: b.status });
                    return (
                      <tr key={b.id}>
                        <td className="mono" data-label="Kode Batch">
                          {b.batch_code || `BATCH-${b.id}`}
                        </td>
                        <td data-label="Bahan Baku">
                          <Link href={`/ingredients/${b.ingredient_id}`} className="draw table-link">
                            {b.ingredient_name}
                          </Link>
                          {b.notes && <p className="table-note">{b.notes}</p>}
                        </td>
                        <td className="mono" data-label="Kuantitas">
                          {formatQuantity(b.quantity, b.unit)}
                        </td>
                        <td className="mono" data-label="Kedaluwarsa">
                          {formatDateId(b.expiry_date)}
                        </td>
                        <td className="mono" data-label="Sisa Waktu">
                          {formatDaysRemaining(b.days_remaining)}
                        </td>
                        <td data-label="Status">
                          <DayDotBadge status={b.status} />
                        </td>
                        <td className="text-right" data-label="Aksi">
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn-outline btn-outline--sm"
                              disabled={!editDecision.allowed}
                              title={editDecision.reason}
                              onClick={() => {
                                setEditingBatch(b);
                                setModalOpen(true);
                              }}
                            >
                              {editDecision.allowed ? 'Ubah' : 'Kunci ABAC'}
                            </button>
                            {deleteDecision.allowed && (
                              <button
                                type="button"
                                className="btn-danger btn-danger--sm"
                                onClick={() => handleDelete(b)}
                                disabled={deletingId === b.id}
                              >
                                {deletingId === b.id ? '...' : 'Hapus'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <span className="mono pagination__info">
              Halaman {page} dari {totalPages} ({total} total batch)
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

      <BatchFormModal
        open={modalOpen}
        mode={editingBatch ? 'edit' : 'create'}
        initialBatch={editingBatch}
        onClose={() => {
          setModalOpen(false);
          setEditingBatch(null);
        }}
        onSuccess={() => loadBatches()}
      />
    </div>
  );
}
