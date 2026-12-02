'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { API_BASE_URL } from '@/lib/api';
import {
  STRIDE_THREATS,
  THREAT_ACTORS,
  createOidcPkceAuthorizeRequest,
  decryptAesGcm,
  encryptAesGcm,
  evaluateAccess,
  getJwtRemainingSeconds,
  getRolePermissions,
  isSecureTransportUrl,
  normalizeSecurityRole,
  sha256Hex,
  type SecurityAction,
  type SecurityRole,
  type StrideCategory,
} from '@/lib/security';
import type { ExpirationStatus } from '@/lib/api/types';
import { formatRoleLabel } from '@/lib/format';
import { useAuth } from '@/components/providers/AuthProvider';

const STRIDE_FILTERS: (StrideCategory | 'ALL')[] = [
  'ALL',
  'Spoofing',
  'Tampering',
  'Repudiation',
  'Information Disclosure',
  'Denial of Service',
  'Elevation of Privilege',
];

const SIM_ACTIONS: { value: SecurityAction; label: string }[] = [
  { value: 'batch:create', label: 'batch:create (Catat Batch Baru)' },
  { value: 'batch:update', label: 'batch:update (Ubah Batch Stok)' },
  { value: 'batch:delete', label: 'batch:delete (Hapus Batch)' },
  { value: 'ingredient:delete', label: 'ingredient:delete (Hapus Bahan)' },
  { value: 'reminder:update', label: 'reminder:update (Ubah Ambang Pengingat)' },
  { value: 'audit:read', label: 'audit:read (Baca Log Audit)' },
];

export function SecurityCenterView() {
  const { user, token, tokenClaims, isAuthenticated } = useAuth();

  // 1. STRIDE filter
  const [strideFilter, setStrideFilter] = useState<StrideCategory | 'ALL'>('ALL');

  // 2. RBAC + ABAC interactive evaluator
  const [simRole, setSimRole] = useState<SecurityRole>('karyawan');
  const [simActive, setSimActive] = useState<boolean>(true);
  const [simAction, setSimAction] = useState<SecurityAction>('batch:update');
  const [simBatchStatus, setSimBatchStatus] = useState<ExpirationStatus>('KEDALUWARSA');
  const [simHttps, setSimHttps] = useState<boolean>(true);

  const simDecision = useMemo(
    () =>
      evaluateAccess(
        {
          role: simRole,
          isAuthenticated: simRole !== 'tamu',
          isActive: simActive,
        },
        simAction,
        { batchStatus: simBatchStatus, reminderDays: 7 },
        { transportSecure: simHttps }
      ),
    [simRole, simActive, simAction, simBatchStatus, simHttps]
  );

  const currentRole = normalizeSecurityRole(user?.role, isAuthenticated);
  const currentPermissions = getRolePermissions(currentRole);

  // 3. OIDC PKCE Generator Demo
  const [pkceSample, setPkceSample] = useState<{
    url: string;
    state: string;
    nonce: string;
    codeChallenge: string;
  } | null>(null);

  const handleGeneratePkce = async () => {
    const req = await createOidcPkceAuthorizeRequest({
      authorizationEndpoint: `${API_BASE_URL}/api/v1/auth/oidc/authorize`,
      clientId: 'fefo-ledger-web',
      redirectUri:
        typeof window !== 'undefined'
          ? `${window.location.origin}/login`
          : 'https://fefo.example.com/login',
      scope: 'openid profile email role',
    });
    setPkceSample(req);
  };

  // 4. Web Crypto AES-256-GCM + SHA-256 Sandbox
  const [plainInput, setPlainInput] = useState(
    'Batch #SIM-SS-01 Susu Segar disegel sebelum audit.'
  );
  const [cipherOutput, setCipherOutput] = useState('');
  const [decryptedOutput, setDecryptedOutput] = useState('');
  const [hashOutput, setHashOutput] = useState('');

  const handleEncryptDemo = async () => {
    const [cipher, hash] = await Promise.all([
      encryptAesGcm(plainInput),
      sha256Hex(plainInput),
    ]);
    setCipherOutput(cipher);
    setHashOutput(hash);
    const plain = await decryptAesGcm(cipher);
    setDecryptedOutput(plain ?? 'Gagal mendekripsi');
  };

  const remainingSec = getJwtRemainingSeconds(token);
  const transportSecure = isSecureTransportUrl(API_BASE_URL);

  return (
    <div className="page-shell">
      <section className="page-header">
        <p className="kicker">ARSITEKTUR KEAMANAN APLIKASI // SUBCPMK-4 &amp; SUBCPMK-5</p>
        <h1 className="page-header__title">Pusat Keamanan, Kebijakan &amp; Audit</h1>
        <p className="page-header__desc">
          Implementasi terintegrasi 4 pilar keamanan: Threat Modeling (STRIDE), RBAC &amp; ABAC,
          OAuth 2.0 &amp; OpenID Connect (PKCE), serta Enkripsi &amp; Audit Trail.
        </p>
      </section>

      {/* Ringkasan Postur Keamanan Saat Ini */}
      <section className="metric-grid" aria-label="Postur keamanan sesi saat ini">
        <div className="metric-cell">
          <span className="metric-cell__label">Peran Sesi Aktif</span>
          <strong className="metric-cell__value metric-cell__value--sm">
            {isAuthenticated ? formatRoleLabel(user?.role) : 'Tamu (Anonim)'}
          </strong>
          <span className="metric-cell__note">
            {currentPermissions.length} izin RBAC aktif
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-cell__label">Transport API</span>
          <strong className="metric-cell__value metric-cell__value--sm mono">
            {transportSecure ? 'HTTPS / TLS' : 'TIDAK AMAN'}
          </strong>
          <span className="metric-cell__note">{API_BASE_URL}</span>
        </div>
        <div className="metric-cell">
          <span className="metric-cell__label">Token OAuth2 JWT</span>
          <strong className="metric-cell__value metric-cell__value--sm mono">
            {token
              ? remainingSec !== null
                ? `Aktif (${remainingSec}d)`
                : 'Aktif'
              : 'Belum Masuk'}
          </strong>
          <span className="metric-cell__note">Cek exp otomatis sebelum request</span>
        </div>
        <div className="metric-cell">
          <span className="metric-cell__label">Ancaman STRIDE</span>
          <strong className="metric-cell__value mono">{STRIDE_THREATS.length}</strong>
          <span className="metric-cell__note">Seluruh aktor &amp; aset dipetakan</span>
        </div>
      </section>

      {/* 1. Threat Modeling (STRIDE) */}
      <section className="ledger-section" aria-labelledby="stride-heading">
        <div className="section-head">
          <div>
            <p className="kicker">PILAR 1 // THREAT MODELING (STRIDE)</p>
            <h2 id="stride-heading" className="section-title">
              Aktor &amp; Matriks Ancaman STRIDE
            </h2>
          </div>
          <div className="chip-group" role="group" aria-label="Filter kategori STRIDE">
            {STRIDE_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`filter-chip ${strideFilter === cat ? 'is-active' : ''}`}
                onClick={() => setStrideFilter(cat)}
              >
                {cat === 'ALL' ? 'Semua Kategori' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="actor-grid">
          {THREAT_ACTORS.map((actor) => (
            <article key={actor.id} className="ledger-card">
              <div className="ledger-card__head">
                <span className="mono kicker">{actor.id}</span>
                <span className="audit-action-tag mono">{actor.trustLevel}</span>
              </div>
              <h3>{actor.name}</h3>
              <p className="page-header__desc">{actor.description}</p>
              <p className="mono table-note">Aset: {actor.assetsAccessed.join(' · ')}</p>
            </article>
          ))}
        </div>

        <div className="ledger-table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>ID &amp; Kategori</th>
                <th>Aktor &amp; Aset</th>
                <th>Skenario Ancaman</th>
                <th>Mitigasi Frontend &amp; Backend</th>
                <th>Keparahan</th>
              </tr>
            </thead>
            <tbody>
              {STRIDE_THREATS.filter((t) =>
                strideFilter === 'ALL' ? true : t.category === strideFilter
              ).map((t) => (
                <tr key={t.id}>
                  <td className="mono" data-label="ID & Kategori">
                    <strong>{t.id}</strong>
                    <span className="table-note">{t.category}</span>
                  </td>
                  <td data-label="Aktor & Aset">
                    <strong>{t.actor}</strong>
                    <span className="table-note">{t.asset}</span>
                  </td>
                  <td data-label="Skenario">{t.scenario}</td>
                  <td data-label="Mitigasi">
                    <strong>FE:</strong> {t.mitigationFrontend}
                    <span className="table-note">
                      <strong>BE:</strong> {t.mitigationBackend}
                    </span>
                  </td>
                  <td data-label="Keparahan">
                    <span
                      className={`daydot daydot--${t.severity === 'KRITIS' ? 'expired' : t.severity === 'TINGGI' ? 'warning' : 'safe'}`}
                    >
                      <span className="daydot__pip" aria-hidden="true" />
                      <span>{t.severity}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. RBAC & ABAC Policy Simulator */}
      <section className="ledger-section" aria-labelledby="abac-heading">
        <div>
          <p className="kicker">PILAR 2 // RBAC &amp; ATTRIBUTE-BASED ACCESS CONTROL</p>
          <h2 id="abac-heading" className="section-title">
            Evaluator Kebijakan RBAC + ABAC Langsung
          </h2>
        </div>

        <div className="split-panel">
          <div className="split-panel__primary">
            <div className="ledger-card form-stack">
              <h3>Simulasikan Atribut Subjek, Sumber Daya &amp; Lingkungan</h3>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="sim-role">Peran RBAC (Subject Role)</label>
                  <select
                    id="sim-role"
                    value={simRole}
                    onChange={(e) => setSimRole(e.target.value as SecurityRole)}
                  >
                    <option value="pemilik">pemilik (Owner)</option>
                    <option value="karyawan">karyawan (Staff)</option>
                    <option value="tamu">tamu (Belum Masuk)</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="sim-action">Aksi Target</label>
                  <select
                    id="sim-action"
                    value={simAction}
                    onChange={(e) => setSimAction(e.target.value as SecurityAction)}
                  >
                    {SIM_ACTIONS.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="sim-status">Atribut Batch (Resource.status)</label>
                  <select
                    id="sim-status"
                    value={simBatchStatus}
                    onChange={(e) => setSimBatchStatus(e.target.value as ExpirationStatus)}
                  >
                    <option value="KEDALUWARSA">KEDALUWARSA</option>
                    <option value="MENDEKATI_KEDALUWARSA">MENDEKATI_KEDALUWARSA</option>
                    <option value="AMAN">AMAN</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="sim-active">Atribut Akun (Subject.is_active)</label>
                  <select
                    id="sim-active"
                    value={simActive ? 'true' : 'false'}
                    onChange={(e) => setSimActive(e.target.value === 'true')}
                  >
                    <option value="true">true (Akun Aktif)</option>
                    <option value="false">false (Akun Dinonaktifkan)</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="sim-https">Atribut Lingkungan (Transport)</label>
                <select
                  id="sim-https"
                  value={simHttps ? 'true' : 'false'}
                  onChange={(e) => setSimHttps(e.target.value === 'true')}
                >
                  <option value="true">HTTPS / TLS Terverifikasi</option>
                  <option value="false">HTTP Polos (Tidak Aman)</option>
                </select>
              </div>
            </div>
          </div>

          <aside className="split-panel__aside">
            <div className="ledger-card">
              <div className="ledger-card__head">
                <h3>Keputusan PDP</h3>
                <span
                  className={`daydot daydot--${simDecision.allowed ? 'safe' : 'expired'}`}
                >
                  <span className="daydot__pip" aria-hidden="true" />
                  <span>{simDecision.allowed ? 'DIIZINKAN (ALLOW)' : 'DITOLAK (DENY)'}</span>
                </span>
              </div>

              <dl className="detail-dl">
                <div>
                  <dt>Lapisan Pemutus</dt>
                  <dd className="mono">{simDecision.layer}</dd>
                </div>
                <div>
                  <dt>ID Aturan</dt>
                  <dd className="mono">{simDecision.ruleId}</dd>
                </div>
              </dl>

              <p className="page-header__desc">{simDecision.reason}</p>
            </div>
          </aside>
        </div>
      </section>

      {/* 3. OAuth 2.0 & OpenID Connect */}
      <section className="ledger-section" aria-labelledby="oidc-heading">
        <div>
          <p className="kicker">PILAR 3 // OAUTH 2.0 &amp; OPENID CONNECT (PKCE)</p>
          <h2 id="oidc-heading" className="section-title">
            Inspektor Token OAuth2 &amp; Generator OIDC PKCE
          </h2>
        </div>

        <div className="split-panel">
          <div className="split-panel__primary">
            <div className="ledger-card">
              <h3>Klaim JWT Sesi Saat Ini</h3>
              {tokenClaims ? (
                <pre className="audit-json mono">{JSON.stringify(tokenClaims, null, 2)}</pre>
              ) : (
                <p className="page-header__desc">
                  Belum ada JWT Bearer aktif.{' '}
                  <Link href="/login" className="inline-link">
                    Masuk melalui /login
                  </Link>{' '}
                  untuk menginspeksi klaim token sesi langsung.
                </p>
              )}
            </div>
          </div>

          <aside className="split-panel__aside">
            <div className="ledger-card">
              <h3>Generator OIDC Authorization + PKCE (S256)</h3>
              <p className="page-header__desc">
                Menghasilkan <code>code_challenge</code> (SHA-256), <code>state</code>, dan{' '}
                <code>nonce</code> via Web Crypto untuk alur OIDC Authorization Code.
              </p>
              <button type="button" className="btn-outline" onClick={handleGeneratePkce}>
                Bangkitkan Parameter PKCE
              </button>
              {pkceSample && (
                <pre className="audit-json mono">{JSON.stringify(pkceSample, null, 2)}</pre>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* 4. Encryption & Audit Trail */}
      <section className="ledger-section" aria-labelledby="crypto-heading">
        <div>
          <p className="kicker">PILAR 4 // ENKRIPSI &amp; AUDIT TRAIL</p>
          <h2 id="crypto-heading" className="section-title">
            Enkripsi AES-256-GCM (Web Crypto), SHA-256 &amp; Jejak Audit
          </h2>
        </div>

        <div className="split-panel">
          <div className="split-panel__primary">
            <div className="ledger-card form-stack">
              <h3>Uji Enkripsi AES-256-GCM &amp; Hash Integritas SHA-256</h3>
              <div className="field">
                <label htmlFor="crypto-plain">Payload Sensitif / Catatan Audit</label>
                <input
                  id="crypto-plain"
                  type="text"
                  value={plainInput}
                  onChange={(e) => setPlainInput(e.target.value)}
                />
              </div>
              <div className="form-actions form-actions--start">
                <button type="button" className="btn-primary" onClick={handleEncryptDemo}>
                  Enkripsi &amp; Hitung SHA-256
                </button>
              </div>
              {cipherOutput && (
                <div className="form-stack">
                  <div>
                    <span className="kicker">Ciphertext (AES-256-GCM + IV 96-bit)</span>
                    <pre className="audit-json mono">{cipherOutput}</pre>
                  </div>
                  <div>
                    <span className="kicker">SHA-256 Integrity Checksum</span>
                    <pre className="audit-json mono">{hashOutput}</pre>
                  </div>
                  <div>
                    <span className="kicker">Hasil Dekripsi Verifikasi</span>
                    <pre className="audit-json mono">{decryptedOutput}</pre>
                  </div>
                </div>
              )}
            </div>
          </div>

          <aside className="split-panel__aside">
            <div className="ledger-card">
              <h3>Audit Trail Immutable &amp; Pentest</h3>
              <p className="page-header__desc">
                Setiap mutasi bahan, batch, login, dan pengaturan ambang pengingat dicatat pada
                endpoint <code>GET /api/v1/audit-logs</code> (khusus peran Pemilik).
              </p>
              <div className="form-actions form-actions--start">
                <Link href="/audit-logs" className="btn btn-primary" data-fill>
                  <span className="btn__fill" aria-hidden="true" />
                  <span>Buka Log Audit Keamanan</span>
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
