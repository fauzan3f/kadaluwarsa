import type { Metadata } from 'next';
import { MonitorDashboard } from '@/components/views/MonitorDashboard';

export const metadata: Metadata = {
  title: { absolute: 'Monitoring Kedaluwarsa FEFO | KEDALUWARSA.ID' },
  description:
    'Ringkasan status kedaluwarsa batch bahan makanan UMKM, mistar horizon FEFO, dan pemantauan koneksi backend secara langsung.',
};

export default function HomePage() {
  return <MonitorDashboard />;
}
