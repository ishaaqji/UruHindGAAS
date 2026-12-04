'use client';

import { useState } from 'react';
import { languages } from '@/lib/languages';

function langUrl(code: string): string {
  if (typeof window === 'undefined') return `https://${code === 'main' ? 'www' : code}.starhindis.com`;
  const host = window.location.hostname;
  const isLocal =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.includes('freebuff.site') ||
    host.includes('agent37.app') ||
    host.endsWith('.localhost');
  if (isLocal) {
    return `/?lang=${code}`;
  }
  if (code === 'main') return 'https://www.starhindis.com';
  return `https://${code}.starhindis.com`;
}

export function LanguageSelector({ label = 'Select language' }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="btn-ghost !px-4 !py-2 text-xs"
        aria-expanded={open}
      >
        {label} ▾
      </button>
      {open && (
        <div className="absolute z-50 mt-2 max-h-72 w-56 overflow-auto rounded-xl border border-white/15 bg-panel p-2 shadow-card">
          <a href="https://www.starhindis.com" className="block rounded-lg px-3 py-2 text-sm text-silver hover:bg-white/5 hover:text-gold">
            English / Main — Star Hindis
          </a>
          {languages.filter((l) => l.enabled).map((l) => (
            <a
              key={l.code}
              href={langUrl(l.code)}
              className="block rounded-lg px-3 py-2 text-sm text-silver hover:bg-white/5 hover:text-gold"
              dir={l.rtl ? 'rtl' : 'ltr'}
            >
              <span className="font-medium">{l.nativeName}</span>
              <span className="ml-1 text-xs text-silver/50">{l.name}</span>
              <span className="ml-1 text-xs text-gold/60">{l.nativeBrand}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
