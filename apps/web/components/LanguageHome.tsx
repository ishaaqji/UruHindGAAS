import Link from 'next/link';
import { Section } from '@/components/Section';
import { IntroVideo } from '@/components/IntroVideo';
import { SocialPanel } from '@/components/SocialPanel';
import { LanguageSelector } from '@/components/LanguageSelector';
import type { LanguageConfig } from '@/lib/languages';

export function LanguageHome({ lang }: { lang: LanguageConfig }) {
  const c = lang.content;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: lang.nativeBrand,
    url: `https://${lang.subdomain}`,
    inLanguage: lang.code,
    publisher: { '@type': 'Organization', name: 'Star Hindis', url: 'https://www.starhindis.com' },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-hero-radial" aria-hidden="true" />
        <div className="container-x relative flex min-h-[80vh] flex-col items-center justify-center py-24 text-center">
          <p className="eyebrow">{c.tagline}</p>
          <h1 className="mt-5 font-display text-5xl leading-tight text-white sm:text-6xl lg:text-7xl" dir={lang.rtl ? 'rtl' : 'ltr'}>
            {lang.nativeBrand}
          </h1>
          <p className="mt-3 font-display text-2xl text-silver sm:text-3xl">{c.heroTitle}</p>
          <p className="mt-2 text-gold">{c.heroSubtitle}</p>
          <p className="mx-auto mt-6 max-w-2xl text-base text-silver/80 sm:text-lg">{c.heroBody}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a href="#intro" className="btn-primary">{c.ctaWatchIntro ?? 'Watch introduction'}</a>
            <Link href="/join" className="btn-ghost">{c.ctaJoin ?? 'Join Star Hindis'}</Link>
          </div>
          <div className="gold-divider mt-16 w-full max-w-3xl" />
        </div>
      </section>

      {/* INTRO VIDEO */}
      <Section id="intro" eyebrow={c.aboutChannel} title={c.introTitle}>
        <div className="mx-auto max-w-3xl">
          <IntroVideo lang={lang} />
        </div>
      </Section>

      {/* SOCIAL */}
      <Section eyebrow={c.socialTitle} title={c.socialTitle} className="bg-charcoal">
        <div className="mx-auto max-w-3xl">
          <SocialPanel lang={lang} />
        </div>
      </Section>

      {/* LATEST CONTENT */}
      <Section id="videos" eyebrow={c.nav.videos} title={c.latestTitle} subtitle={c.latestSubtitle}>
        <div className="mx-auto max-w-3xl">
          <div className="card text-center text-silver/70">
            <p>{c.latestSubtitle}</p>
            <p className="mt-2 text-xs text-silver/50">{c.latestEmpty ?? 'YouTube content connection coming soon.'}</p>
          </div>
        </div>
      </Section>

      {/* CREATORS */}
      <Section id="creators" eyebrow={c.nav.creators} title={c.creatorsTitle} subtitle={c.creatorsBody} className="bg-charcoal">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {c.creatorRoles.map((r) => (
            <div key={r} className="card">
              <p className="font-display text-lg text-white">{r}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link href="/join/creator" className="btn-primary">{c.creatorsCta}</Link>
        </div>
      </Section>

      {/* BUSINESSES */}
      <Section id="businesses" eyebrow={c.nav.businesses} title={c.businessTitle} subtitle={c.businessBody}>
        <div className="mt-10 text-center">
          <Link href="/join/business" className="btn-primary">{c.businessCta}</Link>
        </div>
      </Section>

      {/* PROFESSIONAL / PARTNER */}
      <Section eyebrow={c.nav.services} title={c.professionalTitle} subtitle={c.professionalBody} className="bg-charcoal">
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/join/professional" className="btn-ghost">{c.joinOptions.find((o) => o.value === 'professional')?.label ?? 'Professional'}</Link>
          <Link href="/join/student" className="btn-ghost">{c.joinOptions.find((o) => o.value === 'student')?.label ?? 'Student'}</Link>
          <Link href="/join/partner" className="btn-ghost">{c.joinOptions.find((o) => o.value === 'partner')?.label ?? 'Partner'}</Link>
        </div>
      </Section>

      {/* JOIN */}
      <Section id="join" eyebrow={c.nav.join} title={c.joinTitle}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {c.joinOptions.map((o) => (
            <Link
              key={o.value}
              href={`/join/${o.value === 'creator' ? 'creator' : o.value === 'business' ? 'business' : o.value}`}
              className="card text-center transition hover:border-gold/60"
            >
              <p className="font-display text-lg text-white">{o.label}</p>
            </Link>
          ))}
        </div>
      </Section>

      {/* NETWORK */}
      <section className="relative overflow-hidden border-y border-white/10 bg-charcoal">
        <div className="absolute inset-0 bg-hero-radial opacity-60" aria-hidden="true" />
        <div className="container-x relative py-20 text-center">
          <p className="eyebrow">{c.networkTitle}</p>
          <h2 className="mt-3 font-display text-4xl text-white sm:text-5xl">{lang.nativeBrand}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-silver/80">{c.networkLink}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href="https://www.starhindis.com" className="btn-primary">www.starhindis.com</a>
            <LanguageSelector label={c.selectorLabel} />
          </div>
        </div>
      </section>
    </>
  );
}

