'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  batchesApi,
  ingredientsApi,
  type BatchResponse,
  type IngredientBatchItem,
  type IngredientDetailResponse,
} from '@/lib/api';
import {
  formatDateId,
  formatDateTimeId,
  formatDaysRemaining,
  formatQuantity,
} from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { BatchFormModal } from '@/components/ui/BatchFormModal';
import { DayDotBadge } from '@/components/ui/DayDotBadge';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { IngredientFormModal } from '@/components/ui/IngredientFormModal';
import { AuthGateBanner } from './AuthGateBanner';

const emptySubscribe = () => () => {};

export function IngredientDetailView() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const ingredientId = Number(params?.id);
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const { isAuthenticated: rawAuth, isOwner: rawOwner, can } = useAuth();
  const isAuthenticated = hydrated && rawAuth;
  const isOwner = hydrated && rawOwner;
  const { pushToast, pushError } = useToast();

  const [detail, setDetail] = useState<IngredientDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [editIngOpen, setEditIngOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchResponse | null>(null);
  const [deletingBatchId, setDeletingBatchId] = useState<number | null>(null);
  const [deletingIng, setDeletingIng] = useState(false);

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      if (!Number.isInteger(ingredientId) || ingredientId < 1) return;
      setLoading(true);
      setError(null);
      try {
        const res = await ingredientsApi.detail(ingredientId, signal);
        setDetail(res.data);
      } catch (err) {
        if (err instanceof Error && err.message === 'Permintaan dibatalkan.') return;
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [ingredientId]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadDetail(controller.signal));
    return () => controller.abort();
  }, [isAuthenticated, loadDetail]);

  const mapBatchItemToResponse = (
    item: IngredientBatchItem,
    parent: IngredientDetailResponse
  ): BatchResponse => ({
    id: item.id,
    ingredient_id: parent.id,
    ingredient_name: parent.name,
    unit: parent.unit,
    batch_code: item.batch_code,
    quantity: item.quantity,
    expiry_date: item.expiry_date,
    days_remaining: item.days_remaining,
    status: item.status as BatchResponse['status'],
    notes: item.notes,
    created_at: item.created_at,
    updated_at: item.created_at,
  });

  const handleDeleteBatch = async (batchId: number) => {
    if (!isOwner) return;
    setDeletingBatchId(batchId);
    try {
      const res = await batchesApi.remove(batchId);
      pushToast({ kind: 'success', title: 'Batch Dihapus', detail: res.message });
      loadDetail();
    } catch (err) {
      pushError(err, 'Gagal menghapus batch');
    } finally {
      setDeletingBatchId(null);
    }
  };

  const handleDeleteIngredient = async () => {
    if (!isOwner || !detail) return;
    setDeletingIng(true);
    try {
      const res = await ingredientsApi.remove(detail.id);
      pushToast({ kind: 'success', title: 'Bahan Dihapus', detail: res.message });
      router.push('/ingredients');
    } catch (err) {
      pushError(err, 'Gagal menghapus bahan');
      setDeletingIng(false);
    }
  };

  if (!Number.isInteger(ingredientId) || ingredientId < 1) {
    return (
      <div className="page-shell">
        <section className="page-header">
          <p className="kicker">PARAMETER TIDAK VALID</p>
          <h1 className="page-header__title">ID Bahan Baku Tidak Valid</h1>
          <p className="page-header__desc">
            ID bahan harus berupa bilangan bulat positif.{' '}
            <Link href="/ingredients" className="inline-link">
              Kembali ke daftar bahan
            </Link>
            .
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <section className="page-header">
        <div className="breadcrumb">
          <Link href="/ingredients" className="draw">
            Master Bahan Baku
          </Link>
          <span aria-hidden="true">/</span>
          <span className="mono">#{ingredientId}</span>
        </div>

        <div className="page-header__row">
          <div>
            <p className="kicker">KARTU KENDALI STOK BAHAN // /API/V1/INGREDIENTS/{ingredientId}</p>
            <h1 className="page-header__title">
              {detail ? detail.name : loading ? 'Memuat Bahan...' : `Bahan #${ingredientId}`}
            </h1>
            {detail?.description && <p className="page-header__desc">{detail.description}</p>}
          </div>

          {isAuthenticated && detail && (
            <div className="row-actions">
              <button
                type="button"
                className="btn-outline"
                onClick={() => setEditIngOpen(true)}
              >
                Ubah Bahan
              </button>
              <button
                type="button"
                className="btn btn-primary"
                data-fill
                onClick={() => {
                  setEditingBatch(null);
                  setBatchModalOpen(true);
                }}
              >
                <span className="btn__fill" aria-hidden="true" />
                <span>Tambah Batch</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {!isAuthenticated ? (
        <AuthGateBanner
          moduleName="Kartu Stok Bahan"
          description="Masuk untuk melihat rincian batch kedaluwarsa milik bahan baku ini."
        />
      ) : (
        <>
          {error ? (
            <ErrorBanner
              error={error}
              title="Gagal memuat detail bahan"
              onRetry={() => loadDetail()}
            />
          ) : null}

          {detail && (
            <section className="ledger-section" aria-label="Ringkasan dan daftar batch bahan">
              <div className="metric-grid metric-grid--3">
                <div className="metric-cell">
                  <span className="metric-cell__label">Total Kuantitas</span>
                  <strong className="metric-cell__value mono">
                    {formatQuantity(detail.total_quantity, detail.unit)}
                  </strong>
                  <span className="metric-cell__note">Akumulasi seluruh batch</span>
                </div>
                <div className="metric-cell">
                  <span className="metric-cell__label">Jumlah Batch</span>
                  <strong className="metric-cell__value mono">{detail.batches.length}</strong>
                  <span className="metric-cell__note">Lot terpisah</span>
                </div>
                <div className="metric-cell">
                  <span className="metric-cell__label">Pembaruan Terakhir</span>
                  <strong className="metric-cell__value metric-cell__value--sm mono">
                    {formatDateTimeId(detail.updated_at)}
                  </strong>
                  <span className="metric-cell__note">Dibuat: {formatDateId(detail.created_at)}</span>
                </div>
              </div>

              <div className="ledger-table-wrap">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Kode Batch</th>
                      <th>Kuantitas</th>
                      <th>Tanggal Kedaluwarsa</th>
                      <th>Sisa Waktu</th>
                      <th>Status</th>
                      <th>Catatan</th>
                      <th className="text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.batches.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="table-empty">
                          Belum ada batch stok untuk bahan ini. Klik &ldquo;Tambah Batch&rdquo; untuk
                          mencatat lot baru.
                        </td>
                      </tr>
                    ) : (
                      detail.batches.map((b) => {
                        const editDecision = can('batch:update', { batchStatus: b.status });
                        const deleteDecision = can('batch:delete', { batchStatus: b.status });
                        return (
                          <tr key={b.id}>
                            <td className="mono" data-label="Kode Batch">
                              {b.batch_code || `BATCH-${b.id}`}
                            </td>
                            <td className="mono" data-label="Kuantitas">
                              {formatQuantity(b.quantity, detail.unit)}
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
                            <td data-label="Catatan">{b.notes || '-'}</td>
                            <td className="text-right" data-label="Aksi">
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-outline btn-outline--sm"
                                  disabled={!editDecision.allowed}
                                  title={editDecision.reason}
                                  onClick={() => {
                                    setEditingBatch(mapBatchItemToResponse(b, detail));
                                    setBatchModalOpen(true);
                                  }}
                                >
                                  {editDecision.allowed ? 'Ubah' : 'Kunci ABAC'}
                                </button>
                                {deleteDecision.allowed && (
                                  <button
                                    type="button"
                                    className="btn-danger btn-danger--sm"
                                    onClick={() => handleDeleteBatch(b.id)}
                                    disabled={deletingBatchId === b.id}
                                  >
                                    {deletingBatchId === b.id ? '...' : 'Hapus'}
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

              {isOwner && (
                <div className="danger-zone">
                  <div>
                    <strong>Zona Berbahaya (Khusus Pemilik)</strong>
                    <p>
                      Menghapus master bahan akan ikut menghapus seluruh {detail.batches.length}{' '}
                      batch terkait.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={handleDeleteIngredient}
                    disabled={deletingIng}
                  >
                    {deletingIng ? 'Menghapus...' : 'Hapus Bahan Baku Ini'}
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {detail && (
        <>
          <IngredientFormModal
            open={editIngOpen}
            mode="edit"
            initialIngredient={{
              id: detail.id,
              name: detail.name,
              unit: detail.unit,
              description: detail.description,
            }}
            onClose={() => setEditIngOpen(false)}
            onSuccess={() => loadDetail()}
          />
          <BatchFormModal
            open={batchModalOpen}
            mode={editingBatch ? 'edit' : 'create'}
            initialBatch={editingBatch}
            fixedIngredientId={detail.id}
            onClose={() => {
              setBatchModalOpen(false);
              setEditingBatch(null);
            }}
            onSuccess={() => loadDetail()}
          />
        </>
      )}
    </div>
  );
}
