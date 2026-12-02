'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  batchesApi,
  type BatchResponse,
  type MonitoringSummaryResponse,
} from '@/lib/api';
import { fefoSpecimenBatches } from '@/data/site';
import { formatDateId, formatDaysRemaining, formatQuantity } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import type { AccessDecision, AccessResource, SecurityAction } from '@/lib/security';
import { BatchFormModal } from '@/components/ui/BatchFormModal';
import { DayDotBadge } from '@/components/ui/DayDotBadge';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { FefoHorizonRuler } from '@/components/ui/FefoHorizonRuler';

export function MonitorDashboard() {
  const { isAuthenticated, can } = useAuth();
  const { pushToast, pushError } = useToast();

  const [monitoring, setMonitoring] = useState<MonitoringSummaryResponse | null>(null);
  const [recentSafe, setRecentSafe] = useState<BatchResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [simThreshold, setSimThreshold] = useState(7);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchResponse | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadMonitoring = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [monRes, safeRes] = await Promise.all([
        batchesApi.monitoring(signal),
        batchesApi.list({ status: 'AMAN', page: 1, limit: 6 }, signal),
      ]);
      setMonitoring(monRes.data);
      setRecentSafe(safeRes.data.items);
    } catch (err) {
      if (err instanceof Error && err.message === 'Permintaan dibatalkan.') return;
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadMonitoring(controller.signal));
    return () => controller.abort();
  }, [isAuthenticated, loadMonitoring]);

  const activeMonitoring = isAuthenticated ? monitoring : null;
  const activeError = isAuthenticated ? error : null;

  const handleDeleteBatch = async (batch: BatchResponse) => {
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
      loadMonitoring();
    } catch (err) {
      pushError(err, 'Gagal menghapus batch');
    } finally {
      setDeletingId(null);
    }
  };

  const rulerBatches = useMemo(() => {
    if (!isAuthenticated || !activeMonitoring) return fefoSpecimenBatches;
    return [
      ...activeMonitoring.expired_items,
      ...activeMonitoring.nearing_expiry_items,
      ...recentSafe,
    ];
  }, [isAuthenticated, activeMonitoring, recentSafe]);

  const counts = activeMonitoring?.summary ?? {
    total_batches: fefoSpecimenBatches.length,
    kedaluwarsa_count: fefoSpecimenBatches.filter((b) => b.days_remaining < 0).length,
    mendekati_kedaluwarsa_count: fefoSpecimenBatches.filter(
      (b) => b.days_remaining >= 0 && b.days_remaining <= simThreshold
    ).length,
    aman_count: fefoSpecimenBatches.filter((b) => b.days_remaining > simThreshold).length,
  };

  const activeThreshold = isAuthenticated
    ? activeMonitoring?.reminder_days_threshold ?? 7
    : simThreshold;

  return (
    <div className="page-shell">
      {/* 1. Hero Section */}
      <section className="hero-band">
        <div className="hero-band__meta-row">
          <span className="kicker">
            KENDALI MASA SIMPAN PANGAN UMKM // PROTOKOL FEFO
          </span>
        </div>

        <div className="hero-band__main">
          <h1 className="hero-band__title">
            Pantau kedaluwarsa bahan sebelum terbuang.
          </h1>
          <div className="hero-band__aside">
            <p className="hero-band__lead">
              Setiap batch stok dicatat terpisah beserta sisa hari dan ambang pengingatnya,
              disusun otomatis dari yang paling cepat kedaluwarsa.
            </p>
            <div className="hero-band__actions">
              {isAuthenticated ? (
                <>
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
                    <span>Catat Batch Baru</span>
                  </button>
                  <Link href="/batches" className="btn-outline">
                    Buka Semua Batch FEFO
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/login" className="btn btn-primary" data-fill>
                    <span className="btn__fill" aria-hidden="true" />
                    <span>Masuk untuk Data Langsung</span>
                  </Link>
                  <Link href="/batches" className="btn-outline">
                    Jelajahi Modul Stok
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Signature Moment: Mistar Horizon FEFO */}
      <FefoHorizonRuler
        batches={rulerBatches}
        thresholdDays={activeThreshold}
        isSimulation={!isAuthenticated}
        onThresholdPreviewChange={!isAuthenticated ? setSimThreshold : undefined}
      />

      {/* 3. Summary Telemetry & Priority Queues */}
      <section className="monitor-section" aria-labelledby="summary-heading">
        <div className="section-head">
          <div>
            <p className="kicker">
              {isAuthenticated
                ? 'RINGKASAN LANGSUNG /API/V1/BATCHES/MONITORING'
                : 'PRATINJAU STRUKTUR MONITORING (SIMULASI)'}
            </p>
            <h2 id="summary-heading" className="section-title">
              Status stok dan antrean tindakan cepat
            </h2>
          </div>

          <div className="section-head__actions">
            {isAuthenticated && (
              <button
                type="button"
                className="btn-outline btn-outline--sm"
                onClick={() => loadMonitoring()}
                disabled={loading}
              >
                {loading ? 'Menyegarkan...' : 'Segarkan Data'}
              </button>
            )}
            <Link href="/settings" className="btn-ghost draw">
              Ambang: <span className="mono">{activeThreshold}&nbsp;hari</span>
            </Link>
          </div>
        </div>

        {!isAuthenticated && (
          <div className="notice-strip" role="note">
            <p>
              Anda melihat mode peraga protokol FEFO.{' '}
              <Link href="/login" className="inline-link">
                Masuk dengan akun backend
              </Link>{' '}
              untuk membaca data produksi dari server.
            </p>
          </div>
        )}

        {activeError ? (
          <ErrorBanner
            error={activeError}
            title="Gagal memuat ringkasan monitoring"
            onRetry={() => loadMonitoring()}
          />
        ) : null}

        <div className="metric-grid" role="list" aria-label="Ringkasan jumlah batch">
          <div className="metric-cell" role="listitem">
            <span className="metric-cell__label">Total Batch Aktif</span>
            <strong className="metric-cell__value mono">{counts.total_batches}</strong>
            <span className="metric-cell__note">Seluruh lot tercatat</span>
          </div>
          <div className="metric-cell metric-cell--expired" role="listitem">
            <span className="metric-cell__label">Kedaluwarsa</span>
            <strong className="metric-cell__value mono">{counts.kedaluwarsa_count}</strong>
            <span className="metric-cell__note">Sisa hari &lt; 0, segera isolasi</span>
          </div>
          <div className="metric-cell metric-cell--warning" role="listitem">
            <span className="metric-cell__label">Mendekati Kedaluwarsa</span>
            <strong className="metric-cell__value mono">
              {counts.mendekati_kedaluwarsa_count}
            </strong>
            <span className="metric-cell__note">Dalam batas {activeThreshold} hari</span>
          </div>
          <div className="metric-cell metric-cell--safe" role="listitem">
            <span className="metric-cell__label">Kondisi Aman</span>
            <strong className="metric-cell__value mono">{counts.aman_count}</strong>
            <span className="metric-cell__note">Melewati ambang pengingat</span>
          </div>
        </div>

        {isAuthenticated && activeMonitoring && (
          <div className="priority-grid">
            <PriorityQueuePanel
              title="Batch Kedaluwarsa (Prioritas Isolasi)"
              emptyText="Tidak ada batch kedaluwarsa. Seluruh stok berada dalam masa layak pakai."
              items={activeMonitoring.expired_items}
              can={can}
              deletingId={deletingId}
              onEdit={(b) => {
                setEditingBatch(b);
                setModalOpen(true);
              }}
              onDelete={handleDeleteBatch}
            />

            <PriorityQueuePanel
              title="Mendekati Kedaluwarsa (Prioritas Keluar FEFO)"
              emptyText={`Tidak ada batch yang kedaluwarsa dalam ${activeMonitoring.reminder_days_threshold} hari ke depan.`}
              items={activeMonitoring.nearing_expiry_items}
              can={can}
              deletingId={deletingId}
              onEdit={(b) => {
                setEditingBatch(b);
                setModalOpen(true);
              }}
              onDelete={handleDeleteBatch}
            />
          </div>
        )}
      </section>

      <BatchFormModal
        open={modalOpen}
        mode={editingBatch ? 'edit' : 'create'}
        initialBatch={editingBatch}
        onClose={() => {
          setModalOpen(false);
          setEditingBatch(null);
        }}
        onSuccess={() => loadMonitoring()}
      />
    </div>
  );
}

function PriorityQueuePanel({
  title,
  emptyText,
  items,
  can,
  deletingId,
  onEdit,
  onDelete,
}: {
  title: string;
  emptyText: string;
  items: BatchResponse[];
  can: (action: SecurityAction, resource?: AccessResource) => AccessDecision;
  deletingId: number | null;
  onEdit: (batch: BatchResponse) => void;
  onDelete: (batch: BatchResponse) => void;
}) {
  return (
    <div className="queue-panel">
      <div className="queue-panel__head">
        <h3>{title}</h3>
        <span className="mono queue-panel__count">{items.length} item</span>
      </div>

      {items.length === 0 ? (
        <p className="queue-panel__empty">{emptyText}</p>
      ) : (
        <ul className="queue-list">
          {items.map((item) => {
            const editDecision = can('batch:update', { batchStatus: item.status });
            const deleteDecision = can('batch:delete', { batchStatus: item.status });
            return (
              <li key={item.id} className="queue-row">
                <div className="queue-row__info">
                  <div className="queue-row__top">
                    <Link href={`/ingredients/${item.ingredient_id}`} className="queue-row__name draw">
                      {item.ingredient_name}
                    </Link>
                    <DayDotBadge status={item.status} compact />
                  </div>
                  <div className="queue-row__meta mono">
                    <span>{item.batch_code || `BATCH-${item.id}`}</span>
                    <span>{formatQuantity(item.quantity, item.unit)}</span>
                    <span>Exp: {formatDateId(item.expiry_date)}</span>
                    <span>{formatDaysRemaining(item.days_remaining)}</span>
                  </div>
                </div>

                <div className="queue-row__actions">
                  <button
                    type="button"
                    className="btn-outline btn-outline--sm"
                    disabled={!editDecision.allowed}
                    title={editDecision.reason}
                    onClick={() => onEdit(item)}
                  >
                    {editDecision.allowed ? 'Ubah' : 'Kunci ABAC'}
                  </button>
                  {deleteDecision.allowed && (
                    <button
                      type="button"
                      className="btn-danger btn-danger--sm"
                      onClick={() => onDelete(item)}
                      disabled={deletingId === item.id}
                    >
                      {deletingId === item.id ? 'Menghapus...' : 'Hapus'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
