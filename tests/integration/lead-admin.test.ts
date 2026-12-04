import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { api, expectData, startTestServer, tokenFor, type TestContext } from '../harness.js';

interface LeadRow {
  id: string;
  type: string;
  status: string;
  language_code: string | null;
  name: string;
  email: string;
  assigned_to: string | null;
  follow_up_at: string | null;
  follow_up_note: string | null;
  last_contacted_at: string | null;
}

interface ListBody {
  leads: LeadRow[];
  pagination: { limit: number; offset: number; total: number; hasMore: boolean };
}

interface DetailBody {
  lead: LeadRow;
  notes: Array<{ id: string; body: string; author_user_id: string | null; created_at: string }>;
}

describe('lead administration', () => {
  let ctx: TestContext;
  let ownerToken: string;
  let viewerToken: string;
  let orgId: string;
  let ownerUserId: string;
  let contactId: string;
  let creatorId: string;
  let businessId: string;

  const PASSWORD = 'LeadOps2026pass';

  async function seedLead(input: {
    type: string;
    name: string;
    email: string;
    status?: string;
    language?: string;
    message?: string;
    organization?: string;
  }): Promise<string> {
    const id = randomUUID();
    await ctx.admin.query(
      `insert into public.leads
         (id, type, status, language_code, name, email, message, details, consent, dedupe_hash)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, true, $9)`,
      [
        id,
        input.type,
        input.status ?? 'new',
        input.language ?? 'en',
        input.name,
        input.email,
        input.message ?? null,
        JSON.stringify(input.organization ? { organization: input.organization } : {}),
        randomUUID(),
      ],
    );
    return id;
  }

  before(async () => {
    ctx = await startTestServer();
    const slug = `lead-ops-${randomUUID().slice(0, 8)}`;
    const signup = await api(ctx, 'POST', '/v1/auth/signup', {
      body: {
        organizationName: 'Lead Operations',
        slug,
        email: `owner@${slug}.test`,
        password: PASSWORD,
        fullName: 'Owner',
      },
    });
    const data = expectData<{
      token: string;
      organization: { id: string };
      user: { id: string };
    }>(signup);
    ownerToken = data.token;
    orgId = data.organization.id;
    ownerUserId = data.user.id;

    viewerToken = await tokenFor(ctx, orgId, `viewer@${slug}.test`, PASSWORD, 'viewer');

    contactId = await seedLead({
      type: 'contact',
      name: 'Asha Verma',
      email: 'asha@example.com',
      message: 'Please call me about the academy.',
    });
    creatorId = await seedLead({
      type: 'creator',
      name: 'Bilal Khan',
      email: 'bilal@example.com',
      status: 'reviewing',
      language: 'hi',
    });
    businessId = await seedLead({
      type: 'business',
      name: 'Chitra Rao',
      email: 'chitra@example.com',
      organization: 'Acme Textiles',
      language: 'ta',
    });
  });

  after(async () => {
    await ctx.close();
  });

  test('the public runtime role remains insert-only on leads', async () => {
    await assert.rejects(
      () => ctx.app.query('select id, email from public.leads'),
      (error: { code?: string }) => error.code === '42501',
      'the app role must not be able to read applicant PII',
    );
    await assert.rejects(
      () => ctx.app.query("update public.leads set status = 'closed'"),
      (error: { code?: string }) => error.code === '42501',
      'the app role must not be able to update leads',
    );
  });

  test('lead access requires a session and the lead permission', async () => {
    const anonymous = await api(ctx, 'GET', '/v1/leads');
    assert.equal(anonymous.status, 401);

    const viewer = await api(ctx, 'GET', '/v1/leads', { token: viewerToken });
    assert.equal(viewer.status, 403);
    assert.equal((viewer.body as { error?: { code?: string } }).error?.code, 'insufficient_permission');
  });

  test('listing is paginated, filtered and searchable', async () => {
    const firstPage = await api(ctx, 'GET', '/v1/leads?limit=2&offset=0', { token: ownerToken });
    assert.equal(firstPage.status, 200);
    const page = expectData<ListBody>(firstPage);
    assert.equal(page.leads.length, 2);
    assert.equal(page.pagination.total, 3);
    assert.equal(page.pagination.hasMore, true);

    const secondPage = expectData<ListBody>(
      await api(ctx, 'GET', '/v1/leads?limit=2&offset=2', { token: ownerToken }),
    );
    assert.equal(secondPage.leads.length, 1);
    assert.equal(secondPage.pagination.hasMore, false);

    const byStatus = expectData<ListBody>(
      await api(ctx, 'GET', '/v1/leads?status=new', { token: ownerToken }),
    );
    assert.equal(byStatus.pagination.total, 2);
    assert.ok(byStatus.leads.every((lead) => lead.status === 'new'));

    const byType = expectData<ListBody>(
      await api(ctx, 'GET', '/v1/leads?type=creator', { token: ownerToken }),
    );
    assert.deepEqual(
      byType.leads.map((lead) => lead.id),
      [creatorId],
    );

    const byLanguage = expectData<ListBody>(
      await api(ctx, 'GET', '/v1/leads?language=hi', { token: ownerToken }),
    );
    assert.deepEqual(
      byLanguage.leads.map((lead) => lead.id),
      [creatorId],
    );

    const bySearch = expectData<ListBody>(
      await api(ctx, 'GET', '/v1/leads?q=Acme', { token: ownerToken }),
    );
    assert.deepEqual(
      bySearch.leads.map((lead) => lead.id),
      [businessId],
    );

    const badFilter = await api(ctx, 'GET', '/v1/leads?status=banana', { token: ownerToken });
    assert.equal(badFilter.status, 400);
  });

  test('a lead detail returns the record and its follow-up notes', async () => {
    const response = await api(ctx, 'GET', `/v1/leads/${contactId}`, { token: ownerToken });
    assert.equal(response.status, 200);
    const detail = expectData<DetailBody>(response);
    assert.equal(detail.lead.email, 'asha@example.com');
    assert.deepEqual(detail.notes, []);

    const missing = await api(ctx, 'GET', `/v1/leads/${randomUUID()}`, { token: ownerToken });
    assert.equal(missing.status, 404);
  });

  test('status, assignment and follow-up are updated and audited', async () => {
    const response = await api(ctx, 'PATCH', `/v1/leads/${contactId}`, {
      token: ownerToken,
      body: {
        status: 'contacted',
        assignedTo: ownerUserId,
        followUpAt: '2026-12-10T09:00:00.000Z',
        followUpNote: 'Called back, wants the syllabus.',
      },
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    const updated = expectData<{ lead: LeadRow }>(response).lead;
    assert.equal(updated.status, 'contacted');
    assert.equal(updated.assigned_to, ownerUserId);
    assert.equal(updated.follow_up_note, 'Called back, wants the syllabus.');
    assert.ok(updated.last_contacted_at, 'contacting a lead records when it happened');

    const assigned = expectData<ListBody>(
      await api(ctx, 'GET', `/v1/leads?assignedTo=${ownerUserId}`, { token: ownerToken }),
    );
    assert.deepEqual(
      assigned.leads.map((lead) => lead.id),
      [contactId],
    );

    const audit = await api(ctx, 'GET', '/v1/audit?limit=50', { token: ownerToken });
    const entries = expectData<{ entries: Array<{ action: string; resource_id: string }> }>(audit);
    const leadAudit = entries.entries.filter((entry) => entry.action === 'lead.update');
    assert.equal(leadAudit.length, 1);
    assert.equal(leadAudit[0]!.resource_id, contactId);

    const foreign = await api(ctx, 'PATCH', `/v1/leads/${contactId}`, {
      token: ownerToken,
      body: { assignedTo: randomUUID() },
    });
    assert.equal(foreign.status, 400);

    const missing = await api(ctx, 'PATCH', `/v1/leads/${randomUUID()}`, {
      token: ownerToken,
      body: { status: 'closed' },
    });
    assert.equal(missing.status, 404);

    const viewerWrite = await api(ctx, 'PATCH', `/v1/leads/${contactId}`, {
      token: viewerToken,
      body: { status: 'closed' },
    });
    assert.equal(viewerWrite.status, 403);
  });

  test('follow-up notes are appended and returned with the lead', async () => {
    const created = await api(ctx, 'POST', `/v1/leads/${contactId}/notes`, {
      token: ownerToken,
      body: { note: 'Sent the syllabus PDF.' },
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));

    const detail = expectData<DetailBody>(
      await api(ctx, 'GET', `/v1/leads/${contactId}`, { token: ownerToken }),
    );
    assert.equal(detail.notes.length, 1);
    assert.equal(detail.notes[0]!.body, 'Sent the syllabus PDF.');
    assert.equal(detail.notes[0]!.author_user_id, ownerUserId);

    const audit = expectData<{ entries: Array<{ action: string }> }>(
      await api(ctx, 'GET', '/v1/audit?limit=50', { token: ownerToken }),
    );
    assert.ok(audit.entries.some((entry) => entry.action === 'lead.note_added'));
  });

  test('the public intake still accepts a submission and it appears to admins', async () => {
    const submitted = await api(ctx, 'POST', '/v1/public/leads', {
      body: {
        type: 'contact',
        name: 'Devika Iyer',
        email: 'devika@example.com',
        message: 'Question about the creator programme.',
        languageCode: 'en',
        consent: true,
      },
    });
    assert.equal(submitted.status, 201, JSON.stringify(submitted.body));

    const found = expectData<ListBody>(
      await api(ctx, 'GET', '/v1/leads?q=devika@example.com', { token: ownerToken }),
    );
    assert.equal(found.leads.length, 1);
    assert.equal(found.leads[0]!.name, 'Devika Iyer');
    assert.equal(found.leads[0]!.status, 'new');
  });
});
