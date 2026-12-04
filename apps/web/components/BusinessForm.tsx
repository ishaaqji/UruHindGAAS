'use client';

import { useState } from 'react';
import { businessTypes } from '@/lib/data';

export function BusinessForm() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('loading');
    setError('');
    const fd = new FormData(e.currentTarget);
    const payload = {
      type: 'business',
      name: fd.get('businessName'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      extra: fd.get('businessType'),
      message: fd.get('details'),
      website: fd.get('website'),
    };
    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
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
        <input className="input" name="email" type="email" placeholder="Business email" required aria-label="Business email" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <input className="input" name="phone" type="tel" placeholder="Phone / WhatsApp" aria-label="Phone" />
        <select className="input" name="businessType" required aria-label="Business type">
          <option value="">Business type…</option>
          {businessTypes.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </div>
      <textarea className="input min-h-[120px]" name="details" placeholder="Tell us about your business (optional)" aria-label="Details" />
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={status === 'loading'}>
        {status === 'loading' ? 'Submitting…' : 'Register business'}
      </button>
      {status === 'success' && <p className="text-sm text-gold" role="status">Registration received. We will be in touch.</p>}
      {status === 'error' && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </form>
  );
}