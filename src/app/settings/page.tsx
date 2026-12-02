import type { Metadata } from 'next';
import { SettingsView } from '@/components/views/SettingsView';

export const metadata: Metadata = {
  title: 'Pengaturan Ambang Pengingat',
  description:
    'Konfigurasi ambang batas hari peringatan kedaluwarsa global (0 hingga 365 hari) dan informasi profil sesi.',
};

export default function SettingsPage() {
  return <SettingsView />;
}
