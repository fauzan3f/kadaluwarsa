'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ingredientsApi, type IngredientResponse } from '@/lib/api';
import { fefoSpecimenIngredients } from '@/data/site';
import { formatDateTimeId, formatQuantity } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { IngredientFormModal } from '@/components/ui/IngredientFormModal';
import { AuthGateBanner } from './AuthGateBanner';

export function IngredientsView() {
  const { isAuthenticated, isOwner } = useAuth();
  const { pushToast, pushError } = useToast();

  const [items, setItems] = useState<IngredientResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(15);

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IngredientResponse | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<IngredientResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadIngredients = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await ingredientsApi.list(
          {
            search: searchQuery || null,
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
    [searchQuery, page, limit]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadIngredients(controller.signal));
    return () => controller.abort();
  }, [isAuthenticated, loadIngredients]);

  const handleConfirmDelete = async () => {
    if (!confirmDelete || !isOwner) return;
    setDeleting(true);
    try {
      const res = await ingredientsApi.remove(confirmDelete.id);
      pushToast({
        kind: 'success',
        title: 'Bahan Dihapus',
        detail: res.message,
      });
      setConfirmDelete(null);
      loadIngredients();
    } catch (err) {
      pushError(err, 'Gagal menghapus bahan baku');
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const simIngredients = fefoSpecimenIngredients.filter((ing) =>
    searchInput.trim()
      ? ing.name.toLowerCase().includes(searchInput.trim().toLowerCase())
      : true
  );

  return (
    <div className="page-shell">
      <section className="page-header">
        <div className="page-header__row">
          <div>
            <p className="kicker">
              KATALOG INDUK BAHAN // /API/V1/INGREDIENTS
            </p>
            <h1 className="page-header__title">
              Master Bahan Makanan
            </h1>
            <p className="page-header__desc">
              Kelola definisi bahan baku, satuan ukur, dan lihat agregasi total stok dari seluruh
              batch aktifnya.
            </p>
          </div>
          {isAuthenticated && (
            <button
              type="button"
              className="btn btn-primary"
              data-fill
              onClick={() => {
                setEditingItem(null);
                setModalOpen(true);
              }}
            >
              <span className="btn__fill" aria-hidden="true" />
              <span>Tambah Bahan</span>
            </button>
          )}
        </div>
      </section>

      {!isAuthenticated ? (
        <>
          <AuthGateBanner
            moduleName="Master Bahan Baku"
            description="Masuk untuk mencari, menambah, mengubah, dan memeriksa kartu stok tiap bahan makanan."
          />

          <section className="ledger-section" aria-label="Pratinjau simulasi master bahan baku">
            <div className="section-head">
              <div>
                <p className="kicker">PRATINJAU MODUL (DATA SIMULASI)</p>
                <h2 className="section-title">Contoh katalog induk bahan baku</h2>
              </div>
              <div className="search-field">
                <label htmlFor="sim-search-ingredients" className="sr-only">
                  Cari simulasi nama bahan baku
                </label>
                <input
                  id="sim-search-ingredients"
                  type="search"
                  placeholder="Filter contoh bahan..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
            </div>

            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Nama Bahan</th>
                    <th>Satuan</th>
                    <th>Total Stok</th>
                    <th>Jumlah Batch</th>
                    <th>Pembaruan</th>
                  </tr>
                </thead>
                <tbody>
                  {simIngredients.map((ing) => (
                    <tr key={ing.id}>
                      <td data-label="Nama Bahan">
                        <strong>{ing.name}</strong>
                        {ing.description && <p className="table-note">{ing.description}</p>}
                      </td>
                      <td className="mono" data-label="Satuan">
                        {ing.unit}
                      </td>
                      <td className="mono" data-label="Total Stok">
                        {formatQuantity(ing.total_quantity, ing.unit)}
                      </td>
                      <td className="mono" data-label="Jumlah Batch">
                        {ing.batch_count} batch
                      </td>
                      <td className="mono" data-label="Pembaruan">
                        {formatDateTimeId(ing.updated_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="ledger-section" aria-label="Daftar master bahan makanan">
          <div className="toolbar">
            <div className="search-field">
              <label htmlFor="search-ingredients" className="sr-only">
                Cari nama bahan baku
              </label>
              <input
                id="search-ingredients"
                type="search"
                maxLength={150}
                placeholder="Cari nama bahan baku..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>

            <div className="toolbar__right">
              <button
                type="button"
                className="btn-outline btn-outline--sm"
                onClick={() => loadIngredients()}
                disabled={loading}
              >
                {loading ? 'Memuat...' : 'Segarkan'}
              </button>
            </div>
          </div>

          {error ? (
            <ErrorBanner
              error={error}
              title="Gagal memuat master bahan"
              onRetry={() => loadIngredients()}
            />
          ) : null}

          {confirmDelete && (
            <div className="confirm-bar" role="alertdialog" aria-labelledby="confirm-del-title">
              <div>
                <strong id="confirm-del-title">
                  Hapus bahan &ldquo;{confirmDelete.name}&rdquo;?
                </strong>
                <p>
                  Tindakan ini permanen dan juga akan menghapus {confirmDelete.batch_count} batch
                  stok terkait.
                </p>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn-outline btn-outline--sm"
                  onClick={() => setConfirmDelete(null)}
                  disabled={deleting}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="btn-danger btn-danger--sm"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                >
                  {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
                </button>
              </div>
            </div>
          )}

          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Nama Bahan</th>
                  <th>Satuan</th>
                  <th>Total Stok</th>
                  <th>Jumlah Batch</th>
                  <th>Diperbarui</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty">
                      Memuat daftar master bahan dari server...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty">
                      {searchQuery
                        ? `Tidak ditemukan bahan dengan kata kunci "${searchQuery}".`
                        : 'Belum ada master bahan yang tercatat.'}
                    </td>
                  </tr>
                ) : (
                  items.map((ing) => (
                    <tr key={ing.id}>
                      <td data-label="Nama Bahan">
                        <Link href={`/ingredients/${ing.id}`} className="draw table-link">
                          {ing.name}
                        </Link>
                        {ing.description && <p className="table-note">{ing.description}</p>}
                      </td>
                      <td className="mono" data-label="Satuan">
                        {ing.unit}
                      </td>
                      <td className="mono" data-label="Total Stok">
                        {formatQuantity(ing.total_quantity, ing.unit)}
                      </td>
                      <td className="mono" data-label="Jumlah Batch">
                        {ing.batch_count} batch
                      </td>
                      <td className="mono" data-label="Diperbarui">
                        {formatDateTimeId(ing.updated_at)}
                      </td>
                      <td className="text-right" data-label="Aksi">
                        <div className="row-actions">
                          <Link
                            href={`/ingredients/${ing.id}`}
                            className="btn-outline btn-outline--sm"
                          >
                            Kartu Stok
                          </Link>
                          <button
                            type="button"
                            className="btn-outline btn-outline--sm"
                            onClick={() => {
                              setEditingItem(ing);
                              setModalOpen(true);
                            }}
                          >
                            Ubah
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              className="btn-danger btn-danger--sm"
                              onClick={() => setConfirmDelete(ing)}
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <span className="mono pagination__info">
              Halaman {page} dari {totalPages} ({total} total bahan)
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

      <IngredientFormModal
        open={modalOpen}
        mode={editingItem ? 'edit' : 'create'}
        initialIngredient={editingItem}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
        }}
        onSuccess={() => loadIngredients()}
      />
    </div>
  );
}
