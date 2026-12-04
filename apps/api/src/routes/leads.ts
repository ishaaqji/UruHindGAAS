import { createHash } from 'node:crypto';
import {
  HttpError,
  optionalString,
  requireEmail,
  requireObject,
  requireOneOf,
  requireString,
} from '@gaas/shared';
import { sendOk } from '../http/respond.js';
import type { Route } from '../http/router.js';
import { leadLimiter } from '../services/rate-limit.js';

/**
 * Public lead intake for the multilingual Star Hindis site.
 *
 * This endpoint is unauthenticated by design (it is a website contact /
 * application form), so it is deliberately narrow:
 *  - a strict allowlist of application types,
 *  - bounded, sanitised fields,
 *  - a per-IP fixed-window limit,
 *  - insert-only database access (see migration 0004_public_leads).
 *
 * It never returns stored rows and never echoes PII back to the caller.
 */
export const LEAD_TYPES = ['contact', 'join', 'creator', 'business', 'professional', 'student', 'partner'] as const;

/** Extra per-type fields kept in one bounded JSONB column. */
const DETAIL_FIELDS = {
  role: 120,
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
} as const;

type DetailKey = keyof typeof DETAIL_FIELDS;

const PHONE_RE = /^[+\d\s()-]{6,20}$/;
const CODE_RE = /^[a-z]{2}$/;
const HOST_RE = /^[a-z0-9](?:[a-z0-9.-]{0,78}[a-z0-9])$/;

export const leadRoutes: Route[] = [
  {
    method: 'POST',
    path: '/v1/public/leads',
    auth: 'public',
    handler: async (ctx) => {
      // `ctx.ip` is resolved with trusted-proxy rules (see http/client-ip.ts):
      // the forwarding header only counts when the peer is our own proxy, so a
      // direct caller cannot choose a fresh bucket by spoofing it.
      const clientIp = ctx.ip ?? 'unknown';
      const limited = leadLimiter.check(clientIp);
      if (!limited.allowed) {
        throw new HttpError(429, 'rate_limited', 'too many submissions; please try again later', {
          headers: { 'retry-after': String(limited.retryAfterSeconds) },
        });
      }

      const body = requireObject(ctx.body);
      const type = requireOneOf(body.type, 'type', LEAD_TYPES);
      const name = requireString(body.name, 'name', { max: 120 });
      const email = requireEmail(body.email);
      const message = optionalString(body.message, 'message', 2000);
      const phone = optionalString(body.phone, 'phone', 40);
      const location = optionalString(body.location, 'location', 200);
      const contactPerson = optionalString(body.contactPerson, 'contactPerson', 120);
      const websiteUrl = optionalString(body.websiteUrl, 'websiteUrl', 300);
      const languageCode = optionalString(body.languageCode, 'languageCode', 8);
      const languageName = optionalString(body.languageName, 'languageName', 60);
      const subdomain = optionalString(body.subdomain, 'subdomain', 80);
      const membershipType = optionalString(body.membershipType, 'membershipType', 32);
      const consent = body.consent === true;

      if (type !== 'contact' && !consent) {
        throw new HttpError(400, 'invalid_request', 'consent is required for this application');
      }
      if (phone && !PHONE_RE.test(phone)) {
        throw new HttpError(400, 'invalid_request', 'phone must be a valid phone number');
      }
      if (languageCode && !CODE_RE.test(languageCode)) {
        throw new HttpError(400, 'invalid_request', 'languageCode must be a two-letter code');
      }
      if (subdomain && !HOST_RE.test(subdomain)) {
        throw new HttpError(400, 'invalid_request', 'subdomain is not valid');
      }
      if (websiteUrl) {
        let parsed: URL;
        try {
          parsed = new URL(websiteUrl);
        } catch {
          throw new HttpError(400, 'invalid_request', 'websiteUrl must be a valid URL');
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new HttpError(400, 'invalid_request', 'websiteUrl must be http or https');
        }
      }

      const details: Partial<Record<DetailKey, string>> = {};
      for (const key of Object.keys(DETAIL_FIELDS) as DetailKey[]) {
        const value = optionalString(body[key], key, DETAIL_FIELDS[key]);
        if (value) details[key] = value;
      }
      // Older forms send the creator role as `extra` and the business category
      // inside `extra`; accept `extra` as the role only when role is absent.
      if (!details.role) {
        const extra = optionalString(body.extra, 'extra', 120);
        if (extra) details.role = extra;
      }

      const dedupeHash = createHash('sha256')
        .update(
          [
            type,
            languageCode ?? '',
            email.toLowerCase(),
            name,
            message ?? '',
            JSON.stringify(details),
          ].join('\u0000'),
          'utf8',
        )
        .digest('hex');

      // No RETURNING: the runtime role deliberately has no SELECT on the
      // personal columns. `rowCount` is enough to detect a deduplicated no-op.
      const result = await ctx.pool.query(
        `insert into public.leads
           (type, language_code, language_name, subdomain, membership_type,
            name, email, phone, location, contact_person, website_url,
            message, details, consent, source_ip, user_agent, dedupe_hash)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
                 $13::jsonb, $14, $15::inet, $16, $17)
         on conflict (dedupe_hash, dedupe_bucket) do nothing`,
        [
          type,
          languageCode,
          languageName,
          subdomain,
          membershipType,
          name,
          email,
          phone,
          location,
          contactPerson,
          websiteUrl,
          message,
          JSON.stringify(details),
          consent,
          ctx.ip,
          ctx.userAgent,
          dedupeHash,
        ],
      );

      // Structured logging only: no name, email, phone or message body.
      ctx.logger.info('lead.received', {
        requestId: ctx.requestId,
        type,
        languageCode,
        duplicate: result.rowCount === 0,
      });

      sendOk(ctx.res, { received: true, duplicate: result.rowCount === 0 }, 201);
    },
  },
];
