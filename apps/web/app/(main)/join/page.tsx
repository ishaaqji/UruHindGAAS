import { Section } from '@/components/Section';
import { JoinForm } from '@/components/JoinForm';

export const metadata = {
  title: 'Join',
  description: 'Join Star Hindis as a creator, business, professional, student or partner.',
  alternates: { canonical: '/join' },
};

export default function JoinPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">Join Star Hindis</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          There is a place for you here.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          Choose how you want to be part of Digital Stars of India.
        </p>
      </section>

      <Section title="Registration options" subtitle="Select the role that fits you best.">
        <div className="mx-auto max-w-2xl">
          <JoinForm />
        </div>
      </Section>
    </>
  );
}