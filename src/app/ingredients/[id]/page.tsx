import { Suspense } from 'react';
import type { Metadata } from 'next';
import { IngredientDetailView } from '@/components/views/IngredientDetailView';

export const metadata: Metadata = {
  title: 'Kartu Stok Bahan Baku',
  description:
    'Detail bahan makanan beserta daftar seluruh batch stok, tanggal kedaluwarsa, sisa hari, dan catatan penyimpanan.',
};

export default function IngredientDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="page-shell">
          <p className="mono">Memuat kartu stok bahan...</p>
        </div>
      }
    >
      <IngredientDetailView />
    </Suspense>
  );
}
