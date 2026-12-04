
export const metadata = {
  title: 'Disclaimer',
  description: 'Star Hindis disclaimer.',
  alternates: { canonical: '/disclaimer' },
};

const sections = [
  ['General information', 'The information on this website is provided for general informational purposes only. It is not professional, legal or financial advice.'],
  ['No guarantees', 'Star Hindis does not guarantee income, views, partnerships, employment or any specific result. Outcomes depend on individual effort, market conditions and other factors.'],
  ['External links', 'This site may link to third-party websites. We are not responsible for their content or practices.'],
  ['Accuracy', 'We aim to keep information accurate and up to date, but we make no warranties about completeness or accuracy.'],
];

export default function DisclaimerPage() {
  return (
    <section className="container-x py-16 sm:py-20">
      <p className="eyebrow">Legal</p>
      <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">Disclaimer</h1>
      <p className="mt-2 text-sm text-silver/60">Last updated: December 2026</p>
      <div className="mt-10 max-w-3xl space-y-8">
        {sections.map(([t, b]) => (
          <div key={t}>
            <h2 className="font-display text-xl text-white">{t}</h2>
            <p className="mt-2 text-silver/80">{b}</p>
          </div>
        ))}
      </div>
    </section>
  );
}