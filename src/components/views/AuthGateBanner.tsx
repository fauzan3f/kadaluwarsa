'use client';

import Link from 'next/link';

export function AuthGateBanner({
  moduleName,
  description,
}: {
  moduleName: string;
  description: string;
}) {
  return (
    <section className="auth-strip" aria-labelledby="auth-gate-title">
      <div className="auth-strip__text">
        <span className="kicker">MODE PRATINJAU SIMULASI</span>
        <div>
          <h2 id="auth-gate-title" className="auth-strip__title">
            Masuk untuk mengelola {moduleName}
          </h2>
          <p className="auth-strip__desc">{description}</p>
        </div>
      </div>

      <div className="auth-strip__actions">
        <Link href="/login" className="btn btn-primary" data-fill>
          <span className="btn__fill" aria-hidden="true" />
          <span>Masuk ke Sistem</span>
        </Link>
      </div>
    </section>
  );
}
