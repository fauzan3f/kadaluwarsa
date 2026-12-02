export type StrideCategory =
  | 'Spoofing'
  | 'Tampering'
  | 'Repudiation'
  | 'Information Disclosure'
  | 'Denial of Service'
  | 'Elevation of Privilege';

export interface ThreatActor {
  id: string;
  name: string;
  trustLevel: 'Tinggi (Terotorisasi)' | 'Terbatas (Operasional)' | 'Tidak Dipercaya';
  description: string;
  assetsAccessed: string[];
}

export interface StrideThreatEntry {
  id: string;
  category: StrideCategory;
  actor: string;
  asset: string;
  scenario: string;
  severity: 'KRITIS' | 'TINGGI' | 'SEDANG';
  mitigationFrontend: string;
  mitigationBackend: string;
  status: 'Diterapkan' | 'Mitigasi Backend';
}

export const THREAT_ACTORS: ThreatActor[] = [
  {
    id: 'ACT-01',
    name: 'Pemilik UMKM (pemilik)',
    trustLevel: 'Tinggi (Terotorisasi)',
    description:
      'Pemilik usaha yang memegang hak penuh atas master bahan, penghapusan batch, konfigurasi ambang pengingat, dan pembacaan audit log.',
    assetsAccessed: ['Semua endpoint /api/v1/*', 'GET /audit-logs', 'PUT /reminder-settings'],
  },
  {
    id: 'ACT-02',
    name: 'Karyawan Dapur/Gudang (karyawan)',
    trustLevel: 'Terbatas (Operasional)',
    description:
      'Staf operasional harian yang mencatat stok masuk/keluar, namun tidak berwenang menghapus riwayat stok atau mengubah kebijakan ambang.',
    assetsAccessed: ['GET /batches/monitoring', 'CRUD terbatas bahan & batch', 'GET /reminder-settings'],
  },
  {
    id: 'ACT-03',
    name: 'Pengguna Anonim / Tamu',
    trustLevel: 'Tidak Dipercaya',
    description:
      'Pengunjung publik sebelum autentikasi; hanya boleh melihat antarmuka peraga simulasi dan probe kesehatan publik.',
    assetsAccessed: ['GET /api/v1/health', 'Data Simulasi Lokal'],
  },
  {
    id: 'ACT-04',
    name: 'Penyerang Eksternal / Red Team',
    trustLevel: 'Tidak Dipercaya',
    description:
      'Aktor jahat atau tim penguji penetrasi yang mencoba bypass autentikasi, eskalasi hak akses, IDOR, XSS, atau manipulasi kedaluwarsa.',
    assetsAccessed: ['Permukaan API Publik', 'Token Bearer / Sesi Browser'],
  },
];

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
  {
    id: 'STR-T1',
    category: 'Tampering',
    actor: 'Karyawan / Penyerang',
    asset: 'Batch Kedaluwarsa (expiry_date & quantity)',
    scenario:
      'Karyawan atau penyerang mencoba memundurkan tanggal kedaluwarsa batch yang sudah KEDALUWARSA agar kembali berstatus AMAN.',
    severity: 'TINGGI',
    mitigationFrontend:
      'Aturan ABAC (ABAC-01): melarang karyawan mengubah batch berstatus KEDALUWARSA di UI dan menampilkan alasan penolakan kebijakan.',
    mitigationBackend:
      'Validasi transisi status & otorisasi peran pada PUT /api/v1/batches/{id} + validasi skema Pydantic.',
    status: 'Diterapkan',
  },
  {
    id: 'STR-R1',
    category: 'Repudiation',
    actor: 'Pemilik / Karyawan',
    asset: 'Jejak Mutasi Stok & Pengaturan',
    scenario:
      'Pengguna menyangkal telah menghapus bahan baku, mengubah stok, atau menurunkan ambang pengingat.',
    severity: 'TINGGI',
    mitigationFrontend:
      'Halaman /audit-logs menampilkan username_snapshot, action, entity_type, timestamp, dan payload JSON detail; checksum SHA-256 untuk bukti.',
    mitigationBackend:
      'Tabel audit_logs bersifat append-only (immutable, tanpa endpoint PUT/DELETE) dengan pencatatan user_id & snapshot.',
    status: 'Diterapkan',
  },
  {
    id: 'STR-I1',
    category: 'Information Disclosure',
    actor: 'Penyerang Jaringan / Eksternal',
    asset: 'Kredensial Login, Token, & Profil Pengguna',
    scenario:
      'Penyadapan lalu lintas HTTP polos (MITM) atau pembacaan plaintext profil/token di penyimpanan lokal peramban.',
    severity: 'KRITIS',
    mitigationFrontend:
      'Penegakan HTTPS untuk API remote, enkripsi AES-256-GCM (Web Crypto) untuk cache profil di browser, AuthUserSummary bebas password hash.',
    mitigationBackend:
      'Terminasi TLS HTTPS di Railway, skema response mengecualikan hashed_password, header CORS terbatasi.',
    status: 'Diterapkan',
  },
  {
    id: 'STR-D1',
    category: 'Denial of Service',
    actor: 'Penyerang Eksternal',
    asset: 'Endpoint API & Antarmuka Pencarian',
    scenario:
      'Permintaan query limit=999999 berulang atau koneksi menggantung untuk melumpuhkan UI atau server.',
    severity: 'SEDANG',
    mitigationFrontend:
      'AbortController timeout 15 detik, debounce pencarian 300 ms, pembatalan request saat unmount, pembatasan limit pagination.',
    mitigationBackend:
      'Validasi batas Pydantic (limit <= 100, search <= 150 char, threshold 0..365), timeout worker & rate limiting.',
    status: 'Diterapkan',
  },
  {
    id: 'STR-E1',
    category: 'Elevation of Privilege',
    actor: 'Karyawan (karyawan)',
    asset: 'DELETE bahan/batch, PUT /reminder-settings, GET /audit-logs',
    scenario:
      'Karyawan mencoba memanggil endpoint khusus pemilik atau mengubah atribut role di sisi klien untuk membaca audit log.',
    severity: 'KRITIS',
    mitigationFrontend:
      'Evaluasi RBAC + ABAC berlapis (role + is_active) menyembunyikan/menonaktifkan kontrol sensitif & menangani HTTP 403 dengan pesan tegas.',
    mitigationBackend:
      'Verifikasi klaim role langsung dari JWT terverifikasi server (require_owner dependency) — mengabaikan input klien.',
    status: 'Diterapkan',
  },
];
