import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getLanguage } from '@/lib/languages';
import { LanguageHeader } from '@/components/LanguageHeader';
import { LanguageFooter } from '@/components/LanguageFooter';

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const lang = getLanguage(code);
  if (!lang) return {};
  return {
    title: { default: lang.seo.title, template: `%s | ${lang.nativeBrand}` },
    description: lang.seo.description,
    keywords: lang.seo.keywords,
  };
}

export default async function LanguageLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const lang = getLanguage(code);
  if (!lang) notFound();
  return (
    <div lang={lang.code} dir={lang.rtl ? 'rtl' : 'ltr'} className="min-h-screen bg-ink">
      <LanguageHeader lang={lang} />
      <main id="main">{children}</main>
      <LanguageFooter lang={lang} />
    </div>
  );
}
