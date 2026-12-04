import type { Metadata } from 'next';
import { Inter, Playfair_Display } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair', display: 'swap' });

const SITE_URL = 'https://www.starhindis.com';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Star Hindis — Digital Stars of India', template: '%s | Star Hindis' },
  description: 'Star Hindis is a multilingual Indian digital ecosystem — channels, creators, businesses, academy and services. Where every Indian becomes a digital star.',
  keywords: ['Star Hindis', 'Digital Stars of India', 'multilingual Indian channels', 'creator ecosystem India', 'business promotion India', 'digital academy'],
  openGraph: {
    type: 'website', locale: 'en_IN', url: SITE_URL, siteName: 'Star Hindis',
    title: 'Star Hindis — Digital Stars of India',
    description: 'A multilingual Indian digital ecosystem for creators, businesses, learning and services.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Star Hindis' }],
  },
  twitter: { card: 'summary_large_image', title: 'Star Hindis — Digital Stars of India', description: 'Where every Indian becomes a digital star.', images: ['/og-image.png'] },
  robots: { index: true, follow: true },
  alternates: { canonical: SITE_URL },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable}`}>
      <body className="min-h-screen bg-ink font-sans antialiased">{children}</body>
    </html>
  );
}
