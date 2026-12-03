# SECURITY_IMPLEMENTATION.md: Panduan Kode 4 Pilar Keamanan

Dokumen ini melengkapi [SECURITY_BLUEPRINT.md](SECURITY_BLUEPRINT.md) dengan cuplikan kode dan penjelasan tiap komponen untuk keempat pilar keamanan. Workspace ini hanya menyimpan kode frontend Next.js di bawah direktori `src/`, sehingga seluruh cuplikan Backend Python FastAPI di bawah berfungsi sebagai kode referensi untuk repositori backend.

## 1. Peta Aktor yang Terlibat

Lima aktor berikut memetakan hak akses di seluruh endpoint dan antarmuka, sesuai definisi pada `src/lib/security/stride.ts` (baris 29-62) dan [SECURITY_BLUEPRINT.md](SECURITY_BLUEPRINT.md):

| ID | Aktor | Peran dan Konteks | Hak Akses Utama |
|---|---|---|---|
| ACT-01 | Pemilik UMKM (`pemilik`) | Pemilik usaha atau manajer gudang | CRUD seluruh bahan dan batch, hapus permanen, ubah ambang pengingat (`PUT /api/v1/reminder-settings`), baca `GET /api/v1/audit-logs`, buka `/security`. |
| ACT-02 | Karyawan Dapur atau Gudang (`karyawan`) | Staf operasional harian | Baca monitoring dan daftar batch FEFO, tambah dan ubah bahan serta batch non-kedaluwarsa, baca `GET /api/v1/reminder-settings`. Tidak boleh menghapus data atau membaca log audit. |
| ACT-03 | Pengguna Anonim atau Tamu (`tamu`) | Pengunjung sebelum login | Hanya boleh mengakses `GET /api/v1/health` dan data simulasi lokal di frontend. |
| ACT-04 | Penyerang atau Red Team | Tim penguji penetrasi eksternal | Menguji celah Spoofing, IDOR, Broken Access Control, XSS, Brute-Force, dan Tampering. |
| ACT-05 | Blue Team atau Maintainer | Tim pengembang bertahan | Menjalankan SAST, SCA, DAST terkontrol, memantau log audit, menambal celah, dan memperbarui Risk Register. |

## 2. Pilar 1: Threat Modeling (STRIDE)

Registri aktor dan enam ancaman STRIDE dideklarasikan di `src/lib/security/stride.ts` (baris 64-149) serta ditampilkan secara interaktif pada halaman `/security` lewat `src/components/views/SecurityCenterView.tsx` (baris 49-71 dan 167-247).

```ts
// src/lib/security/stride.ts (baris 64-78)
export const STRIDE_THREATS: StrideThreatEntry[] = [
  {
    id: 'STR-S1',
    category: 'Spoofing',
    actor: 'Penyerang Eksternal / Red Team',
    asset: 'OAuth2 Bearer JWT & Identitas Sesi',
    scenario:
      'Penyerang mencoba memalsukan token JWT, memakai ulang token kedaluwarsa, atau melakukan brute-force pada form /api/v1/auth/login.',
    severity: 'KRITIS',
    mitigationFrontend:
      'Cek klaim exp JWT sebelum request, hapus sesi otomatis pada HTTP 401 (onUnauthorized), dukungan PKCE state/nonce untuk OIDC.',
    mitigationBackend:
      'Verifikasi signature HS256/RS256 JWT + exp di dependency auth, hashing sandi bcrypt/Argon2, rate-limit login.',
    status: 'Diterapkan',
  },
  // Diikuti entri STR-T1, STR-R1, STR-I1, STR-D1, dan STR-E1
];
```

Penjelasan registri STRIDE:
- `THREAT_ACTORS` mencatat tingkat kepercayaan dan daftar aset yang dijangkau oleh masing-masing aktor.
- `STRIDE_THREATS` menyimpan ID ancaman, kategori STRIDE, aktor, aset, skenario serangan, keparahan, serta status kontrol frontend dan backend agar antarmuka dapat memfilternya per kategori.

### 2.1 Spoofing (`STR-S1`)

#### Implementasi Frontend

Pengecekan token kadaluwarsa sebelum request dan pembersihan sesi pada HTTP 401 berjalan di `src/lib/api/client.ts` (baris 120-135 dan 201-207) serta `src/components/providers/AuthProvider.tsx` (baris 110-121). Parameter PKCE dan verifikasi state berada di `src/lib/security/oidc.ts` (baris 32-48 dan 69-108).

```ts
// src/lib/security/oidc.ts (baris 43-48)
export function isJwtExpired(token: string | null | undefined, skewSeconds = 15): boolean {
  const claims = decodeJwtClaims(token);
  if (!claims || typeof claims.exp !== 'number') return false;
  const nowSec = Math.floor(Date.now() / 1000);
  return claims.exp <= nowSec + skewSeconds;
}
```

```ts
// src/lib/api/client.ts (baris 120-135 & 201-207)
  if (auth) {
    const token = getAccessToken();
    if (token) {
      if (isJwtExpired(token)) {
        clearAuthSession();
        const expiredErr = new ApiError({
          message: 'Token akses JWT telah kedaluwarsa. Silakan masuk kembali.',
          status: 401,
          code: 'UNAUTHORIZED',
        });
        notifyUnauthorized(expiredErr);
        throw expiredErr;
      }
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
// ...
    if (!response.ok) {
      const apiErr = parseHttpError(response.status, parsed);
      if (response.status === 401 && auth) {
        notifyUnauthorized(apiErr);
      }
      throw apiErr;
    }
```

Penjelasan kode frontend:
- `isJwtExpired` membaca klaim `exp` dari payload JWT dan memberi toleransi 15 detik sebelum waktu kedaluwarsa agar token yang nyaris habis tidak dikirim keluar browser.
- `rawRequest` menghapus token dan profil dari penyimpanan lokal jika `isJwtExpired` mengembalikan `true`, memanggil `notifyUnauthorized` agar `AuthProvider` mereset state React, lalu melempar `ApiError` status 401.
- Apabila server mengembalikan HTTP 401 karena tanda tangan palsu atau token dicabut, `rawRequest` memicu `onUnauthorized` untuk mengeluarkan pengguna otomatis.

#### Referensi Backend Python (FastAPI)

```python
from datetime import datetime, timedelta, timezone
import os
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from slowapi import Limiter
from slowapi.util import get_remote_address

SECRET_KEY = os.environ["JWT_SECRET_KEY"]
ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["argon2", "bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")
limiter = Limiter(key_func=get_remote_address)
router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

def get_current_user(token: str = Depends(oauth2_scheme), db=Depends(get_db)):
    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token tidak valid atau kedaluwarsa",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise credentials_exc
    except JWTError:
        raise credentials_exc

    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user or not user.is_active:
        raise credentials_exc
    return user

@router.post("/login")
@limiter.limit("5/minute")
def login(request: Request, form: OAuth2PasswordRequestForm = Depends(), db=Depends(get_db)):
    user = db.query(User).filter(User.username == form.username).first()
    if not user or not pwd_context.verify(form.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Kredensial salah")
    expire = datetime.now(timezone.utc) + timedelta(minutes=60)
    token = jwt.encode({"sub": str(user.id), "role": user.role, "exp": expire}, SECRET_KEY, algorithm=ALGORITHM)
    return {"access_token": token, "token_type": "bearer", "user": user}
```

Penjelasan kode backend:
- `jwt.decode` memverifikasi signature token dan masa berlaku `exp` memakai kunci rahasia server, bukan sekadar membaca payload.
- `pwd_context.verify` memeriksa password terhadap hash Argon2 atau bcrypt yang tersimpan di basis data.
- `@limiter.limit("5/minute")` membatasi percobaan login per IP untuk meredam serangan brute-force.

### 2.2 Tampering (`STR-T1`)

#### Implementasi Frontend

Aturan penguncian batch kedaluwarsa diterapkan di `src/lib/security/access-control.ts` (baris 125-152) dan dipakai pada tabel di `src/components/views/BatchesView.tsx` (baris 310-348).

```ts
// src/lib/security/access-control.ts (baris 125-138)
  // 3. ABAC-02: Karyawan tidak dapat mengubah batch yang sudah KEDALUWARSA (anti-tampering masa simpan)
  if (
    action === 'batch:update' &&
    role === 'karyawan' &&
    resource.batchStatus === 'KEDALUWARSA'
  ) {
    return {
      allowed: false,
      layer: 'ABAC',
      ruleId: 'ABAC-02',
      reason:
        'Atribut sumber daya status=KEDALUWARSA: hanya Pemilik yang dapat meninjau atau mengubah batch kedaluwarsa.',
    };
  }
```

```tsx
// src/components/views/BatchesView.tsx (baris 310-348)
const editDecision = can('batch:update', { batchStatus: b.status });
// ...
<button
  type="button"
  className="btn-outline btn-outline--sm"
  disabled={!editDecision.allowed}
  title={editDecision.reason}
  onClick={() => {
    setEditingBatch(b);
    setModalOpen(true);
  }}
>
  {editDecision.allowed ? 'Ubah' : 'Kunci ABAC'}
</button>
```

Penjelasan kode frontend:
- `evaluateAccess` mengevaluasi atribut sumber daya `batchStatus`. Apabila pengguna berperan `karyawan` dan status batch bernilai `KEDALUWARSA`, aksi ubah ditolak oleh aturan `ABAC-02`. Deskripsi pada baris 88 `src/lib/security/stride.ts` masih menyebut `ABAC-01`, sedangkan kode evaluator di baris 134 `src/lib/security/access-control.ts` menetapkan `ABAC-02` karena `ABAC-01` dipakai untuk mengecek `is_active`.
- `BatchesView` menonaktifkan tombol ubah dan mengganti labelnya menjadi `Kunci ABAC` beserta tooltip alasan penolakan.

#### Referensi Backend Python (FastAPI)

```python
from datetime import date
from decimal import Decimal
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, status

class BatchUpdate(BaseModel):
    batch_code: str | None = Field(default=None, max_length=64)
    quantity: Decimal | None = Field(default=None, gt=0)
    expiry_date: date | None = None
    notes: str | None = Field(default=None, max_length=500)

@router.put("/api/v1/batches/{batch_id}")
def update_batch(
    batch_id: int,
    payload: BatchUpdate,
    current_user=Depends(get_current_user),
    db=Depends(get_db),
):
    batch = db.query(Batch).filter(Batch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch tidak ditemukan")

    if current_user.role == "karyawan" and batch.status == "KEDALUWARSA":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Batch kedaluwarsa tidak boleh diubah oleh karyawan (ABAC-02)",
        )
    # Lanjutkan pembaruan data dan catat ke audit_logs
```

Penjelasan kode backend:
- `BatchUpdate` memvalidasi kuantitas harus positif (`gt=0`), panjang teks terbatas, dan format tanggal valid dengan HTTP 422 bila dilanggar.
- Pengecekan peran dan status di handler endpoint mencegah bypass apabila klien mengirim `PUT /api/v1/batches/{id}` langsung lewat curl atau Burp Suite.

### 2.3 Repudiation (`STR-R1`)

#### Implementasi Frontend

Halaman `src/components/views/AuditLogsView.tsx` (baris 252-290) menampilkan jejak aktivitas dari server, sedangkan fungsi `sha256Hex` di `src/lib/security/crypto.ts` (baris 14-20) dijalankan pada sandbox `/security` di `src/components/views/SecurityCenterView.tsx` (baris 105-114).

```tsx
// src/components/views/AuditLogsView.tsx (baris 252-290)
<tr>
  <td className="mono" data-label="Waktu">
    {formatDateTimeId(log.created_at)}
  </td>
  <td data-label="Pengguna">
    <span className="mono">{log.username_snapshot}</span>
    {log.user_id !== null && (
      <span className="table-note mono">UID #{log.user_id}</span>
    )}
  </td>
  <td className="mono" data-label="Aksi">
    <span className="audit-action-tag">{log.action}</span>
  </td>
  <td className="mono" data-label="Entitas">
    {log.entity_type}
  </td>
  <td className="mono" data-label="ID Entitas">
    {log.entity_id !== null ? `#${log.entity_id}` : '-'}
  </td>
  <td className="text-right" data-label="Detail">
    {log.details ? (
      <button
        type="button"
        className="btn-outline btn-outline--sm"
        aria-expanded={isExpanded}
        onClick={() => setExpandedId(isExpanded ? null : log.id)}
      >
        {isExpanded ? `Tutup #${log.id}` : `Detail #${log.id}`}
      </button>
    ) : (
      <span className="mono">-</span>
    )}
  </td>
</tr>
{isExpanded && log.details && (
  <tr className="audit-detail-row">
    <td colSpan={6}>
      <pre className="audit-json mono">
        {JSON.stringify(log.details, null, 2)}
```

Penjelasan kode frontend:
- `AuditLogsView` hanya memuat `GET /api/v1/audit-logs` saat `isAuthenticated` dan `isOwner` bernilai benar, lalu merender `created_at`, `username_snapshot`, `user_id`, `action`, `entity_type`, `entity_id`, serta payload JSON `details`.

#### Referensi Backend Python (FastAPI)

Lihat implementasi fungsi `write_audit_log` pada bagian Pilar 4 di bawah. Server wajib menyimpan log ke tabel `audit_logs` tanpa menyediakan endpoint `PUT`, `PATCH`, atau `DELETE` agar riwayat tidak dapat disunting atau dihapus.

### 2.4 Information Disclosure (`STR-I1`)

#### Implementasi Frontend

Kebijakan transport aman berada di `src/lib/security/crypto.ts` (baris 3-12) dan ditegakkan sebelum pengiriman request di `src/lib/api/client.ts` (baris 109-115). Kontrak tipe pengguna pada `src/lib/api/types.ts` (baris 23-36) tidak mencantumkan kolom sandi.

```ts
// src/lib/api/client.ts (baris 109-115)
  if (!isSecureTransportUrl(API_BASE_URL)) {
    throw new ApiError({
      message: 'Koneksi API ditolak oleh kebijakan transport: wajib menggunakan HTTPS.',
      status: 0,
      code: 'API_FAILURE',
    });
  }
```

```ts
// src/lib/api/types.ts (baris 23-36)
export interface AuthUserSummary {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
}

export interface UserProfileResponse {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
}
```

Penjelasan kode frontend:
- `isSecureTransportUrl` menerima URL dengan protokol `https:` dan hanya memberi pengecualian `localhost` atau `127.0.0.1` saat pengembangan lokal.
- `rawRequest` langsung menghentikan request bila URL server remote memakai HTTP polos agar kredensial dan bearer token terlindungi TLS.
- `AuthUserSummary` dan `UserProfileResponse` mengecualikan field sensitif seperti `hashed_password`. Untuk enkripsi `encryptAesGcm`, detail implementasi dan status pemakaiannya dijelaskan pada Pilar 4.

#### Referensi Backend Python (FastAPI)

```python
import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict

app = FastAPI(docs_url=None if os.getenv("ENV") == "prod" else "/docs")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://kadaluwarsa-web.vercel.app", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

class AuthUserSummarySchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    full_name: str
    role: str

@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"success": False, "message": "Internal server error", "data": None},
    )
```

Penjelasan kode backend:
- `CORSMiddleware` membatasi origin pada daftar spesifik, bukan wildcard `*`, saat `allow_credentials=True` aktif.
- `AuthUserSummarySchema` memastikan serializer Pydantic hanya mengeluarkan field profil yang aman.
- `safe_exception_handler` mencegah stack trace Python atau pesan kesalahan SQL mentah terbaca oleh klien produksi.

### 2.5 Denial of Service (`STR-D1`)

#### Implementasi Frontend

Batas waktu request memakai `AbortController` di `src/lib/api/client.ts` (baris 12 dan 150-178), debounce input pencarian berada di `src/components/views/IngredientsView.tsx` (baris 35-41), dan paginasi dibatasi di `src/components/views/BatchesView.tsx` (baris 36 dan 51).

```ts
// src/lib/api/client.ts (baris 12 & 150-178)
const DEFAULT_TIMEOUT_MS = 15000;
// ...
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new ApiError({
        message: 'Permintaan dibatalkan.',
        status: 0,
        code: 'CANCELLED',
      });
    }
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: requestBody,
      signal: controller.signal,
      cache: 'no-store',
    });
```

```tsx
// src/components/views/IngredientsView.tsx (baris 35-41)
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);
```

Penjelasan kode frontend:
- `rawRequest` memutus fetch yang menggantung lebih dari 15 detik (`DEFAULT_TIMEOUT_MS`) dan meneruskan pembatalan saat komponen halaman ditutup.
- `IngredientsView` menunda query pencarian selama 300 ms setelah pengetikan berhenti agar setiap karakter tidak langsung memicu request API.
- `BatchesView` membatasi jumlah baris per halaman (`limit = 15`) dan membatasi dropdown bahan baku pada `limit: 100`.

#### Referensi Backend Python (FastAPI)

```python
from fastapi import APIRouter, Depends, Query, Request
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
router = APIRouter(prefix="/api/v1/ingredients", tags=["ingredients"])

@router.get("")
@limiter.limit("60/minute")
def list_ingredients(
    request: Request,
    search: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1, le=10000),
    limit: int = Query(default=15, ge=1, le=100),
    db=Depends(get_db),
):
    query = db.query(Ingredient)
    if search:
        query = query.filter(Ingredient.name.ilike(f"%{search}%"))
    items = query.offset((page - 1) * limit).limit(limit).all()
    return {"success": True, "message": "OK", "data": {"items": items, "page": page, "limit": limit}}
```

Penjelasan kode backend:
- Parameter `Query` menolak nilai `limit > 100` atau `search > 150` karakter sebelum query basis data dieksekusi.
- `slowapi` membatasi frekuensi panggilan per IP agar satu klien tidak dapat membanjiri worker backend.

### 2.6 Elevation of Privilege (`STR-E1`)

#### Implementasi Frontend

Evaluasi RBAC dan ABAC terpusat dijalankan melalui fungsi `can` di `src/components/providers/AuthProvider.tsx` (baris 172-185) yang memanggil `evaluateAccess` di `src/lib/security/access-control.ts` (baris 92-123).

#### Referensi Backend Python (FastAPI)

```python
from fastapi import APIRouter, Depends, HTTPException, status

def require_owner(current_user=Depends(get_current_user)):
    if current_user.role != "pemilik":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak: hanya pemilik yang berwenang",
        )
    return current_user

@router.delete("/api/v1/batches/{batch_id}")
def delete_batch(batch_id: int, owner=Depends(require_owner), db=Depends(get_db)):
    batch = db.query(Batch).filter(Batch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch tidak ditemukan")
    db.delete(batch)
    write_audit_log(db, owner, "DELETE", "batch", batch_id, {"batch_code": batch.batch_code})
    db.commit()
    return {"success": True, "message": "Batch dihapus", "data": None}
```

Penjelasan kode backend:
- `require_owner` membaca `current_user.role` dari hasil query pengguna yang sudah terverifikasi oleh `get_current_user`, sehingga manipulasi header atau state frontend ke `pemilik` tidak berpengaruh.

## 3. Pilar 2: RBAC dan ABAC

### Implementasi Frontend

Matriks izin peran (`RBAC_MATRIX`) dan Policy Decision Point (`evaluateAccess`) didefinisikan lengkap di `src/lib/security/access-control.ts` (baris 43-170), dihubungkan ke konteks autentikasi di `src/components/providers/AuthProvider.tsx` (baris 172-185), dan diuji melalui simulator interaktif di `src/components/views/SecurityCenterView.tsx` (baris 51-71 dan 249-361).

```ts
// src/lib/security/access-control.ts (baris 43-170)
const RBAC_MATRIX: Record<SecurityRole, readonly SecurityAction[]> = {
  tamu: ['security:read'],
  karyawan: [
    'monitoring:read',
    'ingredient:read',
    'ingredient:create',
    'ingredient:update',
    'batch:read',
    'batch:create',
    'batch:update',
    'reminder:read',
    'security:read',
  ],
  pemilik: [
    'monitoring:read',
    'ingredient:read',
    'ingredient:create',
    'ingredient:update',
    'ingredient:delete',
    'batch:read',
    'batch:create',
    'batch:update',
    'batch:delete',
    'reminder:read',
    'reminder:update',
    'audit:read',
    'security:read',
  ],
};

export function normalizeSecurityRole(
  role: string | null | undefined,
  isAuthenticated: boolean
): SecurityRole {
  if (!isAuthenticated || !role) return 'tamu';
  if (isOwnerRole(role)) return 'pemilik';
  const normalized = role.trim().toLowerCase();
  if (normalized === 'karyawan' || normalized === 'staff') return 'karyawan';
  return 'karyawan';
}

export function evaluateAccess(
  subject: AccessSubject,
  action: SecurityAction,
  resource: AccessResource = {},
  environment: AccessEnvironment = {}
): AccessDecision {
  const role = normalizeSecurityRole(subject.role, subject.isAuthenticated);

  // 1. RBAC Evaluation
  if (!RBAC_MATRIX[role].includes(action)) {
    return {
      allowed: false,
      layer: 'RBAC',
      ruleId: 'RBAC-01',
      reason:
        role === 'tamu'
          ? 'Autentikasi OAuth2 diperlukan untuk melakukan aksi ini.'
          : `Peran "${role}" tidak memiliki izin RBAC untuk aksi "${action}". Khusus Pemilik.`,
    };
  }

  // 2. ABAC-01: Subjek harus memiliki status akun aktif (is_active !== false) untuk mutasi
  const isMutation =
    action.endsWith(':create') || action.endsWith(':update') || action.endsWith(':delete');
  if (isMutation && subject.isActive === false) {
    return {
      allowed: false,
      layer: 'ABAC',
      ruleId: 'ABAC-01',
      reason: 'Atribut subjek is_active=false: akun nonaktif tidak diizinkan mengubah data.',
    };
  }

  // 3. ABAC-02: Karyawan tidak dapat mengubah batch yang sudah KEDALUWARSA
  if (
    action === 'batch:update' &&
    role === 'karyawan' &&
    resource.batchStatus === 'KEDALUWARSA'
  ) {
    return {
      allowed: false,
      layer: 'ABAC',
      ruleId: 'ABAC-02',
      reason:
        'Atribut sumber daya status=KEDALUWARSA: hanya Pemilik yang dapat meninjau atau mengubah batch kedaluwarsa.',
    };
  }

  // 4. ABAC-03: Rentang aman konfigurasi ambang pengingat (0..365 hari)
  if (
    action === 'reminder:update' &&
    resource.reminderDays !== undefined &&
    (resource.reminderDays < 0 || resource.reminderDays > 365 || !Number.isInteger(resource.reminderDays))
  ) {
    return {
      allowed: false,
      layer: 'ABAC',
      ruleId: 'ABAC-03',
      reason: 'Atribut sumber daya reminder_days_threshold harus bilangan bulat antara 0 dan 365.',
    };
  }

  // 5. ABAC-04: Lingkungan transport aman wajib untuk operasi sensitif
  if (isMutation && environment.transportSecure === false) {
    return {
      allowed: false,
      layer: 'ABAC',
      ruleId: 'ABAC-04',
      reason: 'Atribut lingkungan transportSecure=false: mutasi data ditolak pada kanal non-HTTPS.',
    };
  }

  return {
    allowed: true,
    layer: 'ALLOW',
    ruleId: 'POLICY-OK',
    reason: `Diizinkan oleh RBAC (${role}) dan lolos seluruh aturan ABAC.`,
  };
}
```

```ts
// src/components/views/SettingsView.tsx (baris 22-24)
  const reminderWriteDecision = can('reminder:update', {
    reminderDays: Number(thresholdInput),
  });
```

Penjelasan kode frontend:
- `normalizeSecurityRole` memaksa peran default menjadi `tamu` apabila sesi belum terautentikasi, dan memetakan peran yang dikenal ke `pemilik` atau `karyawan`.
- `evaluateAccess` menerapkan evaluasi dua lapis berurutan. Lapis pertama (`RBAC-01`) memverifikasi izin aksi berdasarkan `RBAC_MATRIX`. Lapis kedua (`ABAC-01` sampai `ABAC-04`) memeriksa empat atribut konteks: status akun aktif (`isActive`) untuk seluruh mutasi, status kedaluwarsa batch (`batchStatus`) bagi karyawan, rentang nilai integer `0..365` pada `reminderDays`, serta keamanan kanal `transportSecure`.
- `SettingsView` mengevaluasi `can('reminder:update', { reminderDays })` secara langsung setiap nilai input berubah agar kombinasi RBAC dan ABAC-03 langsung terlihat di UI.

### Referensi Backend Python (FastAPI)

```python
# app/core/access_control.py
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
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Akun nonaktif (ABAC-01)",
            )
        # RBAC: Cek peran terhadap matriks aksi
        allowed_actions = RBAC_MATRIX.get(current_user.role, set())
        if action not in allowed_actions:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Akses ditolak untuk peran {current_user.role} (RBAC-01)",
            )
        return current_user
    return _checker

def enforce_batch_abac(current_user, batch):
    # ABAC-02: Karyawan dilarang memodifikasi batch yang sudah kedaluwarsa
    if current_user.role == "karyawan" and batch.status == "KEDALUWARSA":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Batch kedaluwarsa hanya dapat ditinjau oleh pemilik (ABAC-02).",
        )
```

Penjelasan kode backend:
- `require_policy(action)` menghasilkan dependency FastAPI yang dapat dipasang pada setiap route. Fungsi ini menolak akun nonaktif (`ABAC-01`) maupun peran tanpa izin (`RBAC-01`) dengan HTTP 403.
- `enforce_batch_abac` dijalankan setelah objek `batch` dimuat dari basis data untuk memastikan kondisi atribut `status == "KEDALUWARSA"` ikut diverifikasi di sisi server.

## 4. Pilar 3: OAuth 2.0 dan OpenID Connect (OIDC)

### Implementasi Frontend

Integrasi OAuth 2.0 Password Bearer ke server produksi berada di `src/lib/api/endpoints.ts` (baris 31-56), `src/components/providers/AuthProvider.tsx` (baris 123-165), dan `src/components/views/LoginView.tsx` (baris 24-62). Utilitas OIDC Authorization Code Flow + PKCE dan inspeksi klaim JWT berada di `src/lib/security/oidc.ts` (baris 14-108) serta dapat diuji di `src/components/views/SecurityCenterView.tsx` (baris 84-95 dan 363-406).

```ts
// src/lib/api/endpoints.ts (baris 31-56)
export const authApi = {
  /** POST /api/v1/auth/login (OAuth2 password form) */
  login: (payload: LoginPayload, signal?: AbortSignal) =>
    rawRequest<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      auth: false,
      form: {
        username: payload.username,
        password: payload.password,
        grant_type: payload.grant_type ?? 'password',
        scope: payload.scope ?? '',
        client_id: payload.client_id ?? undefined,
        client_secret: payload.client_secret ?? undefined,
      },
      signal,
    }),

  /** GET /api/v1/auth/me */
  me: (signal?: AbortSignal) =>
    requestStandard<UserProfileResponse>('/api/v1/auth/me', { signal }),

  /** POST /api/v1/auth/logout */
  logout: (signal?: AbortSignal) =>
    requestStandard<null>('/api/v1/auth/logout', { method: 'POST', signal }),
};
```

```ts
// src/lib/security/oidc.ts (baris 18-108)
function decodeBase64Url(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
  if (typeof window === 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf8');
  }
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function decodeJwtClaims(token: string | null | undefined): DecodedJwtClaims | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(decodeBase64Url(parts[1])) as DecodedJwtClaims;
  } catch {
    return null;
  }
}

export function getJwtRemainingSeconds(token: string | null | undefined): number | null {
  const claims = decodeJwtClaims(token);
  if (!claims || typeof claims.exp !== 'number') return null;
  return Math.max(0, claims.exp - Math.floor(Date.now() / 1000));
}

function randomUrlSafeString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let str = '';
  bytes.forEach((b) => {
    str += String.fromCharCode(b);
  });
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createOidcPkceAuthorizeRequest(options: {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  scope?: string;
}): Promise<{ url: string; state: string; nonce: string; codeChallenge: string }> {
  const codeVerifier = randomUrlSafeString(48);
  const state = randomUrlSafeString(24);
  const nonce = randomUrlSafeString(24);
  const codeChallenge = await sha256Base64Url(codeVerifier);

  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(PKCE_VERIFIER_KEY, codeVerifier);
    window.sessionStorage.setItem(OIDC_STATE_KEY, state);
    window.sessionStorage.setItem(OIDC_NONCE_KEY, nonce);
  }

  const url = new URL(options.authorizationEndpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', options.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('scope', options.scope ?? 'openid profile email');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  return {
    url: url.toString(),
    state,
    nonce,
    codeChallenge,
  };
}

export function verifyOidcCallbackState(returnedState: string | null): boolean {
  if (typeof window === 'undefined' || !returnedState) return false;
  const expected = window.sessionStorage.getItem(OIDC_STATE_KEY);
  return Boolean(expected && expected === returnedState);
}
```

```ts
// src/components/providers/AuthProvider.tsx (baris 123-138)
  const login = useCallback(async (payload: LoginPayload) => {
    const loginRes = await authApi.login(payload);
    setAccessToken(loginRes.access_token);
    setStoredUser(loginRes.user);
    setToken(loginRes.access_token);
    setUser(loginRes.user);

    try {
      const meRes = await authApi.me();
      setUser(meRes.data);
      setStoredUser(meRes.data);
      return meRes.data;
    } catch {
      return loginRes.user;
    }
  }, []);
```

Penjelasan kode frontend:
- `authApi.login` mengirim kredensial memakai format `application/x-www-form-urlencoded` sesuai standar OAuth2 Password Flow pada endpoint `/api/v1/auth/login`.
- Setelah token diterima, `AuthProvider.login` langsung memanggil `authApi.me()` (`GET /api/v1/auth/me`) untuk menyinkronkan profil pengguna beserta flag `is_active` terbaru dari server.
- `createOidcPkceAuthorizeRequest` menghasilkan `code_verifier`, `state`, `nonce`, dan `code_challenge` metode `S256` memakai `crypto.getRandomValues` serta `sha256Base64Url`, kemudian menyimpannya ke `sessionStorage` untuk diverifikasi oleh `verifyOidcCallbackState` saat callback kembali. Backend produksi pada spesifikasi OpenAPI saat ini memakai OAuth2 Password Bearer, sedangkan fungsi PKCE ini disediakan agar integrasi ke Identity Provider OIDC eksternal tidak membutuhkan penulisan ulang alur klien.

### Referensi Backend Python (FastAPI)

```python
from fastapi import APIRouter, Depends, Request

router = APIRouter()

@router.get("/.well-known/openid-configuration")
def openid_discovery(request: Request):
    base = str(request.base_url).rstrip("/")
    return {
        "issuer": base,
        "authorization_endpoint": f"{base}/api/v1/auth/oidc/authorize",
        "token_endpoint": f"{base}/api/v1/auth/login",
        "userinfo_endpoint": f"{base}/api/v1/auth/userinfo",
        "jwks_uri": f"{base}/api/v1/auth/jwks.json",
        "response_types_supported": ["code"],
        "code_challenge_methods_supported": ["S256"],
        "scopes_supported": ["openid", "profile", "email", "role"],
        "id_token_signing_alg_values_supported": ["RS256"],
    }

@router.get("/api/v1/auth/userinfo")
def oidc_userinfo(current_user=Depends(get_current_user)):
    return {
        "sub": str(current_user.id),
        "preferred_username": current_user.username,
        "name": current_user.full_name,
        "role": current_user.role,
        "active": current_user.is_active,
    }
```

Penjelasan kode backend:
- `/.well-known/openid-configuration` menyediakan dokumen Discovery standar OpenID Connect agar klien maupun Identity Provider mengetahui endpoint otorisasi, token, `userinfo`, dan dukungan PKCE `S256`.
- `/api/v1/auth/userinfo` memetakan data akun pengguna dari token terverifikasi menjadi klaim standar OIDC (`sub`, `preferred_username`, `name`, dan `role`).

## 5. Pilar 4: Encryption dan Audit Trail

### Implementasi Frontend

Seluruh primitif kriptografi browser berada di `src/lib/security/crypto.ts` (baris 1-100), antarmuka audit trail berada di `src/components/views/AuditLogsView.tsx` (baris 27-64 dan 152-290), dan pengujian interaktif AES-256-GCM serta SHA-256 berada di `src/components/views/SecurityCenterView.tsx` (baris 97-115 dan 408-470).

```ts
// src/lib/security/crypto.ts (baris 1-100)
const STORAGE_KEY_MATERIAL = 'fefo_session_aes_key_jwk';

export function isSecureTransportUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  let binary = '';
  new Uint8Array(digest).forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getOrCreateSessionAesKey(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  try {
    const existing = window.sessionStorage.getItem(STORAGE_KEY_MATERIAL);
    if (existing) {
      const jwk = JSON.parse(existing) as JsonWebKey;
      return await window.crypto.subtle.importKey('jwk', jwk, { name: 'AES-GCM' }, true, [
        'encrypt',
        'decrypt',
      ]);
    }
    const key = await window.crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
      'encrypt',
      'decrypt',
    ]);
    const exported = await window.crypto.subtle.exportKey('jwk', key);
    window.sessionStorage.setItem(STORAGE_KEY_MATERIAL, JSON.stringify(exported));
    return key;
  } catch {
    return null;
  }
}

export async function encryptAesGcm(plaintext: string): Promise<string> {
  const key = await getOrCreateSessionAesKey();
  if (!key) return plaintext;

  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const cipherBytes = new Uint8Array(cipherBuffer);

  const combined = new Uint8Array(iv.length + cipherBytes.length);
  combined.set(iv, 0);
  combined.set(cipherBytes, iv.length);

  let binary = '';
  combined.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `aes256gcm:${btoa(binary)}`;
}

export async function decryptAesGcm(payload: string): Promise<string | null> {
  if (!payload.startsWith('aes256gcm:')) return payload;
  const key = await getOrCreateSessionAesKey();
  if (!key) return null;

  try {
    const b64 = payload.slice('aes256gcm:'.length);
    const binary = atob(b64);
    const combined = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const iv = combined.slice(0, 12);
    const cipherBytes = combined.slice(12);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    return null;
  }
}
```

```tsx
// src/components/views/SecurityCenterView.tsx (baris 105-114)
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
```

Penjelasan kode frontend:
- `getOrCreateSessionAesKey` membangkitkan kunci AES-256-GCM 256-bit menggunakan Web Crypto API dan menyimpannya sementara sebagai JWK di `sessionStorage`.
- `encryptAesGcm` membuat Initialization Vector acak 12 byte (`96-bit`) baru pada setiap pemanggilan, mengenkripsi UTF-8 plaintext menjadi ciphertext terautentikasi, lalu menggabungkan `iv + cipherBytes` berawalan `aes256gcm:`.
- `decryptAesGcm` memisahkan 12 byte pertama sebagai `iv` dan mendekripsi sisanya. Jika tag autentikasi GCM rusak atau ciphertext dimodifikasi, fungsi menangkap exception dan mengembalikan `null`.
- Saat ini `encryptAesGcm` dan `sha256Hex` dijalankan interaktif lewat `handleEncryptDemo` di `SecurityCenterView`, sedangkan penyimpanan sesi di `src/lib/api/client.ts` (baris 37-65) masih memakai `window.localStorage` secara langsung agar token dan profil tetap sinkron antar tab.

### Referensi Backend Python (FastAPI)

```python
import hashlib
import json
import os
from cryptography.fernet import Fernet

fernet = Fernet(os.environ["FIELD_ENCRYPTION_KEY"].encode())

def encrypt_sensitive_note(plaintext: str) -> str:
    return fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")

def write_audit_log(db, user, action: str, entity_type: str, entity_id: int | None, details: dict):
    last = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
    prev_hash = last.entry_hash if last else "GENESIS"
    payload_str = json.dumps(
        {
            "prev": prev_hash,
            "user": user.username,
            "action": action,
            "entity": entity_type,
            "id": entity_id,
            "details": details,
        },
        sort_keys=True,
    )
    entry_hash = hashlib.sha256(payload_str.encode()).hexdigest()
    log = AuditLog(
        user_id=user.id,
        username_snapshot=user.username,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        entry_hash=entry_hash,
    )
    db.add(log)
```

Penjelasan kode backend:
- `Fernet` mengenkripsi kolom catatan sensitif dengan secret key dari environment variable `FIELD_ENCRYPTION_KEY` (AES-128-CBC + HMAC-SHA256) sebelum masuk ke basis data.
- `write_audit_log` menautkan hash log sebelumnya (`prev_hash`) ke payload JSON terurut (`sort_keys=True`) lalu menghasilkan `entry_hash` SHA-256. Jika ada satu baris log lama diubah langsung di database, rantai hash baris sesudahnya langsung tidak cocok.

## 6. Pipeline DevSecOps dan Risk Register (SubCPMK-4 dan SubCPMK-5)

### Perintah Verifikasi Keamanan

Jalankan pemeriksaan statis, dependensi, dan tes sebelum rilis:

Frontend (`web`):
- Pemeriksaan tipe TypeScript: `npx tsc --noEmit`
- Pemeriksaan SAST ESLint: `npm run lint`
- Pemeriksaan dependensi SCA: `npm audit`

Backend Python:
- Unit test dan cakupan kode: `pytest -v --cov=app`
- Pemeriksaan SAST: `bandit -r app/` dan `semgrep --config auto app/`
- Pemeriksaan dependensi SCA: `pip-audit`
- Pemindaian secret di repositori: `gitleaks detect --source .`

DAST Terkontrol pada lingkungan uji atau staging yang disepakati kedua tim:
- OWASP ZAP Baseline Scan atau `nuclei`

### Risk Register (SubCPMK-5)

| ID Risiko | Temuan (SAST, SCA, DAST, Pentest) | Dampak | Kemungkinan | Pemilik | Tindak Lanjut | Status |
|---|---|---|---|---|---|---|
| RSK-01 | Akses endpoint `DELETE` atau `/audit-logs` oleh peran `karyawan` | Tinggi | Sedang | Blue Team | Penegakan `require_policy` di backend dan evaluasi RBAC di UI | Mitigasi Aktif |
| RSK-02 | Manipulasi `expiry_date` pada batch `KEDALUWARSA` | Tinggi | Sedang | Blue Team | Aturan `ABAC-02` serta pencatatan nilai lama dan baru di `audit_logs` | Mitigasi Aktif |
| RSK-03 | Token JWT dicuri lewat XSS atau dipakai ulang setelah kedaluwarsa | Kritis | Rendah | Blue Team | Pengecekan `exp` di `client.ts`, sanitasi output React, dan penerapan CSP ketat | Mitigasi Aktif |

## 7. Skenario Kolaborasi Vulnerability dan Penetration Testing

Buat satu video berdurasi 10 sampai 15 menit bersama satu tim partner yang dibagi menjadi dua babak bergantian (misal Tim A adalah tim Anda dan Tim B adalah tim partner).

### Babak 1 (Menit 00:00 sampai 07:30): Tim Anda sebagai Blue Team, Tim Partner sebagai Red Team

1. Perkenalan dan Rules of Engagement (00:00 sampai 01:00): Sebutkan cakupan pengujian terkontrol (URL frontend, URL backend uji atau staging, serta akun uji `pemilik` dan `karyawan`).
2. Blue Team Briefing (01:00 sampai 02:30): Buka rute `/security` untuk menunjukkan matriks STRIDE, simulator RBAC dan ABAC, inspektor OAuth2/PKCE, serta sandbox AES-256-GCM. Tampilkan hasil eksekusi `npm run lint`, `npm audit`, dan `bandit`.
3. Red Team Live Attack ke Sistem Anda (02:30 sampai 05:30):
   - Uji 1 (Broken Access Control): Masuk sebagai `karyawan`, lalu kirim request ke `GET /api/v1/audit-logs`, `PUT /api/v1/reminder-settings`, dan `DELETE /api/v1/batches/{id}` melalui curl, Postman, atau Burp Suite.
   - Uji 2 (ABAC Bypass): Coba ubah batch berstatus `KEDALUWARSA` memakai akun `karyawan`.
   - Uji 3 (JWT Tampering dan Validasi Input): Modifikasi klaim `role` pada JWT atau kirim nilai batas ilegal seperti `reminder_days_threshold: 999` dan `quantity: -5`.
   - Uji 4 (XSS dan Injection): Kirim `<script>alert(1)</script>` pada field `notes` atau parameter pencarian `search`.
4. Blue Team Detection dan Remediation (05:30 sampai 07:30): Masuk sebagai `pemilik`, buka `/audit-logs` untuk membuktikan pencatatan `username_snapshot` dan JSON `details`, lalu tunjukkan respons HTTP `401`, `403`, dan `422` yang tidak membocorkan stack trace beserta pembaruan Risk Register.

### Babak 2 (Menit 07:30 sampai 14:30): Tukar Peran, Tim Anda sebagai Red Team, Tim Partner sebagai Blue Team

1. Reconnaissance dan Scanning Terkontrol (07:30 sampai 09:30): Petakan endpoint aplikasi partner (periksa `openapi.json` atau Swagger, header keamanan HTTP, konfigurasi CORS, serta hasil scan ringan).
2. Eksploitasi Terkontrol (09:30 sampai 12:30): Uji Auth Bypass dan JWT Tampering, IDOR lintas pengguna atau tenant, RBAC/ABAC Bypass, kebocoran stack trace pada error 422 atau 500, serta Stored atau Reflected XSS.
3. Pelaporan Temuan dan Verifikasi Perbaikan (12:30 sampai 14:30): Serahkan daftar temuan berdasarkan tingkat keparahan STRIDE, diskusikan perbaikan bersama Blue Team partner, lalu verifikasi patch secara singkat.
