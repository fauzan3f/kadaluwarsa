# SECURITY_BLUEPRINT.md — Integrasi 4 Pilar Keamanan, SubCPMK-4/5 & Skenario Pentest Blue/Red Team

Dokumen ini melengkapi implementasi keamanan yang sudah berjalan pada aplikasi frontend Next.js (`src/lib/security/` & rute `/security`) dengan panduan penerapan **step-by-step** untuk sisi **Backend Python (FastAPI)** serta skenario kolaborasi **Vulnerability & Penetration Testing (Blue Team & Red Team)** dalam bentuk video bersama 1 tim partner.

---

## 1. Peta Aktor yang Terlibat

| ID | Aktor | Peran / Konteks | Hak Akses Utama |
|---|---|---|---|
| **ACT-01** | `Pemilik UMKM (pemilik)` | Pemilik usaha / manajer gudang | CRUD seluruh bahan & batch, hapus permanen, ubah ambang pengingat (`PUT /reminder-settings`), baca `GET /audit-logs`, buka `/security`. |
| **ACT-02** | `Karyawan Dapur/Gudang (karyawan)` | Staf operasional harian | Baca monitoring & daftar batch FEFO, tambah/ubah bahan & batch non-kedaluwarsa, baca `GET /reminder-settings`. Dilarang menghapus atau membaca audit log. |
| **ACT-03** | `Pengguna Anonim / Tamu` | Pengunjung sebelum login | Hanya `GET /api/v1/health` dan mode peraga simulasi di frontend. |
| **ACT-04** | `Penyerang / Red Team` | Tim penguji penetrasi eksternal | Menguji celah SPOOFING, IDOR, Broken Access Control, SQLi, XSS, Brute-Force, Tampering. |
| **ACT-05** | `Blue Team / Maintainer` | Tim pengembang bertahan | Menjalankan SAST, SCA, DAST terkontrol, pemantauan log audit, patching temuan, dan pembaruan Risk Register. |

---

## 2. Penerapan Step-by-Step 4 Pilar Keamanan

### Pilar 1: Threat Modeling (STRIDE)
Sudah diterapkan secara interaktif di `/security` (`src/lib/security/stride.ts`):
1. **Spoofing (`STR-S1`):**
   - *Frontend:* Cek masa berlaku JWT (`isJwtExpired`) di `src/lib/api/client.ts` sebelum mengirim header `Authorization: Bearer`, hapus sesi otomatis pada HTTP `401` (`onUnauthorized`), dan dukung `state` + `nonce` + `PKCE` untuk OIDC.
   - *Backend Python:* Verifikasi tanda tangan JWT (`HS256`/`RS256`), `exp`, dan `sub`; hash password dengan `passlib[bcrypt]`/`argon2-cffi`; terapkan rate-limit pada `POST /api/v1/auth/login`.
2. **Tampering (`STR-T1`):**
   - *Frontend:* Aturan **ABAC-02** di `src/lib/security/access-control.ts` mengunci aksi ubah batch apabila `role === 'karyawan'` dan `batch.status === 'KEDALUWARSA'`.
   - *Backend Python:* Validasi ketat Pydantic (`BatchUpdate`, `ReminderSettingUpdate`), plus cek ABAC server-side sebelum update database.
3. **Repudiation (`STR-R1`):**
   - *Frontend:* Tampilan `/audit-logs` (`GET /api/v1/audit-logs`) menampilkan `username_snapshot`, `action`, `entity_type`, `entity_id`, `created_at`, dan payload JSON `details`, plus hash integritas SHA-256 (`sha256Hex`).
   - *Backend Python:* Catat setiap mutasi ke tabel `audit_logs` yang *append-only* (tanpa endpoint `PUT`/`DELETE` pada audit logs).
4. **Information Disclosure (`STR-I1`):**
   - *Frontend:* Penegakan URL `https://` (`isSecureTransportUrl`), enkripsi **AES-256-GCM** Web Crypto (`encryptAesGcm`/`decryptAesGcm`), dan response `AuthUserSummary` bebas `hashed_password`.
   - *Backend Python:* Nonaktifkan stack trace mentah pada produksi, konfigurasi CORS whitelist origin spesifik (bukan `*` bersama `allow_credentials=True`), dan enkripsi kolom sensitif di DB.
5. **Denial of Service (`STR-D1`):**
   - *Frontend:* `AbortController` timeout 15 detik di `client.ts`, debounce pencarian 300 ms, dan pembatasan `limit <= 100`.
   - *Backend Python:* Pembatasan query Pydantic (`limit <= 100`, `search <= 150`), timeout DB query, dan rate-limiting per IP (`slowapi`).
6. **Elevation of Privilege (`STR-E1`):**
   - *Frontend:* Evaluasi `can(action, resource)` pada seluruh tombol sensitif (`MonitorDashboard`, `BatchesView`, `IngredientsView`, `IngredientDetailView`, `SettingsView`, `AuditLogsView`).
   - *Backend Python:* Dependency `require_owner` membaca `current_user.role` langsung dari token terverifikasi di server (tidak pernah mempercayai header/body peran dari klien).

---

### Pilar 2: RBAC dan ABAC

#### Di Frontend (Sudah Aktif)
File: `src/lib/security/access-control.ts` dan `src/components/providers/AuthProvider.tsx`.
- **RBAC:** Memetakan peran (`pemilik`, `karyawan`, `tamu`) ke 13 izin aksi (`monitoring:read`, `ingredient:*`, `batch:*`, `reminder:*`, `audit:read`, `security:read`).
- **ABAC:** Mengevaluasi 4 atribut tambahan setelah RBAC lolos:
  - `ABAC-01`: `subject.is_active === true` wajib untuk semua operasi mutasi.
  - `ABAC-02`: `resource.batchStatus === 'KEDALUWARSA'` memblokir `batch:update` bagi `karyawan` (mencegah pemalsuan tanggal kedaluwarsa tanpa otorisasi pemilik).
  - `ABAC-03`: `resource.reminderDays` wajib bilangan bulat `0..365`.
  - `ABAC-04`: `environment.transportSecure === true` wajib untuk mutasi.

#### Step-by-Step Implementasi di Backend Python (FastAPI)
Tambahkan modul `app/core/access_control.py`:

```python
from fastapi import Depends, HTTPException, status

RBAC_MATRIX = {
    "karyawan": {
        "monitoring:read",
        "ingredient:read", "ingredient:create", "ingredient:update",
        "batch:read", "batch:create", "batch:update",
        "reminder:read",
    },
    "pemilik": {
        "monitoring:read",
        "ingredient:read", "ingredient:create", "ingredient:update", "ingredient:delete",
        "batch:read", "batch:create", "batch:update", "batch:delete",
        "reminder:read", "reminder:update",
        "audit:read",
    },
}

def require_policy(action: str):
    def _checker(current_user=Depends(get_current_user)):
        # ABAC-01: Cek status aktif user di database
        if not current_user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akun nonaktif (ABAC-01)")
        # RBAC: Cek peran terhadap matriks aksi
        allowed_actions = RBAC_MATRIX.get(current_user.role, set())
        if action not in allowed_actions:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Akses ditolak untuk peran {current_user.role} (RBAC-01)")
        return current_user
    return _checker

def enforce_batch_abac(current_user, batch):
    # ABAC-02: Karyawan dilarang memodifikasi batch yang sudah kedaluwarsa
    if current_user.role == "karyawan" and batch.status == "KEDALUWARSA":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Batch kedaluwarsa hanya dapat ditinjau oleh pemilik (ABAC-02)."
        )
```

---

### Pilar 3: OAuth 2.0 dan OpenID Connect (OIDC)

#### Di Frontend (Sudah Aktif)
File: `src/lib/security/oidc.ts` dan `src/lib/api/endpoints.ts`.
- Terhubung ke alur **OAuth 2.0 Password Bearer** (`POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`) dengan validasi klaim `exp` sebelum request.
- Menyediakan adapter **OIDC Authorization Code Flow + PKCE (`S256`)** lengkap dengan pembuatan `code_challenge`, `state`, dan `nonce` via Web Crypto (`createOidcPkceAuthorizeRequest` & `verifyOidcCallbackState`), dapat diuji langsung di `/security`.

#### Step-by-Step Menambahkan OIDC Discovery & ID Token di Backend Python (FastAPI)
Jika ingin melengkapi `POST /api/v1/auth/login` dengan endpoint standar OIDC (`/.well-known/openid-configuration`, `id_token`, dan `/userinfo`):
1. Instal library JOSE: `pip install python-jose[cryptography]` atau `authlib`.
2. Sertakan klaim standar OIDC pada token (`iss`, `sub`, `aud`, `exp`, `iat`, `nonce`) dan kembalikan `id_token` di `LoginResponse` bersama `access_token`.
3. Ekspos endpoint `GET /.well-known/openid-configuration` dan `GET /api/v1/auth/jwks.json` (bila memakai RS256 asymmetric keys) serta `GET /api/v1/auth/userinfo` yang memetakan profil pengguna (`sub`, `preferred_username`, `name`, `role`).

---

### Pilar 4: Encryption dan Audit Trail

#### Di Frontend (Sudah Aktif)
File: `src/lib/security/crypto.ts` & `src/components/views/AuditLogsView.tsx`.
- **In-Transit:** Wajib `HTTPS` (`isSecureTransportUrl`).
- **Browser Crypto:** Enkripsi **AES-256-GCM** (`encryptAesGcm` / `decryptAesGcm`) dengan IV acak 96-bit dan hashing integritas **SHA-256** (`sha256Hex`).
- **Audit UI:** Halaman `/audit-logs` terhubung penuh ke `GET /api/v1/audit-logs` (filter `entity_type`, `action`, `user_id`, dan inspektor JSON detail).

#### Step-by-Step di Backend Python (FastAPI)
1. **Password & Kolom Sensitif:**
   - Gunakan `argon2` / `bcrypt` untuk password.
   - Gunakan `cryptography.fernet.Fernet` (AES-128-CBC + HMAC-SHA256) atau `AESGCM` untuk mengenkripsi catatan sensitif/token rahasia yang disimpan di DB dengan secret key dari environment variable (`ENCRYPTION_KEY`, jangan hardcode di repo!).
2. **Immutable Audit Trail + Hash Chaining:**
   ```python
   import hashlib, json

   def write_audit_log(db, user, action: str, entity_type: str, entity_id: int | None, details: dict):
       last = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
       prev_hash = last.entry_hash if last else "GENESIS"
       payload_str = json.dumps({"prev": prev_hash, "user": user.username, "action": action, "entity": entity_type, "id": entity_id, "details": details}, sort_keys=True)
       entry_hash = hashlib.sha256(payload_str.encode()).hexdigest()
       log = AuditLog(user_id=user.id, username_snapshot=user.username, action=action, entity_type=entity_type, entity_id=entity_id, details=details, entry_hash=entry_hash)
       db.add(log)
   ```

---

## 3. Pipeline DevSecOps (SubCPMK-4 & SubCPMK-5)

Jalankan perintah berikut sebelum/saat evaluasi:
- **Frontend (repo `web`):**
  - Unit & Type Check: `npx tsc --noEmit`
  - Code Review / SAST ESLint: `npm run lint`
  - SCA (Dependensi): `npm audit`
- **Backend (repo Python):**
  - Unit Test: `pytest -v --cov=app`
  - SAST: `bandit -r app/` dan `semgrep --config auto app/`
  - SCA: `pip-audit`
  - Secret Scanning: `gitleaks detect --source .`
- **DAST Terkontrol (Target Staging/Lokal dengan izin):**
  - Jalankan OWASP ZAP Baseline Scan atau `nuclei` hanya ke lingkungan uji yang disepakati kedua tim.

### Template Risk Register (SubCPMK-5)
| ID Risiko | Temuan (SAST/SCA/DAST/Pentest) | Dampak | Kemungkinan | Pemilik | Tindak Lanjut | Status |
|---|---|---|---|---|---|---|
| `RSK-01` | Akses endpoint `DELETE` atau `/audit-logs` oleh role `karyawan` | Tinggi | Sedang | Blue Team | Penegakan `require_policy` di backend + guard RBAC di UI | Mitigasi Aktif |
| `RSK-02` | Manipulasi `expiry_date` pada batch `KEDALUWARSA` | Tinggi | Sedang | Blue Team | Aturan `ABAC-02` + pencatatan diff lama/baru di `audit_logs` | Mitigasi Aktif |
| `RSK-03` | Token JWT dicuri melalui XSS atau tetap dipakai setelah kedaluwarsa | Kritis | Rendah | Blue Team | Cek `exp` di `client.ts`, sanitasi output React, CSP ketat | Mitigasi Aktif |

---

## 4. Skenario Kolaborasi Vulnerability & Penetration Testing (Video Bersama 1 Tim Partner)

Buat **1 video utuh** berdurasi ~10–15 menit bersama 1 Tim Partner (misal **Tim A = Tim Anda**, **Tim B = Tim Partner**), dibagi menjadi **2 Babak Bergantian**:

### Babak 1 (Menit 00:00 – 07:30): Tim Anda = BLUE TEAM | Tim Partner = RED TEAM
1. **Perkenalan & Rules of Engagement (00:00 – 01:00):** Sebutkan scope pengujian terkontrol (URL aplikasi frontend + staging/backend uji, akun uji `pemilik` & `karyawan`).
2. **Blue Team Briefing (01:00 – 02:30):**
   - Buka halaman `/security` untuk menunjukkan 4 pilar: Matriks STRIDE, Simulator RBAC+ABAC, Inspector OAuth2/PKCE, dan Enkripsi AES-256-GCM.
   - Tunjukkan hasil SAST/SCA (`npm run lint`, `npm audit`, `bandit`).
3. **Red Team Live Attack terhadap Sistem Anda (02:30 – 05:30):**
   - *Uji 1 (Broken Access Control / Privilege Escalation):* Tim Partner login sebagai `karyawan`, lalu mencoba menembak `GET /api/v1/audit-logs`, `PUT /api/v1/reminder-settings`, dan `DELETE /api/v1/batches/{id}` via `curl`/Burp/Postman.
   - *Uji 2 (ABAC Bypass Attempt):* Tim Partner mencoba mengubah batch berstatus `KEDALUWARSA` sebagai `karyawan`.
   - *Uji 3 (JWT Tampering & Invalid Input):* Tim Partner memodifikasi payload `role` pada JWT atau mengirim input invalid (`reminder_days_threshold: 999`, `quantity: -5`).
   - *Uji 4 (XSS / Injection pada catatan batch & pencarian):* Mengirim `<script>alert(1)</script>` di field `notes` atau `search`.
4. **Blue Team Detection & Remediation (05:30 – 07:30):**
   - Login sebagai `pemilik`, buka `/audit-logs` dan tunjukkan bahwa seluruh percobaan mutasi atau aksi tercatat dengan `username_snapshot` & `details`.
   - Tunjukkan respons error `401`/`403`/`422` yang aman (tidak membocorkan stack trace) serta Risk Register pembaruan temuan.

### Babak 2 (Menit 07:30 – 14:30): TUKAR PERAN — Tim Anda = RED TEAM | Tim Partner = BLUE TEAM
1. **Reconnaissance & Scanning Terkontrol (07:30 – 09:30):**
   - Tim Anda melakukan pemetaan endpoint aplikasi Tim Partner (cek `openapi.json`/`swagger`, header keamanan HTTP, CORS, dan SAST/DAST ringan).
2. **Eksploitasi Terkontrol (09:30 – 12:30):**
   - Uji **Auth Bypass / JWT Tampering**, **IDOR** (akses data ID milik user/tenant lain), **RBAC/ABAC Bypass**, **422/500 Error Information Disclosure**, dan **Stored/Reflected XSS**.
3. **Pelaporan Temuan & Diskusi Perbaikan Bersama Blue Team Partner (12:30 – 14:30):**
   - Serahkan ringkasan temuan berdasarkan skala keparahan (STRIDE + CVSS sederhana) dan verifikasi patch/mitigasi dari Tim Partner, lalu tutup video.
