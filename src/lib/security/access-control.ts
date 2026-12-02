import type { ExpirationStatus } from '@/lib/api/types';
import { isOwnerRole } from '@/lib/format';

export type SecurityRole = 'pemilik' | 'karyawan' | 'tamu';

export type SecurityAction =
  | 'monitoring:read'
  | 'ingredient:read'
  | 'ingredient:create'
  | 'ingredient:update'
  | 'ingredient:delete'
  | 'batch:read'
  | 'batch:create'
  | 'batch:update'
  | 'batch:delete'
  | 'reminder:read'
  | 'reminder:update'
  | 'audit:read'
  | 'security:read';

export interface AccessSubject {
  role: string | null | undefined;
  isAuthenticated: boolean;
  isActive?: boolean;
}

export interface AccessResource {
  batchStatus?: ExpirationStatus | string;
  reminderDays?: number;
}

export interface AccessEnvironment {
  transportSecure?: boolean;
}

export interface AccessDecision {
  allowed: boolean;
  layer: 'ALLOW' | 'RBAC' | 'ABAC';
  ruleId: string;
  reason: string;
}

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

export function getRolePermissions(role: SecurityRole): readonly SecurityAction[] {
  return RBAC_MATRIX[role];
}

/**
 * Policy Decision Point (PDP): mengevaluasi RBAC terlebih dahulu, lalu ABAC berbasis atribut subjek,
 * atribut sumber daya (status kedaluwarsa / rentang threshold), dan atribut lingkungan (HTTPS).
 */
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
