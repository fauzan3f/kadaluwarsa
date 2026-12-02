import type { MetadataRoute } from 'next';
import { site } from '@/data/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ['/', '/batches', '/ingredients', '/settings', '/audit-logs', '/security', '/login'];
  return routes.map((path) => ({
    url: `${site.url}${path}`,
    changeFrequency: 'daily',
    priority: path === '/' ? 1.0 : 0.7,
  }));
}
