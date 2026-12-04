import type { MetadataRoute } from 'next';

const base = 'https://www.starhindis.com';
const routes = [
  '', '/channels', '/creators', '/businesses', '/academy', '/services',
  '/about', '/contact', '/join', '/privacy', '/terms', '/disclaimer', '/cookie-policy',
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return routes.map((r) => ({
    url: `${base}${r}`,
    lastModified: now,
    changeFrequency: r === '' ? 'weekly' : 'monthly',
    priority: r === '' ? 1 : 0.7,
  }));
}