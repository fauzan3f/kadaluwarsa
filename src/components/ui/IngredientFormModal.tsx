'use client';

import { useState, type FormEvent } from 'react';
import {
  ingredientsApi,
  isApiError,
  type IngredientCreate,
  type IngredientResponse,
  type IngredientUpdate,
} from '@/lib/api';
import { useToast } from '@/components/providers/ToastProvider';
import { ErrorBanner } from './ErrorBanner';
import { ModalDrawer } from './ModalDrawer';

interface IngredientFormProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialIngredient?: Pick<IngredientResponse, 'id' | 'name' | 'unit' | 'description'> | null;
  onClose: () => void;
  onSuccess: (saved: IngredientResponse) => void;
}

export function IngredientFormModal(props: IngredientFormProps) {
  const { open, mode, initialIngredient, onClose } = props;
  const formKey = `${mode}-${initialIngredient?.id ?? 'new'}`;

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Tambah Master Bahan Baku' : 'Ubah Master Bahan Baku'}
      subtitle="Master bahan menjadi induk agregasi seluruh batch stok FEFO."
    >
      {open ? <IngredientFormBody key={formKey} {...props} /> : null}
    </ModalDrawer>
  );
}

function IngredientFormBody({
  mode,
  initialIngredient,
  onClose,
  onSuccess,
}: IngredientFormProps) {
  const { pushToast } = useToast();
  const [name, setName] = useState(() =>
    mode === 'edit' && initialIngredient ? initialIngredient.name : ''
  );
  const [unit, setUnit] = useState(() =>
    mode === 'edit' && initialIngredient ? initialIngredient.unit : 'kg'
  );
  const [description, setDescription] = useState(() =>
    mode === 'edit' && initialIngredient ? initialIngredient.description ?? '' : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      if (mode === 'create') {
        const payload: IngredientCreate = {
          name: name.trim(),
          unit: unit.trim(),
          description: description.trim() || null,
        };
        const res = await ingredientsApi.create(payload);
        pushToast({
          kind: 'success',
          title: 'Bahan Baku Ditambahkan',
          detail: res.message,
        });
        onSuccess(res.data);
        onClose();
      } else if (initialIngredient) {
        const payload: IngredientUpdate = {
          name: name.trim(),
          unit: unit.trim(),
          description: description.trim() || null,
        };
        const res = await ingredientsApi.update(initialIngredient.id, payload);
        pushToast({
          kind: 'success',
          title: 'Bahan Baku Diperbarui',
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
      {error ? <ErrorBanner error={error} title="Gagal menyimpan bahan" /> : null}

      <div className="field">
        <label htmlFor="ing-name">Nama Bahan</label>
        <input
          id="ing-name"
          type="text"
          minLength={1}
          maxLength={150}
          placeholder="Mis. Susu Segar Pasteurisasi"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={submitting}
          required
        />
        {fieldErrors.name && <span className="field__error">{fieldErrors.name}</span>}
      </div>

      <div className="field">
        <label htmlFor="ing-unit">Satuan Ukur</label>
        <input
          id="ing-unit"
          type="text"
          minLength={1}
          maxLength={30}
          placeholder="kg, liter, gram, pcs, dus"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          disabled={submitting}
          required
        />
        {fieldErrors.unit && <span className="field__error">{fieldErrors.unit}</span>}
      </div>

      <div className="field">
        <label htmlFor="ing-desc">Deskripsi / Instruksi Penyimpanan (Opsional)</label>
        <textarea
          id="ing-desc"
          rows={3}
          maxLength={1000}
          placeholder="Mis. Simpan pada suhu 2 hingga 4 derajat Celcius"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={submitting}
        />
        {fieldErrors.description && (
          <span className="field__error">{fieldErrors.description}</span>
        )}
      </div>

      <div className="form-actions">
        <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>
          Batal
        </button>
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Menyimpan...' : mode === 'create' ? 'Simpan Bahan' : 'Simpan Perubahan'}
        </button>
      </div>
    </form>
  );
}
