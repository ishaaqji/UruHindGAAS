import { Section } from '@/components/Section';
import { services } from '@/lib/data';

export const metadata = {
  title: 'Services',
  description: 'Star Hindis digital services — marketing, video, content, translation, voice-over and more.',
  alternates: { canonical: '/services' },
};

export default function ServicesPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">Services</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          Professional digital services.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          Everything your brand needs to be seen, heard and remembered — delivered by the Star
          Hindis network.
        </p>
      </section>
      <Section>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <div key={s.title} className="card">
              <h3 className="font-display text-lg text-white">{s.title}</h3>
              <p className="mt-2 text-sm text-silver/70">{s.desc}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section className="bg-charcoal">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl text-white">Need a custom package?</h2>
          <p className="mt-3 text-silver/80">Tell us what you need and we will design it.</p>
          <div className="mt-6">
            <a href="/contact" className="btn-primary">Contact us</a>
          </div>
        </div>
      </Section>
    </>
  );
}