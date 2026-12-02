import type { Metadata } from 'next';
import { BatchesView } from '@/components/views/BatchesView';

export const metadata: Metadata = {
  title: 'Daftar Batch FEFO',
  description:
    'Daftar lengkap batch stok bahan makanan terurut First Expired, First Out (FEFO) beserta filter status kedaluwarsa.',
};

export default function BatchesPage() {
  return <BatchesView />;
}
