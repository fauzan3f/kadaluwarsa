import type { Metadata } from 'next';
import { AuditLogsView } from '@/components/views/AuditLogsView';

export const metadata: Metadata = {
  title: 'Log Audit Keamanan',
  description:
    'Riwayat audit keamanan immutable untuk seluruh aktivitas mutasi data stok, master bahan, dan pengaturan pengingat.',
};

export default function AuditLogsPage() {
  return <AuditLogsView />;
}
