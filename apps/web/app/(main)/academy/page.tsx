import { Section } from '@/components/Section';
import { academyTopics } from '@/lib/data';

export const metadata = {
  title: 'Academy',
  description: 'Star Hindis Academy — digital skills, content creation, AI tools, video editing and business education.',
  alternates: { canonical: '/academy' },
};

export default function AcademyPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">Academy</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          Learn. Create. Grow.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          Practical digital education for creators, professionals and businesses — in multiple
          languages, at your own pace.
        </p>
      </section>
      <Section title="What you can learn">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {academyTopics.map((t) => (
            <div key={t.title} className="card">
              <h3 className="font-display text-lg text-white">{t.title}</h3>
              <p className="mt-2 text-sm text-silver/70">{t.desc}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}