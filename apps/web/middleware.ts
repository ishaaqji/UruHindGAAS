import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { LANGUAGE_CODES, getLanguage } from '@/lib/languages';

function langFromRequest(req: NextRequest): string | null {
  const host = (req.headers.get('host') || '').toLowerCase();
  const hostname = host.split(':')[0];

  // subdomain of starhindis.com  (te.starhindis.com)
  const m1 = hostname.match(/^([a-z]{2})\.starhindis\.com$/);
  if (m1 && LANGUAGE_CODES.includes(m1[1])) return m1[1];

  // local dev: te.localhost
  const m2 = hostname.match(/^([a-z]{2})\.localhost$/);
  if (m2 && LANGUAGE_CODES.includes(m2[1])) return m2[1];

  // query-param fallback for previews / local dev: ?lang=te
  const q = req.nextUrl.searchParams.get('lang');
  if (q && LANGUAGE_CODES.includes(q)) return q;

  return null;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Never rewrite internals, API, or already-rewritten paths.
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/l/')
  ) {
    return;
  }

  // Skip common static assets (but allow sitemap.xml / robots.txt to be rewritten).
  if (/\.(png|jpe?g|gif|webp|svg|ico|css|js|map|woff2?|ttf|eot|otf)$/i.test(pathname)) {
    return;
  }

  const code = langFromRequest(req);
  if (!code) return; // main site

  // Next does not support a nested `robots.ts` (it is root-only), and the
  // language catch-all would otherwise answer /robots.txt with HTML. Serve
  // the correct plain-text file here, per subdomain.
  if (pathname === '/robots.txt') {
    const lang = getLanguage(code);
    if (lang) {
      const body = `User-agent: *\nAllow: /\n\nSitemap: https://${lang.subdomain}/sitemap.xml\n`;
      return new NextResponse(body, {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
      });
    }
  }

  const url = req.nextUrl.clone();
  url.pathname = pathname === '/' ? `/l/${code}` : `/l/${code}${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
