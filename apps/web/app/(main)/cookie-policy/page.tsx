
export const metadata = {
  title: 'Cookie Policy',
  description: 'Star Hindis cookie policy.',
  alternates: { canonical: '/cookie-policy' },
};

const sections = [
  ['What are cookies', 'Cookies are small text files stored on your device when you visit a website.'],
  ['Essential cookies', 'We use essential cookies required for the site to function, such as navigation and form submission.'],
  ['Optional cookies', 'With your consent we may use analytics cookies to understand how visitors use the site.'],
  ['Managing cookies', 'You can control or delete cookies through your browser settings. Disabling essential cookies may affect site functionality.'],
  ['Contact', 'Questions about cookies: use the Contact page.'],
];

export default function CookiePolicyPage() {
  return (
    <section className="container-x py-16 sm:py-20">
      <p className="eyebrow">Legal</p>
      <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">Cookie Policy</h1>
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