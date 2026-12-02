import Link from 'next/link';
import { site } from '@/data/site';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__grid">
        <div className="site-footer__brand">
          <p className="site-footer__mega">{site.brand}</p>
          <p className="site-footer__desc">
            {site.title}. Kendali stok bahan baku UMKM makanan dan minuman dengan pengurutan
            First Expired, First Out (FEFO).
          </p>
        </div>

        <div className="site-footer__col">
          <h2 className="site-footer__heading">Modul Sistem</h2>
          <ul>
            <li>
              <Link href="/" className="draw">
                Dashboard Monitoring
              </Link>
            </li>
            <li>
              <Link href="/batches" className="draw">
                Daftar Batch FEFO
              </Link>
            </li>
            <li>
              <Link href="/ingredients" className="draw">
                Master Bahan Baku
              </Link>
            </li>
            <li>
              <Link href="/settings" className="draw">
                Pengaturan Pengingat
              </Link>
            </li>
            <li>
              <Link href="/audit-logs" className="draw">
                Log Audit Keamanan
              </Link>
            </li>
            <li>
              <Link href="/security" className="draw">
                Pusat Keamanan &amp; Pentest
              </Link>
            </li>
          </ul>
        </div>

        <div className="site-footer__col">
          <h2 className="site-footer__heading">Integrasi API</h2>
          <ul>
            <li>
              <a
                href={`${site.apiUrl}/docs`}
                target="_blank"
                rel="noopener noreferrer"
                className="draw"
              >
                Swagger OpenAPI Docs
              </a>
            </li>
            <li>
              <a
                href={`${site.apiUrl}/api/v1/health`}
                target="_blank"
                rel="noopener noreferrer"
                className="draw"
              >
                Endpoint Health Check
              </a>
            </li>
            <li>
              <Link href="/login" className="draw">
                Autentikasi OAuth2
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="site-footer__bottom">
        <p className="mono">
          BASE API: {site.apiUrl} | OPENAPI v1.0.0
        </p>
        <p>
          {site.shortName} {site.year}. Seluruh status kedaluwarsa dihitung deterministik oleh server.
        </p>
      </div>
    </footer>
  );
}
