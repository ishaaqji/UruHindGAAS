'use client';

import { useState } from 'react';
import { creatorRoles } from '@/lib/data';
import type { LanguageConfig } from '@/lib/languages';

export function LanguageCreatorForm({ lang }: { lang: LanguageConfig }) {
  const c = lang.content;
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('loading');
    setError('');
    const fd = new FormData(e.currentTarget);
    const payload = {
      type: 'creator',
      languageCode: lang.code,
      languageName: lang.name,
      subdomain: lang.subdomain,
      membershipType: 'creator',
      name: fd.get('name'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      extra: fd.get('role'),
      skills: fd.get('skills'),
      preferredLanguage: fd.get('preferredLanguage'),
      portfolio: fd.get('portfolio'),
      experience: fd.get('experience'),
      availability: fd.get('availability'),
      message: fd.get('portfolio'),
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
        <input className="input" name="name" placeholder="Full name" required aria-label="Full name" />
        <input className="input" name="email" type="email" placeholder="Email address" required aria-label="Email address" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <input className="input" name="phone" type="tel" placeholder="Phone / WhatsApp" aria-label="Phone" />
        <select className="input" name="role" required aria-label="Primary role">
          <option value="">Primary role…</option>
          {creatorRoles.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>
      <input className="input" name="portfolio" placeholder="Portfolio / channel link (optional)" aria-label="Portfolio link" />
      <input className="input" name="skills" placeholder="Skills (e.g. editing, design)" aria-label="Skills" />
      <div className="grid gap-4 sm:grid-cols-2">
        <input className="input" name="preferredLanguage" placeholder="Preferred language" aria-label="Preferred language" />
        <input className="input" name="experience" placeholder="Experience (years)" aria-label="Experience" />
      </div>
      <input className="input" name="availability" placeholder="Availability (optional)" aria-label="Availability" />
      <label className="flex items-start gap-2 text-sm text-silver/80">
        <input type="checkbox" name="consent" required className="mt-1" />
        <span>I consent to Star Hindis contacting me about this application.</span>
      </label>
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={status === 'loading'}>
        {status === 'loading' ? 'Submitting…' : c.creatorsCta}
      </button>
      {status === 'success' && <p className="text-sm text-gold" role="status">Application received. We will review and reach out.</p>}
      {status === 'error' && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </form>
  );
}
