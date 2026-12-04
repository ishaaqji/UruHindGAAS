
export const metadata = {
  title: 'Privacy Policy',
  description: 'Star Hindis privacy policy.',
  alternates: { canonical: '/privacy' },
};

const sections = [
  ['Information we collect', 'We collect information you provide directly — such as name, email, phone number and any details you share through our forms — along with basic technical information needed to operate the website.'],
  ['How we use information', 'We use your information to respond to enquiries, process registrations, improve our services and communicate with you. We do not sell your personal information.'],
  ['Cookies', 'We use essential cookies to keep the site working. Optional analytics cookies are used only with your consent. See our Cookie Policy for details.'],
  ['Data sharing', 'We may share information with service providers who help us operate the platform, under appropriate confidentiality terms. We may also disclose information where required by law.'],
  ['Your rights', 'You may request access, correction or deletion of your personal information by contacting us.'],
  ['Contact', 'For privacy questions, contact us via the Contact page.'],
];

export default function PrivacyPage() {
  return (
    <section className="container-x py-16 sm:py-20">
      <p className="eyebrow">Legal</p>
      <h1 className="mt-3 font-display text-4xl text-white sm:text-5xl">Privacy Policy</h1>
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