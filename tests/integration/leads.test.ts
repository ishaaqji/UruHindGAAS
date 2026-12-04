import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { withContext } from '@gaas/db';
import { leadLimiter } from '../../apps/api/src/services/rate-limit.js';
import { api, startTestServer, type TestContext } from '../harness.js';

interface LeadData {
  received: boolean;
  duplicate: boolean;
}

const BASE_LEAD = {
  type: 'creator',
  name: 'Asha Rao',
  email: 'asha@example.test',
  phone: '+91 98765 43210',
  languageCode: 'te',
  languageName: 'Telugu',
  subdomain: 'te.starhindis.com',
  membershipType: 'creator',
  role: 'Video editor',
  skills: 'editing, colour',
  portfolio: 'https://example.test/portfolio',
  consent: true,
  message: 'I would like to join the Telugu channel.',
};

describe('public lead intake', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await startTestServer();
  });

  after(async () => {
    await ctx.close();
  });

  test('a valid application is persisted with its channel identity', async () => {
    const response = await api(ctx, 'POST', '/v1/public/leads', { body: BASE_LEAD });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    const data = (response.body as { data: LeadData }).data;
    assert.equal(data.received, true);
    assert.equal(data.duplicate, false);

    const { rows } = await ctx.admin.query(
      `select type, name, email, phone, language_code, subdomain, membership_type,
              message, details, consent, source_ip, dedupe_hash
         from leads where email = $1`,
      [BASE_LEAD.email],
    );
    assert.equal(rows.length, 1);
    const row = rows[0]!;
    assert.equal(row.type, 'creator');
    assert.equal(row.name, BASE_LEAD.name);
    assert.equal(row.language_code, 'te');
    assert.equal(row.subdomain, 'te.starhindis.com');
    assert.equal(row.membership_type, 'creator');
    assert.equal(row.consent, true);
    assert.equal(row.details.role, 'Video editor');
    assert.equal(row.details.skills, 'editing, colour');
    assert.match(row.dedupe_hash, /^[0-9a-f]{64}$/);
  });

  test('the response never echoes personal data', async () => {
    const response = await api(ctx, 'POST', '/v1/public/leads', {
      body: { ...BASE_LEAD, email: 'echo@example.test' },
    });
    const text = JSON.stringify(response.body);
    assert.equal(text.includes('echo@example.test'), false);
    assert.equal(text.includes('Asha Rao'), false);
  });

  test('an identical submission the same day is a deduplicated no-op', async () => {
    const first = await api(ctx, 'POST', '/v1/public/leads', {
      body: { ...BASE_LEAD, email: 'dupe@example.test' },
    });
    const second = await api(ctx, 'POST', '/v1/public/leads', {
      body: { ...BASE_LEAD, email: 'dupe@example.test' },
    });

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal((second.body as { data: LeadData }).data.duplicate, true);

    const { rows } = await ctx.admin.query<{ n: number }>(
      'select count(*)::int as n from leads where email = $1',
      ['dupe@example.test'],
    );
    assert.equal(rows[0]!.n, 1);
  });

  test('a non-contact application without consent is rejected and not stored', async () => {
    const response = await api(ctx, 'POST', '/v1/public/leads', {
      body: { ...BASE_LEAD, email: 'noconsent@example.test', consent: false },
    });
    assert.equal(response.status, 400);

    const { rows } = await ctx.admin.query<{ n: number }>(
      'select count(*)::int as n from leads where email = $1',
      ['noconsent@example.test'],
    );
    assert.equal(rows[0]!.n, 0);
  });

  test('malformed fields are rejected before any write', async () => {
    const cases = [
      { ...BASE_LEAD, type: 'unknown' },
      { ...BASE_LEAD, email: 'not-an-email' },
      { ...BASE_LEAD, phone: 'call me' },
      { ...BASE_LEAD, websiteUrl: 'javascript:alert(1)' },
      { ...BASE_LEAD, languageCode: 'telugu' },
    ];

    for (const body of cases) {
      const response = await api(ctx, 'POST', '/v1/public/leads', { body });
      assert.equal(response.status, 400, JSON.stringify(body));
    }

    const { rows } = await ctx.admin.query<{ n: number }>('select count(*)::int as n from leads');
    assert.equal(rows[0]!.n, 3, 'only the three valid leads from earlier tests exist');
  });

  test('the runtime role cannot read leads it has written', async () => {
    await assert.rejects(
      () => withContext(ctx.app, {}, (client) => client.query('select id from leads limit 1')),
      /permission denied/i,
      'gaas_app must be insert-only on leads',
    );
  });
});

describe('public lead rate limit', () => {
  let ctx: TestContext;

  before(async () => {
    // The limiter is process-wide, and the suite above already used this IP.
    leadLimiter.reset();
    ctx = await startTestServer();
  });

  after(async () => {
    await ctx.close();
  });

  test('the 21st submission from one address in the window is throttled', async () => {
    for (let index = 1; index <= 20; index += 1) {
      const response = await api(ctx, 'POST', '/v1/public/leads', {
        body: { ...BASE_LEAD, email: `bulk-${index}@example.test` },
      });
      assert.equal(response.status, 201, `submission ${index}`);
    }

    const throttled = await api(ctx, 'POST', '/v1/public/leads', {
      body: { ...BASE_LEAD, email: 'bulk-21@example.test' },
    });
    assert.equal(throttled.status, 429);
    assert.equal((throttled.body as { error: { code: string } }).error.code, 'rate_limited');
    assert.ok(Number(throttled.headers.get('retry-after')) > 0);
  });
});
