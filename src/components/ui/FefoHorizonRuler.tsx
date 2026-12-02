'use client';

import { useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '@/engine';
import { usePage } from '@/engine/next';
import { idle } from '@/motion/idle';
import type { BatchResponse, ExpirationStatus } from '@/lib/api/types';
import { formatDateId, formatDayStamp, formatDaysRemaining, formatQuantity } from '@/lib/format';
import { DayDotBadge } from './DayDotBadge';

gsap.registerPlugin(ScrollTrigger);

const MIN_DAYS = -10;
const MAX_DAYS = 40;

function computeRatio(days: number): number {
  const clamped = Math.max(MIN_DAYS, Math.min(MAX_DAYS, days));
  return ((clamped - MIN_DAYS) / (MAX_DAYS - MIN_DAYS)) * 100;
}

function classifyForThreshold(days: number, threshold: number): ExpirationStatus {
  if (days < 0) return 'KEDALUWARSA';
  if (days <= threshold) return 'MENDEKATI_KEDALUWARSA';
  return 'AMAN';
}

export function FefoHorizonRuler({
  batches,
  thresholdDays,
  isSimulation,
  onThresholdPreviewChange,
}: {
  batches: BatchResponse[];
  thresholdDays: number;
  isSimulation: boolean;
  onThresholdPreviewChange?: (days: number) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<number | null>(batches[0]?.id ?? null);

  usePage(() => {
    if (prefersReducedMotion()) return;
    const stage = stageRef.current;
    const needle = needleRef.current;
    if (!stage || !needle) return;

    const todayPct = computeRatio(0);
    const tick = () => {
      // Subtle ambient sweep on the "Hari Ini" chronometer needle & glow band
      const sway = Math.sin(idle.t * 1.8) * 1.15 + idle.x * 1.6;
      needle.style.left = `${todayPct + sway}%`;
    };

    const st = ScrollTrigger.create({
      trigger: stage,
      start: 'top bottom',
      end: 'bottom top',
      onToggle: (self) => {
        if (self.isActive) gsap.ticker.add(tick);
        else gsap.ticker.remove(tick);
      },
    });
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      st.kill();
    };
  });

  const sorted = useMemo(
    () => [...batches].sort((a, b) => a.days_remaining - b.days_remaining).slice(0, 12),
    [batches]
  );

  const selectedBatch = sorted.find((b) => b.id === selectedId) ?? sorted[0] ?? null;
  const zeroLeft = computeRatio(0);
  const thresholdLeft = computeRatio(thresholdDays);

  return (
    <section
      ref={stageRef}
      className="fefo-ruler"
      aria-labelledby="fefo-ruler-heading"
    >
      <div className="fefo-ruler__top">
        <div>
          <p className="kicker">
            {isSimulation
              ? 'PERAGA PROTOKOL FEFO (SIMULASI)'
              : 'MISTAR HORIZON FEFO (DATA LANGSUNG)'}
          </p>
          <h2 id="fefo-ruler-heading" className="fefo-ruler__title">
            Garis waktu sisa hari bahan baku
          </h2>
        </div>

        <div className="fefo-ruler__controls">
          <label htmlFor="fefo-threshold-slider" className="fefo-ruler__slider-label">
            <span>Ambang pengingat</span>
            <strong className="mono">{thresholdDays} hari</strong>
          </label>
          {onThresholdPreviewChange && (
            <input
              id="fefo-threshold-slider"
              type="range"
              min={0}
              max={30}
              value={Math.min(30, thresholdDays)}
              onChange={(e) => onThresholdPreviewChange(Number(e.target.value))}
              className="fefo-ruler__range"
            />
          )}
        </div>
      </div>

      <div className="fefo-ruler__scroll-shell">
        <div className="fefo-ruler__track-wrap">
          <div className="fefo-ruler__zones" aria-hidden="true">
            <div
              className="fefo-ruler__zone fefo-ruler__zone--expired"
              style={{ width: `${zeroLeft}%` }}
            >
              <span>KEDALUWARSA (&lt; 0H)</span>
            </div>
            <div
              className="fefo-ruler__zone fefo-ruler__zone--warning"
              style={{
                left: `${zeroLeft}%`,
                width: `${Math.max(4, thresholdLeft - zeroLeft)}%`,
              }}
            >
              <span>PERHATIAN (0..{thresholdDays}H)</span>
            </div>
            <div
              className="fefo-ruler__zone fefo-ruler__zone--safe"
              style={{
                left: `${thresholdLeft}%`,
                width: `${Math.max(4, 100 - thresholdLeft)}%`,
              }}
            >
              <span>AMAN (&gt; {thresholdDays}H)</span>
            </div>
          </div>

          <div className="fefo-ruler__scale" aria-hidden="true">
            {[-10, -5, 0, 7, 14, 21, 30, 40].map((mark) => (
              <div
                key={mark}
                className="fefo-ruler__tick"
                style={{ left: `${computeRatio(mark)}%` }}
              >
                <span>{mark === 0 ? 'HARI INI' : `${mark > 0 ? '+' : ''}${mark}H`}</span>
              </div>
            ))}
          </div>

          <div
            ref={needleRef}
            className="fefo-ruler__needle"
            style={{ left: `${zeroLeft}%` }}
            aria-hidden="true"
          >
            <span className="fefo-ruler__needle-sweep" />
            <span className="fefo-ruler__needle-head">LIVE</span>
          </div>

          <div className="fefo-ruler__pins" role="list" aria-label="Posisi batch pada garis waktu FEFO">
            {sorted.length === 0 ? (
              <p className="fefo-ruler__empty">
                Belum ada batch aktif untuk dipetakan pada mistar horizon.
              </p>
            ) : (
              sorted.map((batch, index) => {
                const effectiveStatus = isSimulation
                  ? classifyForThreshold(batch.days_remaining, thresholdDays)
                  : batch.status;
                const isSelected = selectedBatch?.id === batch.id;
                const lane = index % 3;
                const leftPct = computeRatio(batch.days_remaining);
                const edge = leftPct < 18 ? 'left' : leftPct > 76 ? 'right' : 'center';
                return (
                  <div
                    key={batch.id}
                    role="listitem"
                    data-lane={lane}
                    data-edge={edge}
                    className="fefo-pin-slot"
                    style={{ left: `${Math.max(3, Math.min(97, leftPct))}%` }}
                  >
                    <button
                      type="button"
                      className={`fefo-pin fefo-pin--${effectiveStatus.toLowerCase()} ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => setSelectedId(batch.id)}
                      aria-pressed={isSelected}
                    >
                      <span className="fefo-pin__stamp mono">
                        {formatDayStamp(batch.days_remaining)}
                      </span>
                      <span className="fefo-pin__name">
                        {batch.ingredient_name.replace(' (Simulasi)', '')}
                      </span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      <p className="fefo-ruler__mobile-hint mono" aria-hidden="true">
        Geser mistar ke samping untuk melihat seluruh rentang hari
      </p>

      {selectedBatch && (
        <div className="fefo-ruler__inspector">
          <div className="fefo-ruler__inspector-main">
            <span className="mono fefo-ruler__code">
              {selectedBatch.batch_code || `BATCH-${selectedBatch.id}`}
            </span>
            <strong className="fefo-ruler__item-name">{selectedBatch.ingredient_name}</strong>
            <DayDotBadge
              status={
                isSimulation
                  ? classifyForThreshold(selectedBatch.days_remaining, thresholdDays)
                  : selectedBatch.status
              }
            />
          </div>
          <dl className="fefo-ruler__meta">
            <div>
              <dt>Sisa Waktu</dt>
              <dd className="mono">{formatDaysRemaining(selectedBatch.days_remaining)}</dd>
            </div>
            <div>
              <dt>Kedaluwarsa</dt>
              <dd className="mono">{formatDateId(selectedBatch.expiry_date)}</dd>
            </div>
            <div>
              <dt>Kuantitas</dt>
              <dd className="mono">
                {formatQuantity(selectedBatch.quantity, selectedBatch.unit)}
              </dd>
            </div>
            <div>
              <dt>Catatan</dt>
              <dd>{selectedBatch.notes || 'Tidak ada catatan.'}</dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
