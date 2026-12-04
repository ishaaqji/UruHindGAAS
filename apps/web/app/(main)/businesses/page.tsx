import { Section } from '@/components/Section';
import { BusinessForm } from '@/components/BusinessForm';
import { businessTypes } from '@/lib/data';

export const metadata = {
  title: 'Businesses',
  description: 'Register and promote your business with Star Hindis — manufacturers to local businesses.',
  alternates: { canonical: '/businesses' },
};

export default function BusinessesPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">Businesses</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          Grow your business with Star Hindis.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          Register your business and reach audiences across languages through Star Hindis
          channels, services and promotion network.
        </p>
      </section>

      <Section title="Who can register" subtitle="From manufacturers to local shops — all are welcome.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {businessTypes.map((b) => (
            <div key={b} className="rounded-xl border border-white/10 bg-panel px-4 py-3 text-center text-sm text-silver transition hover:border-gold/40 hover:text-gold">
              {b}
            </div>
          ))}
        </div>
      </Section>

      <Section eyebrow="Register" title="Register your business" className="bg-charcoal">
        <div className="mx-auto max-w-2xl">
          <BusinessForm />
        </div>
      </Section>
    </>
  );
}