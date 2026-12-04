'use client';

import { useState } from 'react';
import { businessTypes } from '@/lib/data';
import type { LanguageConfig } from '@/lib/languages';

export function LanguageBusinessForm({ lang }: { lang: LanguageConfig }) {
  const c = lang.content;
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('loading');
    setError('');
    const fd = new FormData(e.currentTarget);
    const payload = {
      type: 'business',
      languageCode: lang.code,
      languageName: lang.name,
      subdomain: lang.subdomain,
      membershipType: 'business',
      name: fd.get('businessName'),
      contactPerson: fd.get('contactPerson'),
      email: fd.get('email'),
      phone: fd.get('mobile'),
      location: fd.get('location'),
      extra: `${fd.get('businessType')} | Contact: ${fd.get('contactPerson')}`,
      websiteUrl: fd.get('websiteSocial'),
      message: fd.get('description'),
      consent: fd.get('consent') === 'on',
      website: fd.get('website'),
    };
    try {
      const res = await fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Submission failed');
      setStatus('success');
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="hidden" aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <input className="input" name="businessName" placeholder="Business name" required aria-label="Business name" />
        <input className="input" name="contactPerson" placeholder="Contact person" required aria-label="Contact person" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <input className="input" name="mobile" type="tel" placeholder="Mobile" aria-label="Mobile" />
        <input className="input" name="email" type="email" placeholder="Email" required aria-label="Email" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <input className="input" name="location" placeholder="Location" aria-label="Location" />
        <select className="input" name="businessType" required aria-label="Business category">
          <option value="">Business category…</option>
          {businessTypes.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </div>
      <input className="input" name="websiteSocial" placeholder="Website / social URL (optional)" aria-label="Website or social URL" />
      <textarea className="input min-h-[120px]" name="description" placeholder="Business description" aria-label="Business description" />
      <label className="flex items-start gap-2 text-sm text-silver/80">
        <input type="checkbox" name="consent" required className="mt-1" />
        <span>I consent to Star Hindis contacting me about this registration.</span>
      </label>
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={status === 'loading'}>
        {status === 'loading' ? 'Submitting…' : c.businessCta}
      </button>
      {status === 'success' && <p className="text-sm text-gold" role="status">Registration received. We will be in touch.</p>}
      {status === 'error' && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </form>
  );
}
