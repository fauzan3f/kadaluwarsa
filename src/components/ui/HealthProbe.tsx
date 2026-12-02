'use client';

import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage, healthApi } from '@/lib/api';

type ProbeState = 'checking' | 'healthy' | 'error';

interface CachedHealth {
  state: ProbeState;
  latencyMs: number | null;
  message: string;
  checkedAt: number;
}

let sharedCache: CachedHealth | null = null;
let inFlightCheck: Promise<CachedHealth> | null = null;
const CACHE_TTL_MS = 15000;

async function runSharedHealthCheck(force = false): Promise<CachedHealth> {
  if (!force && sharedCache && Date.now() - sharedCache.checkedAt < CACHE_TTL_MS) {
    return sharedCache;
  }
  if (!force && inFlightCheck) {
    return inFlightCheck;
  }

  inFlightCheck = (async () => {
    const started = performance.now();
    try {
      const res = await healthApi.check();
      const result: CachedHealth = {
        state: 'healthy',
        latencyMs: Math.round(performance.now() - started),
        message: res.message || 'Service is healthy',
        checkedAt: Date.now(),
      };
      sharedCache = result;
      return result;
    } catch (err) {
      const result: CachedHealth = {
        state: 'error',
        latencyMs: null,
        message: getErrorMessage(err),
        checkedAt: Date.now(),
      };
      sharedCache = result;
      return result;
    } finally {
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

export function HealthProbe({ compact = false }: { compact?: boolean }) {
  const [health, setHealth] = useState<CachedHealth>({
    state: 'checking',
    latencyMs: null,
    message: 'Memeriksa koneksi backend...',
    checkedAt: 0,
  });

  const checkHealth = useCallback(async (force = false) => {
    if (force) {
      setHealth((prev) => ({ ...prev, state: 'checking' }));
    }
    const result = await runSharedHealthCheck(force);
    setHealth(result);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void runSharedHealthCheck(false).then((result) => {
        if (active) setHealth(result);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div
      className={`health-probe health-probe--${health.state} ${compact ? 'health-probe--compact' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="health-probe__dot" aria-hidden="true" />
      <span className="health-probe__label">
        {health.state === 'checking'
          ? 'Memeriksa API'
          : health.state === 'healthy'
            ? `API Aktif${health.latencyMs !== null ? ` (${health.latencyMs} ms)` : ''}`
            : 'API Tidak Terjangkau'}
      </span>
      {!compact && (
        <>
          <span className="health-probe__msg">{health.message}</span>
          <button
            type="button"
            className="btn-ghost btn-ghost--xs"
            onClick={() => checkHealth(true)}
            disabled={health.state === 'checking'}
          >
            Uji Ulang
          </button>
        </>
      )}
    </div>
  );
}
