'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { isApiError } from '@/lib/api';
import { formatRoleLabel } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { HealthProbe } from '@/components/ui/HealthProbe';

export function LoginView() {
  const router = useRouter();
  const { user, isAuthenticated, login, logout, refreshProfile } = useAuth();
  const { pushToast, pushError } = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const profile = await login({ username: username.trim(), password });
      pushToast({
        kind: 'success',
        title: 'Berhasil Masuk',
        detail: `Sesi aktif untuk ${profile.full_name} (${formatRoleLabel(profile.role)}).`,
      });
      router.push('/');
    } catch (err) {
      setError(err);
      if (isApiError(err)) setFieldErrors(err.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshProfile = async () => {
    setRefreshing(true);
    try {
      const profile = await refreshProfile();
      if (profile) {
        pushToast({
          kind: 'info',
          title: 'Profil Disegarkan',
          detail: `Akun ${profile.username} berstatus ${profile.is_active ? 'Aktif' : 'Nonaktif'}.`,
        });
      }
    } catch (err) {
      pushError(err, 'Gagal mengambil profil');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="page-shell">
      <section className="page-header">
        <p className="kicker">
          AUTENTIKASI OAUTH2 // /API/V1/AUTH
        </p>
        <h1 className="page-header__title">
          {isAuthenticated ? 'Profil Pengguna Aktif' : 'Masuk ke Sistem Monitoring'}
        </h1>
        <p className="page-header__desc">
          Gunakan kredensial pemilik atau karyawan untuk mengakses endpoint terproteksi pada server
          produksi.
        </p>
      </section>

      <div className="split-panel">
        <div className="split-panel__primary">
          {isAuthenticated && user ? (
            <div className="ledger-card">
              <div className="ledger-card__head">
                <h2>Identitas Sesi</h2>
                <span className="daydot daydot--safe">
                  <span className="daydot__pip" aria-hidden="true" />
                  <span>{user.is_active === false ? 'Nonaktif' : 'Terautentikasi'}</span>
                </span>
              </div>

              <dl className="detail-dl">
                <div>
                  <dt>ID Pengguna</dt>
                  <dd className="mono">#{user.id}</dd>
                </div>
                <div>
                  <dt>Nama Lengkap</dt>
                  <dd>{user.full_name}</dd>
                </div>
                <div>
                  <dt>Username</dt>
                  <dd className="mono">{user.username}</dd>
                </div>
                <div>
                  <dt>Peran Akses</dt>
                  <dd>{formatRoleLabel(user.role)}</dd>
                </div>
              </dl>

              <div className="form-actions form-actions--start">
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleRefreshProfile}
                  disabled={refreshing}
                >
                  {refreshing ? 'Memeriksa...' : 'Verifikasi /auth/me'}
                </button>
                <button type="button" className="btn-danger" onClick={logout}>
                  Keluar (Logout)
                </button>
              </div>
            </div>
          ) : (
            <form className="ledger-card form-stack" onSubmit={handleLogin} noValidate>
              <h2>Formulir Masuk (OAuth2 Password)</h2>
              {error ? <ErrorBanner error={error} title="Autentikasi ditolak" /> : null}

              <div className="field">
                <label htmlFor="login-username">Username</label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  placeholder="Masukkan username akun Anda"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={submitting}
                  required
                />
                {fieldErrors.username && (
                  <span className="field__error">{fieldErrors.username}</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="login-password">Kata Sandi</label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  required
                />
                {fieldErrors.password && (
                  <span className="field__error">{fieldErrors.password}</span>
                )}
              </div>

              <div className="form-actions form-actions--start">
                <button type="submit" className="btn btn-primary" data-fill disabled={submitting}>
                  <span className="btn__fill" aria-hidden="true" />
                  <span>{submitting ? 'Memproses...' : 'Masuk Sekarang'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        <aside className="split-panel__aside">
          <div className="ledger-card">
            <h2>Status Layanan Backend</h2>
            <HealthProbe />
            <ul className="spec-list">
              <li>
                <strong>Peran Pemilik (pemilik)</strong>
                <span>
                  Akses penuh: buat, ubah, dan hapus bahan/batch, ubah ambang pengingat, dan baca
                  log audit keamanan.
                </span>
              </li>
              <li>
                <strong>Peran Karyawan (karyawan)</strong>
                <span>
                  Operasional harian: pantau kedaluwarsa, tambah/ubah bahan dan batch, serta lihat
                  ambang pengingat.
                </span>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
