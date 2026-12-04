import { Section } from '@/components/Section';

export const metadata = {
  title: 'About',
  description: 'The vision behind Star Hindis — a multilingual Indian digital ecosystem.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">About</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          A multilingual digital ecosystem for India.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          Star Hindis exists to give every Indian a place to be seen, heard and valued — in their
          own language, on their own terms.
        </p>
      </section>

      <Section title="Our vision">
        <div className="mx-auto max-w-3xl space-y-5 text-silver/80">
          <p>
            India speaks in hundreds of languages. Star Hindis is built to carry all of them —
            through channels, creators, businesses, learning and services that respect local
            identity while connecting to a global audience.
          </p>
          <p>
            We believe a creator in a small town deserves the same reach as a creator in a metro.
            A local business deserves the same digital presence as a large brand. Star Hindis is
            the platform that makes that possible.
          </p>
          <p>
            Where every Indian becomes a digital star.
          </p>
        </div>
      </Section>

      <Section title="What we are building" className="bg-charcoal">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {['Channels in 21 languages', 'Creator network', 'Business promotion', 'Learning academy', 'Digital services', 'Creator tools', 'Community', 'Global reach'].map((t) => (
            <div key={t} className="card text-center">
              <p className="font-display text-base text-white">{t}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}