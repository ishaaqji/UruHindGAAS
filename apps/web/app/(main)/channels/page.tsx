import { Section } from '@/components/Section';
import { ChannelGrid } from '@/components/ChannelGrid';
import { channels } from '@/lib/data';

export const metadata = {
  title: 'Channels',
  description: 'Star Hindis multilingual channels in 21 languages — Hindi, Urdu, Telugu, Tamil and more.',
  alternates: { canonical: '/channels' },
};

export default function ChannelsPage() {
  return (
    <>
      <section className="container-x py-16 sm:py-20">
        <p className="eyebrow">Channels</p>
        <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">
          Star Hindis in every language.
        </h1>
        <p className="mt-4 max-w-2xl text-silver/80">
          {channels.length} channels, one brand. Each channel carries the Star Hindis name in its
          own script — built for local audiences, connected to a global ecosystem.
        </p>
      </section>
      <Section>
        <ChannelGrid />
      </Section>
    </>
  );
}