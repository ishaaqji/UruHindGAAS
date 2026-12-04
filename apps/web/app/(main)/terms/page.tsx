
export const metadata = {
  title: 'Terms & Conditions',
  description: 'Star Hindis terms and conditions.',
  alternates: { canonical: '/terms' },
};

const sections = [
  ['Acceptance', 'By using this website you agree to these terms. If you do not agree, please do not use the site.'],
  ['Use of the site', 'You may use the site for lawful purposes. You must not misuse it, attempt to gain unauthorised access, or interfere with its operation.'],
  ['Content and intellectual property', 'All content on this site, including the Star Hindis name, logo and design, is protected. You may not reproduce it without permission.'],
  ['Registrations', 'Information submitted through our forms must be accurate. We reserve the right to decline or remove registrations.'],
  ['No guarantees', 'Star Hindis does not guarantee specific views, income, partnerships or outcomes. Opportunities depend on many factors.'],
  ['Limitation of liability', 'To the fullest extent permitted by law, Star Hindis is not liable for indirect or consequential losses arising from use of the site.'],
  ['Changes', 'We may update these terms from time to time. Continued use constitutes acceptance of the updated terms.'],
  ['Contact', 'Questions about these terms: use the Contact page.'],
];

export default function TermsPage() {
  return (
    <section className="container-x py-16 sm:py-20">
      <p className="eyebrow">Legal</p>
      <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">Terms &amp; Conditions</h1>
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