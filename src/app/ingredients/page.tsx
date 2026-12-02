import type { Metadata } from 'next';
import { IngredientsView } from '@/components/views/IngredientsView';

export const metadata: Metadata = {
  title: 'Master Bahan Baku',
  description:
    'Kelola katalog master bahan makanan dan minuman UMKM beserta satuan ukur dan agregasi total stok per bahan.',
};

export default function IngredientsPage() {
  return <IngredientsView />;
}
