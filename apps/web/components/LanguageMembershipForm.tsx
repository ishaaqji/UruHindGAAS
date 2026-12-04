'use client';

import { useState } from 'react';
import type { LanguageConfig } from '@/lib/languages';

const LABELS: Record<string, string> = {
  professional: 'Professional',
  student: 'Student',
  partner: 'Partner',
};

export function LanguageMembershipForm({ lang, type }: { lang: LanguageConfig; type: 'professional' | 'student' | 'partner' }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('loading');
    setError('');
    const fd = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = {
      type,
      languageCode: lang.code,
      languageName: lang.name,
      subdomain: lang.subdomain,
      membershipType: type,
      name: fd.get('name'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      location: fd.get('location'),
      consent: fd.get('consent') === 'on',
      website: fd.get('website'),
    };
    if (type === 'professional') {
      payload.profession = fd.get('profession');
      payload.experience = fd.get('experience');
      payload.portfolio = fd.get('portfolio');
      payload.message = fd.get('details');
    } else if (type === 'student') {
      payload.educationLevel = fd.get('educationLevel');
      payload.institution = fd.get('institution');
      payload.interests = fd.get('interests');
      payload.message = fd.get('details');
    } else {
      payload.organization = fd.get('organization');
      payload.partnershipType = fd.get('partnershipType');
      payload.websiteUrl = fd.get('websiteUrl');
      payload.message = fd.get('details');
    }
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
        <input className="input" name="location" placeholder="Location" aria-label="Location" />
      </div>

      {type === 'professional' && (
        <>
          <input className="input" name="profession" placeholder="Profession" aria-label="Profession" />
          <div className="grid gap-4 sm:grid-cols-2">
            <input className="input" name="experience" placeholder="Experience" aria-label="Experience" />
            <input className="input" name="portfolio" placeholder="Portfolio link (optional)" aria-label="Portfolio" />
          </div>
        </>
      )}
      {type === 'student' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <input className="input" name="educationLevel" placeholder="Education level" aria-label="Education level" />
            <input className="input" name="institution" placeholder="Institution" aria-label="Institution" />
          </div>
          <input className="input" name="interests" placeholder="Skills / interests" aria-label="Interests" />
        </>
      )}
      {type === 'partner' && (
        <>
          <input className="input" name="organization" placeholder="Organization" aria-label="Organization" />
          <input className="input" name="partnershipType" placeholder="Partnership type" aria-label="Partnership type" />
          <input className="input" name="websiteUrl" placeholder="Website URL (optional)" aria-label="Website URL" />
        </>
      )}

      <textarea className="input min-h-[120px]" name="details" placeholder="Tell us more" aria-label="Details" />
      <label className="flex items-start gap-2 text-sm text-silver/80">
        <input type="checkbox" name="consent" required className="mt-1" />
        <span>I consent to Star Hindis contacting me about this application.</span>
      </label>
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={status === 'loading'}>
        {status === 'loading' ? 'Submitting…' : `Join as ${LABELS[type]}`}
      </button>
      {status === 'success' && <p className="text-sm text-gold" role="status">Application received. We will be in touch.</p>}
      {status === 'error' && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </form>
  );
}
