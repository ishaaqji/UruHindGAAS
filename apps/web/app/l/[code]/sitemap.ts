import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getLanguage, getLanguageByHost } from '@/lib/languages';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const host = h.get('host') || '';
  const lang = getLanguageByHost(host) || getLanguage(host.split('.')[0]);
  if (!lang) return [];
  const base = `https://${lang.subdomain}`;
  const routes = ['', '/join', '/join/creator', '/join/business', '/join/professional', '/join/student', '/join/partner'];
  const now = new Date();
  return routes.map((r) => ({
    url: `${base}${r}`,
    lastModified: now,
    changeFrequency: r === '' ? 'weekly' : 'monthly',
    priority: r === '' ? 1 : 0.6,
  }));
}
