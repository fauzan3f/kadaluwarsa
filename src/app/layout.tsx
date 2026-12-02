import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { Motion } from '@/components/Motion';
import { AuthProvider } from '@/components/providers/AuthProvider';
import { ToastProvider } from '@/components/providers/ToastProvider';
import { site } from '@/data/site';
import { display, mono, text } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.title} | ${site.brand}`,
    template: `%s | ${site.brand}`,
  },
  description: site.description,
  alternates: { canonical: './' },
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    siteName: site.brand,
    title: site.title,
    description: site.description,
    images: ['/og.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: site.title,
    description: site.description,
    images: ['/og.png'],
  },
};

const flags = `document.documentElement.classList.add('js');if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('motion')`;

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: site.title,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  url: site.url,
  description: site.description,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="id"
      className={`${display.variable} ${text.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: flags }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Lewati ke #main
        </a>

        <div id="curtain" aria-hidden="true">
          <div className="curtain__panel" />
        </div>

        <ToastProvider>
          <AuthProvider>
            <Suspense fallback={<div className="site-header" style={{ minHeight: '61px' }} />}>
              <Header />
            </Suspense>
            <main id="main" tabIndex={-1}>
              {children}
            </main>
            <Footer />
          </AuthProvider>
        </ToastProvider>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
        <Suspense fallback={null}>
          <Motion />
        </Suspense>
      </body>
    </html>
  );
}
