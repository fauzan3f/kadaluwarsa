import type { ExpirationStatus } from './api/types';

export function isOwnerRole(role?: string | null): boolean {
  if (!role) return false;
  const normalized = role.trim().toLowerCase();
  return normalized === 'pemilik' || normalized === 'owner' || normalized === 'admin';
}

export function formatRoleLabel(role?: string | null): string {
  if (!role) return 'Tamu';
  const normalized = role.trim().toLowerCase();
  if (normalized === 'pemilik' || normalized === 'owner') return 'Pemilik';
  if (normalized === 'karyawan' || normalized === 'staff') return 'Karyawan';
  return role;
}

export function formatDateId(isoDate: string): string {
  if (!isoDate) return '-';
  const date = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeId(isoDateTime: string): string {
  if (!isoDateTime) return '-';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDaysRemaining(days: number): string {
  if (days < 0) return `Lewat ${Math.abs(days)} hari`;
  if (days === 0) return 'Kedaluwarsa hari ini';
  return `${days} hari lagi`;
}

export function formatDayStamp(days: number): string {
  const abs = String(Math.abs(days)).padStart(2, '0');
  if (days < 0) return `-${abs}H`;
  return `+${abs}H`;
}

export function formatQuantity(qty: string | number, unit?: string): string {
  const num = typeof qty === 'number' ? qty : Number(qty);
  const formatted = Number.isFinite(num)
    ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(num)
    : String(qty);
  return unit ? `${formatted}\u00A0${unit}` : formatted;
}

export function statusLabel(status: ExpirationStatus | string): string {
  switch (status) {
    case 'AMAN':
      return 'Aman';
    case 'MENDEKATI_KEDALUWARSA':
      return 'Mendekati Kedaluwarsa';
    case 'KEDALUWARSA':
      return 'Kedaluwarsa';
    default:
      return status;
  }
}

export function statusShortLabel(status: ExpirationStatus | string): string {
  switch (status) {
    case 'AMAN':
      return 'AMAN';
    case 'MENDEKATI_KEDALUWARSA':
      return 'PERHATIAN';
    case 'KEDALUWARSA':
      return 'KEDALUWARSA';
    default:
      return status;
  }
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
