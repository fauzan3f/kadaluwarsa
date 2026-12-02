'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  isApiError,
  reminderSettingsApi,
  type ReminderSettingResponse,
} from '@/lib/api';
import { formatDateTimeId, formatRoleLabel } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { HealthProbe } from '@/components/ui/HealthProbe';
import { AuthGateBanner } from './AuthGateBanner';

export function SettingsView() {
  const { user, isAuthenticated, isOwner, can } = useAuth();
  const { pushToast } = useToast();

  const [setting, setSetting] = useState<ReminderSettingResponse | null>(null);
  const [thresholdInput, setThresholdInput] = useState<string>('7');
  const reminderWriteDecision = can('reminder:update', {
    reminderDays: Number(thresholdInput),
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const loadSettings = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await reminderSettingsApi.get(signal);
      setSetting(res.data);
      setThresholdInput(String(res.data.reminder_days_threshold));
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
    void Promise.resolve().then(() => loadSettings(controller.signal));
    return () => controller.abort();
  }, [isAuthenticated, loadSettings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const parsed = Number(thresholdInput);
      const res = await reminderSettingsApi.update({
        reminder_days_threshold: parsed,
      });
      setSetting(res.data);
      setThresholdInput(String(res.data.reminder_days_threshold));
      pushToast({
        kind: 'success',
        title: 'Ambang Pengingat Diperbarui',
        detail: res.message,
      });
    } catch (err) {
      setSaveError(err);
      if (isApiError(err)) setFieldErrors(err.fieldErrors);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-shell">
      <section className="page-header">
        <p className="kicker">
          AMBANG PENGINGAT GLOBAL // /API/V1/REMINDER-SETTINGS
        </p>
        <h1 className="page-header__title">
          Pengaturan Ambang Kedaluwarsa
        </h1>
        <p className="page-header__desc">
          Menentukan berapa hari sebelum tanggal kedaluwarsa sebuah batch diklasifikasikan sebagai{' '}
          <span className="mono">MENDEKATI_KEDALUWARSA</span> (rentang 0 hingga 365 hari).
        </p>
      </section>

      {!isAuthenticated ? (
        <>
          <AuthGateBanner
            moduleName="Pengaturan Pengingat"
            description="Masuk untuk melihat ambang pengingat aktif atau memperbarui konfigurasi global (khusus peran pemilik)."
          />

          <section className="split-panel" aria-label="Pratinjau konfigurasi ambang pengingat">
            <div className="split-panel__primary">
              <div className="ledger-card">
                <div className="ledger-card__head">
                  <h2>Pratinjau Ambang Pengingat (Simulasi)</h2>
                  <span className="mono nowrap">{thresholdInput}&nbsp;hari</span>
                </div>
                <p className="page-header__desc">
                  Simulasi pilihan ambang hari peringatan sebelum tanggal kedaluwarsa:
                </p>
                <div className="preset-row" role="group" aria-label="Simulasi pilihan ambang hari">
                  {[3, 7, 14, 30].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`filter-chip ${Number(thresholdInput) === preset ? 'is-active' : ''}`}
                      onClick={() => setThresholdInput(String(preset))}
                    >
                      {preset} hari
                    </button>
                  ))}
                </div>
                <dl className="detail-dl">
                  <div>
                    <dt>Status Terklasifikasi</dt>
                    <dd className="mono">0 .. {thresholdInput} hari</dd>
                  </div>
                  <div>
                    <dt>Otorisasi Perubahan</dt>
                    <dd>Pemilik (Owner)</dd>
                  </div>
                </dl>
              </div>
            </div>
            <aside className="split-panel__aside">
              <div className="ledger-card">
                <h2>Status Layanan Backend</h2>
                <HealthProbe />
              </div>
            </aside>
          </section>
        </>
      ) : (
        <div className="split-panel">
          <div className="split-panel__primary">
            {error ? (
              <ErrorBanner
                error={error}
                title="Gagal memuat pengaturan"
                onRetry={() => loadSettings()}
              />
            ) : null}

            <form className="ledger-card form-stack" onSubmit={handleSave} noValidate>
              <div className="ledger-card__head">
                <h2>Konfigurasi Global</h2>
                {loading && <span className="mono">Memuat...</span>}
              </div>

              {saveError ? (
                <ErrorBanner error={saveError} title="Gagal memperbarui ambang" />
              ) : null}

              {!reminderWriteDecision.allowed && (
                <div className="notice-strip" role="note">
                  <p>
                    <strong>
                      Keputusan {reminderWriteDecision.layer} ({reminderWriteDecision.ruleId}):
                    </strong>{' '}
                    {reminderWriteDecision.reason}
                  </p>
                </div>
              )}

              <div className="field">
                <label htmlFor="reminder-days">Ambang Hari Pengingat (0 sampai 365 hari)</label>
                <input
                  id="reminder-days"
                  type="number"
                  min={0}
                  max={365}
                  step={1}
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value)}
                  disabled={saving || !isOwner}
                  required
                />
                {fieldErrors.reminder_days_threshold && (
                  <span className="field__error">{fieldErrors.reminder_days_threshold}</span>
                )}
              </div>

              <div className="preset-row" role="group" aria-label="Pilihan cepat ambang hari">
                {[3, 7, 14, 30].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`filter-chip ${Number(thresholdInput) === preset ? 'is-active' : ''}`}
                    disabled={!isOwner || saving}
                    onClick={() => setThresholdInput(String(preset))}
                  >
                    {preset} hari
                  </button>
                ))}
              </div>

              {setting && (
                <dl className="detail-dl">
                  <div>
                    <dt>ID Pengaturan</dt>
                    <dd className="mono">#{setting.id}</dd>
                  </div>
                  <div>
                    <dt>Ambang Aktif</dt>
                    <dd className="mono">{setting.reminder_days_threshold} hari</dd>
                  </div>
                  <div>
                    <dt>Diperbarui Oleh (User ID)</dt>
                    <dd className="mono">{setting.updated_by ?? '-'}</dd>
                  </div>
                  <div>
                    <dt>Terakhir Diubah</dt>
                    <dd className="mono">{formatDateTimeId(setting.updated_at)}</dd>
                  </div>
                </dl>
              )}

              {isOwner && (
                <div className="form-actions form-actions--start">
                  <button type="submit" className="btn btn-primary" data-fill disabled={saving}>
                    <span className="btn__fill" aria-hidden="true" />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Ambang Pengingat'}</span>
                  </button>
                </div>
              )}
            </form>
          </div>

          <aside className="split-panel__aside">
            <div className="ledger-card">
              <h2>Telemetri Koneksi &amp; Profil</h2>
              <HealthProbe />
              {user && (
                <dl className="detail-dl">
                  <div>
                    <dt>Pengguna</dt>
                    <dd>{user.full_name}</dd>
                  </div>
                  <div>
                    <dt>Username</dt>
                    <dd className="mono">{user.username}</dd>
                  </div>
                  <div>
                    <dt>Peran</dt>
                    <dd>{formatRoleLabel(user.role)}</dd>
                  </div>
                </dl>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
