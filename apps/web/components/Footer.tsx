import Link from 'next/link';
import { BrandLogo } from '@/components/BrandLogo';

const channels = [
  'Hindi', 'Urdu', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Bengali', 'Marathi',
  'Punjabi', 'Gujarati', 'Odia', 'Assamese', 'Arabic', 'French', 'German', 'Spanish',
  'Portuguese', 'Russian', 'Chinese', 'Japanese', 'Turkish',
];

export function Footer() {
  return (
    <footer className="mt-24 border-t border-white/10 bg-charcoal">
      <div className="container-x py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <BrandLogo size={32} />
            <p className="mt-3 text-sm text-silver">Digital Stars of India</p>
            <p className="mt-1 text-sm text-silver/70">Where every Indian becomes a digital star.</p>
            <div className="mt-5 space-y-1 text-sm text-silver/80">
              <a href="https://www.starhindis.com" className="block hover:text-gold">
                https://www.starhindis.com
              </a>
              <a href="https://www.starhindis.in" className="block hover:text-gold">
                https://www.starhindis.in
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Platform</h3>
            <ul className="mt-4 space-y-2 text-sm text-silver">
              {['Channels', 'Creators', 'Businesses', 'Academy', 'Services', 'About'].map((l) => (
                <li key={l}>
                  <Link href={`/${l.toLowerCase()}`} className="hover:text-gold">
                    {l}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Join</h3>
            <ul className="mt-4 space-y-2 text-sm text-silver">
              <li><Link href="/join" className="hover:text-gold">Become a creator</Link></li>
              <li><Link href="/join" className="hover:text-gold">Register a business</Link></li>
              <li><Link href="/join" className="hover:text-gold">Partner with us</Link></li>
              <li><Link href="/contact" className="hover:text-gold">Contact</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Channels</h3>
            <p className="mt-4 text-xs leading-relaxed text-silver/70">
              {channels.join(' · ')}
            </p>
          </div>
        </div>

        <div className="gold-divider mt-12" />

        <div className="mt-6 flex flex-col items-start justify-between gap-4 text-xs text-silver/60 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Star Hindis. All rights reserved.</p>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy" className="hover:text-gold">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-gold">Terms &amp; Conditions</Link>
            <Link href="/disclaimer" className="hover:text-gold">Disclaimer</Link>
            <Link href="/cookie-policy" className="hover:text-gold">Cookie Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}