'use client';

import { useState } from 'react';
import { creatorRoles } from '@/lib/data';

export function CreatorForm() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('loading');
    setError('');
    const fd = new FormData(e.currentTarget);
    const payload = {
      type: 'creator',
      name: fd.get('name'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      extra: fd.get('role'),
      message: fd.get('portfolio'),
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
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={status === 'loading'}>
        {status === 'loading' ? 'Submitting…' : 'Become a creator'}
      </button>
      {status === 'success' && <p className="text-sm text-gold" role="status">Application received. We will review and reach out.</p>}
      {status === 'error' && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </form>
  );
}