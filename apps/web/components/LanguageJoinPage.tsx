import Link from 'next/link';
import { Section } from '@/components/Section';
import type { LanguageConfig } from '@/lib/languages';

export function LanguageJoinPage({ lang }: { lang: LanguageConfig }) {
  const c = lang.content;
  const label = (value: string, fallback: string) =>
    c.joinOptions.find((o) => o.value === value)?.label ?? fallback;
  const options = [
    { label: c.creatorsCta, href: '/join/creator' },
    { label: c.businessCta, href: '/join/business' },
    { label: label('professional', 'Professional'), href: '/join/professional' },
    { label: label('student', 'Student'), href: '/join/student' },
    { label: label('partner', 'Partner'), href: '/join/partner' },
  ];
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">{lang.nativeBrand}</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">{c.joinTitle}</h1>
        <p className="mt-4 max-w-2xl text-silver/80">{c.professionalBody}</p>
      </section>
      <Section title={c.joinTitle}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {options.map((o) => (
            <Link key={o.href} href={o.href} className="card text-center transition hover:border-gold/60">
              <p className="font-display text-lg text-white">{o.label}</p>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}
