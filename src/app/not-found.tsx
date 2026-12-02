import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Halaman Tidak Ditemukan (404)',
  description: 'Rute atau kartu batch stok yang Anda cari tidak tersedia di sistem FEFO Ledger.',
};

export default function NotFound() {
  return (
    <div className="page-shell not-found">
      <p className="kicker">KODE STATUS 404 // BATCH TIDAK DITEMUKAN</p>
      <h1 className="not-found__code">404</h1>
      <p className="not-found__text">
        Kartu stok atau rute halaman yang Anda cari telah kedaluwarsa, dihapus, atau belum pernah
        tercatat pada rak sistem.
      </p>
      <div className="not-found__actions">
        <Link href="/" className="btn btn-primary" data-fill>
          <span className="btn__fill" aria-hidden="true" />
          <span>Kembali ke Monitoring</span>
        </Link>
        <Link href="/batches" className="btn-outline">
          Buka Daftar Batch
        </Link>
      </div>
    </div>
  );
}
