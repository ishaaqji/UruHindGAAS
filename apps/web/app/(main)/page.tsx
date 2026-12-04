import Link from 'next/link';
import { Section } from '@/components/Section';
import { ChannelGrid } from '@/components/ChannelGrid';
import { creatorRoles, businessTypes, services, academyTopics } from '@/lib/data';

export const metadata = {
  title: 'Home',
  description: 'Star Hindis — Digital Stars of India. A multilingual Indian digital ecosystem for channels, creators, businesses, learning and services.',
  alternates: { canonical: '/' },
};

export default function HomePage() {
  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-hero-radial" aria-hidden="true" />
        <div className="container-x relative flex min-h-[88vh] flex-col items-center justify-center py-24 text-center">
          <p className="eyebrow">Digital Stars of India</p>
          <h1 className="mt-5 font-display text-5xl leading-tight text-white sm:text-6xl lg:text-7xl">
            Star <span className="text-gold">Hindis</span>
          </h1>
          <p className="mt-3 font-display text-2xl text-silver sm:text-3xl">
            Where Every Indian Becomes a Digital Star.
          </p>
          <p className="mx-auto mt-6 max-w-2xl text-base text-silver/80 sm:text-lg">
            A multilingual Indian digital ecosystem — channels in 21 languages, a growing creator
            community, a business promotion network, a learning academy and professional digital
            services. Built for Bharat, open to the world.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/join" className="btn-primary">Join Star Hindis</Link>
            <Link href="/channels" className="btn-ghost">Explore channels</Link>
          </div>
          <div className="gold-divider mt-16 w-full max-w-3xl" />
        </div>
      </section>

      {/* CHANNELS */}
      <Section
        eyebrow="Channels"
        title="One brand. Twenty-one languages."
        subtitle="Star Hindis speaks to India and the world — in every voice, in every script."
      >
        <ChannelGrid />
        <div className="mt-10 text-center">
          <Link href="/channels" className="btn-ghost">View all channels</Link>
        </div>
      </Section>

      {/* CREATORS */}
      <Section
        eyebrow="Creators"
        title="A home for every creator."
        subtitle="From video to voice, script to design — Star Hindis is built for the people who make content."
        className="bg-charcoal"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {creatorRoles.map((r) => (
            <div key={r} className="card">
              <p className="font-display text-lg text-white">{r}</p>
              <p className="mt-2 text-sm text-silver/70">
                Build, publish and grow with Star Hindis in your language.
              </p>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link href="/creators" className="btn-primary">Become a Star Hindis creator</Link>
        </div>
      </Section>

      {/* BUSINESSES */}
      <Section
        eyebrow="Businesses"
        title="Grow your business with Star Hindis."
        subtitle="Registration and promotion for manufacturers, traders, service providers and startups."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {businessTypes.map((b) => (
            <div key={b} className="rounded-xl border border-white/10 bg-panel px-4 py-3 text-center text-sm text-silver transition hover:border-gold/40 hover:text-gold">
              {b}
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link href="/businesses" className="btn-ghost">Register your business</Link>
        </div>
      </Section>

      {/* ACADEMY */}
      <Section
        eyebrow="Academy"
        title="Learn. Create. Grow."
        subtitle="Digital skills for creators, professionals and businesses."
        className="bg-charcoal"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {academyTopics.map((t) => (
            <div key={t.title} className="card">
              <h3 className="font-display text-lg text-white">{t.title}</h3>
              <p className="mt-2 text-sm text-silver/70">{t.desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link href="/academy" className="btn-ghost">Explore the academy</Link>
        </div>
      </Section>

      {/* SERVICES */}
      <Section
        eyebrow="Services"
        title="Professional digital services."
        subtitle="From content to campaigns — everything your brand needs."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <div key={s.title} className="card">
              <h3 className="font-display text-lg text-white">{s.title}</h3>
              <p className="mt-2 text-sm text-silver/70">{s.desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link href="/services" className="btn-ghost">View all services</Link>
        </div>
      </Section>

      {/* JOIN CTA */}
      <section className="relative overflow-hidden border-y border-white/10 bg-charcoal">
        <div className="absolute inset-0 bg-hero-radial opacity-60" aria-hidden="true" />
        <div className="container-x relative py-20 text-center">
          <p className="eyebrow">Join Star Hindis</p>
          <h2 className="mt-3 font-display text-4xl text-white sm:text-5xl">
            Become a part of Digital Stars of India.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-silver/80">
            Creator, business, professional, student or partner — there is a place for you.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/join" className="btn-primary">Join now</Link>
            <Link href="/contact" className="btn-ghost">Talk to us</Link>
          </div>
        </div>
      </section>

      {/* ABOUT SNIPPET */}
      <Section
        eyebrow="About"
        title="A multilingual digital ecosystem for India."
        subtitle="Star Hindis connects creators, businesses and audiences across languages — without borders, without gatekeepers."
      >
        <div className="mx-auto max-w-3xl text-center">
          <Link href="/about" className="btn-ghost">Read our vision</Link>
        </div>
      </Section>
    </>
  );
}