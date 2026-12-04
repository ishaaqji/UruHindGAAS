import { Section } from '@/components/Section';
import { CreatorForm } from '@/components/CreatorForm';
import { creatorRoles } from '@/lib/data';

export const metadata = {
  title: 'Creators',
  description: 'Become a Star Hindis creator — video, voice, translation, editing, design and more.',
  alternates: { canonical: '/creators' },
};

export default function CreatorsPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">Creators</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          Become a Star Hindis creator.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          Star Hindis is a platform for creators who want to publish, grow and earn across
          languages. We welcome talent in every craft that brings content to life.
        </p>
      </section>

      <Section title="Who we are looking for" subtitle="Every role that shapes a great piece of content.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {creatorRoles.map((r) => (
            <div key={r} className="card">
              <p className="font-display text-lg text-white">{r}</p>
              <p className="mt-2 text-sm text-silver/70">
                Collaborate with Star Hindis channels and brands in your language.
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section eyebrow="Register" title="Apply to join the creator network" className="bg-charcoal">
        <div className="mx-auto max-w-2xl">
          <CreatorForm />
        </div>
      </Section>
    </>
  );
}