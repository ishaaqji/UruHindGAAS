import Link from 'next/link';
import type { LanguageConfig } from '@/lib/languages';
import { LanguageSelector } from '@/components/LanguageSelector';

export function LanguageFooter({ lang }: { lang: LanguageConfig }) {
  const c = lang.content;
  return (
    <footer className="mt-24 border-t border-white/10 bg-charcoal">
      <div className="container-x py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <div className="font-display text-xl tracking-wide text-white" dir={lang.rtl ? 'rtl' : 'ltr'}>
              {lang.nativeBrand}
            </div>
            <p className="mt-3 text-sm text-silver">{c.tagline}</p>
            <div className="mt-5">
              <p className="text-sm font-semibold text-white">{c.networkTitle}</p>
              <a href="https://www.starhindis.com" className="mt-2 block text-sm text-gold hover:underline">
                https://www.starhindis.com
              </a>
              <p className="mt-1 text-xs text-silver/60">{c.networkLink}</p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">{c.selectorLabel}</h3>
            <div className="mt-4">
              <LanguageSelector label={c.selectorLabel} />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Star Hindis</h3>
            <ul className="mt-4 space-y-2 text-sm text-silver">
              <li><Link href="/join" className="hover:text-gold">{c.nav.join}</Link></li>
              <li><Link href="/join/creator" className="hover:text-gold">{c.creatorsCta}</Link></li>
              <li><Link href="/join/business" className="hover:text-gold">{c.businessCta}</Link></li>
            </ul>
          </div>
        </div>

        <div className="gold-divider mt-12" />
        <div className="mt-6 text-xs text-silver/60">
          © {new Date().getFullYear()} Star Hindis. {lang.nativeBrand}.
        </div>
      </div>
    </footer>
  );
}
