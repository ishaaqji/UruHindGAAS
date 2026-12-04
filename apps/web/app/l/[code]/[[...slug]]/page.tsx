import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getLanguage, languages } from '@/lib/languages';
import { LanguageHome } from '@/components/LanguageHome';
import { LanguageJoinPage } from '@/components/LanguageJoinPage';
import { LanguageCreatorForm } from '@/components/LanguageCreatorForm';
import { LanguageBusinessForm } from '@/components/LanguageBusinessForm';
import { LanguageMembershipForm } from '@/components/LanguageMembershipForm';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string; slug?: string[] }>;
}): Promise<Metadata> {
  const { code, slug } = await params;
  const lang = getLanguage(code);
  if (!lang) return {};
  const slugStr = (slug || []).join('/');
  const base = `https://${lang.subdomain}`;
  const url = slugStr ? `${base}/${slugStr}` : base;
  const langs: Record<string, string> = {};
  for (const l of languages) {
    if (l.enabled) langs[l.code] = slugStr ? `https://${l.subdomain}/${slugStr}` : `https://${l.subdomain}`;
  }
  langs['en'] = 'https://www.starhindis.com';
  langs['x-default'] = 'https://www.starhindis.com';
  return {
    title: lang.seo.title,
    description: lang.seo.description,
    keywords: lang.seo.keywords,
    alternates: {
      canonical: url,
      languages: langs,
    },
    openGraph: {
      type: 'website',
      locale: lang.code,
      url,
      siteName: lang.nativeBrand,
      title: lang.seo.title,
      description: lang.seo.description,
    },
    twitter: {
      card: 'summary_large_image',
      title: lang.seo.title,
      description: lang.seo.description,
    },
    robots: { index: true, follow: true },
  };
}

export default async function LanguageCatchAll({
  params,
}: {
  params: Promise<{ code: string; slug?: string[] }>;
}) {
  const { code, slug: slugArr } = await params;
  const lang = getLanguage(code);
  if (!lang) notFound();
  const slug = (slugArr || []).join('/');

  if (slug === '' || slug === 'home') {
    return <LanguageHome lang={lang} />;
  }

  if (slug === 'join') {
    return <LanguageJoinPage lang={lang} />;
  }
  if (slug === 'join/creator') {
    return (
      <section className="container-x py-16">
        <h1 className="font-display text-4xl text-white">{lang.content.creatorsCta}</h1>
        <div className="mt-8 max-w-2xl">
          <LanguageCreatorForm lang={lang} />
        </div>
      </section>
    );
  }
  if (slug === 'join/business') {
    return (
      <section className="container-x py-16">
        <h1 className="font-display text-4xl text-white">{lang.content.businessCta}</h1>
        <div className="mt-8 max-w-2xl">
          <LanguageBusinessForm lang={lang} />
        </div>
      </section>
    );
  }
  if (slug === 'join/professional') {
    return (
      <section className="container-x py-16">
        <h1 className="font-display text-4xl text-white">{lang.content.professionalTitle}</h1>
        <div className="mt-8 max-w-2xl">
          <LanguageMembershipForm lang={lang} type="professional" />
        </div>
      </section>
    );
  }
  if (slug === 'join/student') {
    return (
      <section className="container-x py-16">
        <h1 className="font-display text-4xl text-white">
          {lang.content.joinOptions.find((o) => o.value === 'student')?.label ?? 'Student'}
        </h1>
        <div className="mt-8 max-w-2xl">
          <LanguageMembershipForm lang={lang} type="student" />
        </div>
      </section>
    );
  }
  if (slug === 'join/partner') {
    return (
      <section className="container-x py-16">
        <h1 className="font-display text-4xl text-white">
          {lang.content.joinOptions.find((o) => o.value === 'partner')?.label ?? 'Partner'}
        </h1>
        <div className="mt-8 max-w-2xl">
          <LanguageMembershipForm lang={lang} type="partner" />
        </div>
      </section>
    );
  }

  // videos / creators / businesses / services -> render home with anchor focus (simple)
  return <LanguageHome lang={lang} />;
}
