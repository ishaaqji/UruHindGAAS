'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';

const nav = [
  { href: '/channels', label: 'Channels' },
  { href: '/creators', label: 'Creators' },
  { href: '/businesses', label: 'Businesses' },
  { href: '/academy', label: 'Academy' },
  { href: '/services', label: 'Services' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-black/80 backdrop-blur-md">
      <div className="container-x flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2" aria-label="Star Hindis home">
          <BrandLogo size={36} />
        </Link>

        <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="text-sm text-silver transition hover:text-gold"
            >
              {n.label}
            </Link>
          ))}
          <Link href="/join" className="btn-primary !px-5 !py-2">
            Join
          </Link>
        </nav>

        <button
          type="button"
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-white"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label="Toggle navigation"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">Menu</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            {open ? (
              <path d="M6 6l12 12M6 18L18 6" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>
      </div>

      {open && (
        <div id="mobile-nav" className="lg:hidden border-t border-white/10 bg-black">
          <nav className="container-x flex flex-col gap-1 py-4" aria-label="Mobile">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-silver transition hover:bg-white/5 hover:text-gold"
              >
                {n.label}
              </Link>
            ))}
            <Link
              href="/join"
              onClick={() => setOpen(false)}
              className="mt-2 btn-primary w-full"
            >
              Join Star Hindis
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}