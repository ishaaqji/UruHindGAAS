import { Section } from '@/components/Section';
import { ContactForm } from '@/components/ContactForm';

export const metadata = {
  title: 'Contact',
  description: 'Contact Star Hindis — questions, partnerships and support.',
  alternates: { canonical: '/contact' },
};

export default function ContactPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">Contact</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          Get in touch.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          Questions, partnerships or support — we are here to help.
        </p>
      </section>

      <Section>
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl text-white">Reach us</h2>
            <div className="mt-4 space-y-2 text-sm text-silver/80">
              <p>
                Website:{' '}
                <a href="https://www.starhindis.com" className="text-gold hover:underline">
                  https://www.starhindis.com
                </a>
              </p>
              <p>
                Secondary:{' '}
                <a href="https://www.starhindis.in" className="text-gold hover:underline">
                  https://www.starhindis.in
                </a>
              </p>
            </div>
            <p className="mt-6 text-sm text-silver/70">
              We respond to genuine enquiries. Please include enough detail for us to help.
            </p>
            <div className="mt-6">
              <h3 className="text-sm font-semibold text-white">Official channels</h3>
              <ul className="mt-2 space-y-1 text-sm text-silver/80">
                <li><a href="https://www.starhindis.com" className="hover:text-gold">https://www.starhindis.com</a></li>
                <li><a href="https://www.starhindis.in" className="hover:text-gold">https://www.starhindis.in</a></li>
              </ul>
              <p className="mt-3 text-xs text-silver/60">
                Verified social profiles will be listed here as they are confirmed.
              </p>
            </div>
          </div>
          <div>
            <ContactForm />
          </div>
        </div>
      </Section>
    </>
  );
}