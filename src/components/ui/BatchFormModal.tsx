'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  batchesApi,
  ingredientsApi,
  isApiError,
  type BatchCreate,
  type BatchResponse,
  type BatchUpdate,
  type IngredientResponse,
} from '@/lib/api';
import { todayIsoDate } from '@/lib/format';
import { useToast } from '@/components/providers/ToastProvider';
import { ErrorBanner } from './ErrorBanner';
import { ModalDrawer } from './ModalDrawer';

interface BatchFormProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialBatch?: BatchResponse | null;
  fixedIngredientId?: number;
  onClose: () => void;
  onSuccess: (saved: BatchResponse) => void;
}

export function BatchFormModal(props: BatchFormProps) {
  const { open, mode, initialBatch, fixedIngredientId, onClose } = props;
  const formKey = `${mode}-${initialBatch?.id ?? 'new'}-${fixedIngredientId ?? 'any'}`;

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Catat Batch Stok Baru' : 'Perbarui Batch Stok'}
      subtitle={
        mode === 'create'
          ? 'Setiap batch memiliki tanggal kedaluwarsa tersendiri untuk pengurutan FEFO.'
          : `Mengubah batch ${initialBatch?.batch_code || `#${initialBatch?.id}`}`
      }
    >
      {open ? <BatchFormBody key={formKey} {...props} /> : null}
    </ModalDrawer>
  );
}

function BatchFormBody({
  mode,
  initialBatch,
  fixedIngredientId,
  onClose,
  onSuccess,
}: BatchFormProps) {
  const { pushToast } = useToast();
  const [ingredients, setIngredients] = useState<IngredientResponse[]>([]);
  const [loadingIngredients, setLoadingIngredients] = useState(
    mode === 'create' && !fixedIngredientId
  );

  const [ingredientId, setIngredientId] = useState<string>(() =>
    mode === 'edit' && initialBatch
      ? String(initialBatch.ingredient_id)
      : fixedIngredientId
        ? String(fixedIngredientId)
        : ''
  );
  const [batchCode, setBatchCode] = useState(() =>
    mode === 'edit' && initialBatch ? initialBatch.batch_code ?? '' : ''
  );
  const [quantity, setQuantity] = useState(() =>
    mode === 'edit' && initialBatch ? String(initialBatch.quantity) : ''
  );
  const [expiryDate, setExpiryDate] = useState(() =>
    mode === 'edit' && initialBatch ? initialBatch.expiry_date : todayIsoDate()
  );
  const [notes, setNotes] = useState(() =>
    mode === 'edit' && initialBatch ? initialBatch.notes ?? '' : ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (mode === 'edit' || fixedIngredientId) return;
    const controller = new AbortController();
    ingredientsApi
      .list({ page: 1, limit: 100 }, controller.signal)
      .then((res) => {
        setIngredients(res.data.items);
        setIngredientId((prev) => prev || (res.data.items[0] ? String(res.data.items[0].id) : ''));
      })
      .catch((err) => {
        if (err instanceof Error && err.message === 'Permintaan dibatalkan.') return;
        setError(err);
      })
      .finally(() => setLoadingIngredients(false));

    return () => controller.abort();
  }, [mode, fixedIngredientId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      if (mode === 'create') {
        const parsedId = Number(ingredientId);
        if (!Number.isFinite(parsedId) || parsedId < 1) {
          setFieldErrors({ ingredient_id: 'Pilih bahan baku terlebih dahulu.' });
          setSubmitting(false);
          return;
        }
        const payload: BatchCreate = {
          ingredient_id: parsedId,
          batch_code: batchCode.trim() || null,
          quantity: quantity.trim() === '' ? 0 : Number(quantity),
          expiry_date: expiryDate,
          notes: notes.trim() || null,
        };
        const res = await batchesApi.create(payload);
        pushToast({
          kind: 'success',
          title: 'Batch Stok Ditambahkan',
          detail: res.message,
        });
        onSuccess(res.data);
        onClose();
      } else if (initialBatch) {
        const payload: BatchUpdate = {
          batch_code: batchCode.trim() || null,
          quantity: quantity.trim() === '' ? null : Number(quantity),
          expiry_date: expiryDate || null,
          notes: notes.trim() || null,
        };
        const res = await batchesApi.update(initialBatch.id, payload);
        pushToast({
          kind: 'success',
          title: 'Batch Stok Diperbarui',
          detail: res.message,
        });
        onSuccess(res.data);
        onClose();
      }
    } catch (err) {
      setError(err);
      if (isApiError(err)) {
        setFieldErrors(err.fieldErrors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      {error ? <ErrorBanner error={error} title="Gagal menyimpan batch" /> : null}

      {mode === 'create' && !fixedIngredientId && (
        <div className="field">
          <label htmlFor="batch-ingredient">Bahan Baku</label>
          <select
            id="batch-ingredient"
            value={ingredientId}
            onChange={(e) => setIngredientId(e.target.value)}
            disabled={loadingIngredients || submitting}
            required
          >
            {loadingIngredients ? (
              <option value="">Memuat daftar bahan...</option>
            ) : ingredients.length === 0 ? (
              <option value="">Belum ada master bahan</option>
            ) : (
              ingredients.map((ing) => (
                <option key={ing.id} value={ing.id}>
                  {ing.name} ({ing.unit})
                </option>
              ))
            )}
          </select>
          {fieldErrors.ingredient_id && (
            <span className="field__error">{fieldErrors.ingredient_id}</span>
          )}
        </div>
      )}

      <div className="field-row">
        <div className="field">
          <label htmlFor="batch-code">Kode Batch (Opsional)</label>
          <input
            id="batch-code"
            type="text"
            maxLength={60}
            placeholder="Mis. BCH-2026-01"
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value)}
            disabled={submitting}
          />
          {fieldErrors.batch_code && (
            <span className="field__error">{fieldErrors.batch_code}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="batch-quantity">Kuantitas</label>
          <input
            id="batch-quantity"
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            disabled={submitting}
            required
          />
          {fieldErrors.quantity && <span className="field__error">{fieldErrors.quantity}</span>}
        </div>
      </div>

      <div className="field">
        <label htmlFor="batch-expiry">Tanggal Kedaluwarsa</label>
        <input
          id="batch-expiry"
          type="date"
          value={expiryDate}
          onChange={(e) => setExpiryDate(e.target.value)}
          disabled={submitting}
          required
        />
        {fieldErrors.expiry_date && (
          <span className="field__error">{fieldErrors.expiry_date}</span>
        )}
      </div>

      <div className="field">
        <label htmlFor="batch-notes">Catatan Penyimpanan (Opsional)</label>
        <textarea
          id="batch-notes"
          rows={3}
          maxLength={1000}
          placeholder="Mis. Rak chiller atas, gunakan di shift pagi"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={submitting}
        />
        {fieldErrors.notes && <span className="field__error">{fieldErrors.notes}</span>}
      </div>

      <div className="form-actions">
        <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>
          Batal
        </button>
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting
            ? 'Menyimpan...'
            : mode === 'create'
              ? 'Simpan Batch'
              : 'Simpan Perubahan'}
        </button>
      </div>
    </form>
  );
}
