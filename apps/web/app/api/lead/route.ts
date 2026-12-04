import { NextResponse } from 'next/server';

/**
 * Same-origin proxy for public applications.
 *
 * The browser never talks to the platform API directly. This route:
 *  - re-validates the small, fixed shape of a lead (defence in depth),
 *  - drops the honeypot without telling the bot,
 *  - forwards the record to POST /v1/public/leads, which owns persistence,
 *  - logs only non-PII routing metadata.
 *
 * There is no cookie or session here, so CSRF cannot elevate anything; the
 * origin check exists to stop other sites from using this endpoint as a free
 * relay.
 */
const ALLOWED_TYPES = new Set(['contact', 'join', 'creator', 'business', 'professional', 'student', 'partner']);

const FIELDS = {
  phone: 40,
  role: 120,
  extra: 120,
  location: 200,
  contactPerson: 120,
  websiteUrl: 300,
  skills: 1000,
  preferredLanguage: 60,
  portfolio: 500,
  experience: 120,
  availability: 200,
  profession: 120,
  educationLevel: 120,
  institution: 200,
  interests: 1000,
  organization: 200,
  partnershipType: 120,
  languageCode: 8,
  languageName: 60,
  subdomain: 80,
  membershipType: 32,
  message: 2000,
} as const;

type FieldKey = keyof typeof FIELDS;

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function POST(req: Request) {
  // Reject a cross-site Origin when the browser sends one. Same-origin
  // fetches from the app carry the exact preview/production host.
  // `Sec-Fetch-Site` is set by the browser and describes the initiating
  // context, so it survives proxies that rewrite Host/x-forwarded-host.
  const fetchSite = req.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const origin = req.headers.get('origin');
  if (!fetchSite && origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      return NextResponse.json({ ok: false, error: 'Invalid origin' }, { status: 403 });
    }
    // Behind a proxy the browser-facing host arrives in x-forwarded-host,
    // while `host` can be the internal upstream. Accept either, but nothing
    // else, so a foreign Origin is still refused.
    const forwardedHost = req.headers.get('x-forwarded-host') ?? '';
    const allowedHosts = [req.headers.get('host') ?? '', ...forwardedHost.split(',')]
      .map((value) => value.trim())
      .filter(Boolean);
    if (!allowedHosts.includes(originHost)) {
      console.error(
        JSON.stringify({ event: 'lead.origin_rejected', originHost, host: req.headers.get('host'), forwardedHost }),
      );
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  // Honeypot: a filled hidden field means a bot. Answer as if accepted.
  if (text(body.website, 100)) {
    return NextResponse.json({ ok: true, received: true });
  }

  const type = text(body.type, 32);
  if (!ALLOWED_TYPES.has(type)) {
    return NextResponse.json({ ok: false, error: 'Invalid type' }, { status: 400 });
  }

  const name = text(body.name, 120);
  const email = text(body.email, 254).toLowerCase();
  const consent = body.consent === true;

  if (!name || !email) {
    return NextResponse.json({ ok: false, error: 'Name and email are required' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: 'Invalid email' }, { status: 400 });
  }
  if (type !== 'contact' && !consent) {
    return NextResponse.json({ ok: false, error: 'Consent is required' }, { status: 400 });
  }

  const payload: Record<string, unknown> = { type, name, email, consent };
  for (const key of Object.keys(FIELDS) as FieldKey[]) {
    const value = text(body[key], FIELDS[key]);
    if (value) payload[key] = value;
  }
  if (typeof body.phone === 'string' && body.phone.trim() && !/^[+\d\s()-]{6,20}$/.test(body.phone.trim())) {
    return NextResponse.json({ ok: false, error: 'Invalid phone' }, { status: 400 });
  }
  if (typeof body.websiteUrl === 'string' && body.websiteUrl.trim()) {
    try {
      const parsed = new URL(body.websiteUrl.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
    } catch {
      return NextResponse.json({ ok: false, error: 'Invalid URL' }, { status: 400 });
    }
  }

  const base = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
  let upstream: Response;
  try {
    upstream = await fetch(`${base}/v1/public/leads`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': req.headers.get('x-forwarded-for') ?? '',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(7000),
      cache: 'no-store',
    });
  } catch {
    console.error(JSON.stringify({ event: 'lead.upstream_unavailable', type }));
    return NextResponse.json(
      { ok: false, error: 'Submissions are temporarily unavailable. Please try again shortly.' },
      { status: 503 },
    );
  }

  if (!upstream.ok) {
    const status = upstream.status === 429 ? 429 : upstream.status >= 500 ? 503 : 400;
    console.error(JSON.stringify({ event: 'lead.upstream_rejected', type, status: upstream.status }));
    return NextResponse.json(
      {
        ok: false,
        error:
          status === 429
            ? 'Too many submissions. Please try again later.'
            : 'We could not accept this submission. Please check your details and try again.',
      },
      { status },
    );
  }

  return NextResponse.json({ ok: true, received: true }, { status: 200 });
}
