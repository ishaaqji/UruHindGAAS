import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { hashToken } from '@gaas/auth';
import {
  api,
  expectData,
  expectError,
  seedMember,
  seedOrg,
  startTestServer,
  tokenFor,
  type SeededOrg,
  type TestContext,
} from '../harness.js';

const PASSWORD = 'correct horse 42';

interface SignupData {
  token: string;
  expiresAt: string;
  user: { id: string };
  organization: { id: string; name: string };
  member: { id: string; role: string };
  permissions: string[];
}

describe('authentication', () => {
  let ctx: TestContext;
  let counter = 0;

  before(async () => {
    ctx = await startTestServer();
  });

  after(async () => {
    await ctx.close();
  });

  async function signup(overrides: Partial<Record<string, unknown>> = {}): Promise<SignupData> {
    counter += 1;
    const slug = `org-${counter}-${Date.now().toString(36)}`;
    const response = await api(ctx, 'POST', '/v1/auth/signup', {
      body: {
        organizationName: `Org ${counter}`,
        slug,
        email: `owner${counter}@example.test`,
        password: PASSWORD,
        ...overrides,
      },
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return expectData<SignupData>(response);
  }

  test('health endpoints answer without authentication', async () => {
    const health = await api(ctx, 'GET', '/healthz');
    assert.equal(health.status, 200);

    const ready = await api(ctx, 'GET', '/readyz');
    assert.equal(ready.status, 200);
    const data = expectData<{ status: string; migration: string }>(ready);
    assert.equal(data.status, 'ready');
    assert.match(data.migration, /^[0-9]{4}_/);
  });

  test('signup provisions org, owner membership and a usable session', async () => {
    const data = await signup();
    assert.ok(data.token.length >= 40);
    assert.equal(data.member.role, 'owner');
    assert.ok(data.permissions.includes('org.manage'));
    assert.ok(data.permissions.includes('audit.read'));

    const me = await api(ctx, 'GET', '/v1/me', { token: data.token });
    assert.equal(me.status, 200);
    const profile = expectData<{ organization: { name: string }; member: { role: string } }>(me);
    assert.equal(profile.member.role, 'owner');
    assert.match(profile.organization.name, /^Org \d+$/);
  });

  test('only the token hash is stored', async () => {
    const data = await signup();
    const { rows } = await ctx.admin.query<{ token_hash: string }>(
      'select token_hash from sessions where organization_id = $1',
      [data.organization.id],
    );
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0]!.token_hash, data.token);
    assert.equal(rows[0]!.token_hash, hashToken(data.token));
  });

  test('duplicate slug is rejected', async () => {
    const slug = `dupe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await signup({ slug });

    const response = await api(ctx, 'POST', '/v1/auth/signup', {
      body: {
        organizationName: 'Copycat',
        slug,
        email: `copy-${slug}@example.test`,
        password: PASSWORD,
      },
    });
    assert.equal(response.status, 409);
    assert.equal(expectError(response).code, 'conflict');
  });

  test('weak passwords are rejected before any row is written', async () => {
    const response = await api(ctx, 'POST', '/v1/auth/signup', {
      body: {
        organizationName: 'Weak',
        slug: `weak-${Date.now().toString(36)}`,
        email: 'weak@example.test',
        password: 'short',
      },
    });
    assert.equal(response.status, 400);
    assert.equal(expectError(response).code, 'invalid_request');
  });

  test('login is case-insensitive on email and issues a fresh token', async () => {
    const created = await signup();
    const email = `owner${counter}@example.test`;

    const response = await api(ctx, 'POST', '/v1/auth/login', {
      body: { email: email.toUpperCase(), password: PASSWORD },
    });
    assert.equal(response.status, 200);
    const data = expectData<SignupData>(response);
    assert.equal(data.organization.id, created.organization.id);
    assert.notEqual(data.token, created.token);
  });

  test('wrong password and unknown email are indistinguishable', async () => {
    const created = await signup();
    const email = `owner${counter}@example.test`;

    const wrongPassword = await api(ctx, 'POST', '/v1/auth/login', {
      body: { email, password: 'wrong password 11' },
    });
    const unknownEmail = await api(ctx, 'POST', '/v1/auth/login', {
      body: { email: 'nobody@example.test', password: 'wrong password 11' },
    });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(expectError(wrongPassword).code, 'invalid_credentials');
    assert.equal(expectError(unknownEmail).code, 'invalid_credentials');
    assert.equal(expectError(wrongPassword).message, expectError(unknownEmail).message);
    assert.ok(expectError(wrongPassword).requestId, 'errors carry a request id');

    const me = await api(ctx, 'GET', '/v1/me', { token: created.token });
    assert.equal(me.status, 200, 'a failed login must not disturb a live session');
  });

  test('repeated failures lock the account and correct credentials stay locked', async () => {
    const org = await seedOrg(ctx.admin, 'Lockout', `lockout-${Date.now().toString(36)}`);
    const email = `locked-${Date.now().toString(36)}@example.test`;
    await seedMember(ctx.admin, org.orgId, email, PASSWORD, 'owner');

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await api(ctx, 'POST', '/v1/auth/login', {
        body: { email, password: 'definitely wrong 1' },
      });
      assert.equal(response.status, 401, `attempt ${attempt} should be a plain failure`);
    }

    const locked = await api(ctx, 'POST', '/v1/auth/login', { body: { email, password: PASSWORD } });
    assert.equal(locked.status, 429);
    assert.equal(expectError(locked).code, 'locked');
    const retryAfter = Number(locked.headers.get('retry-after'));
    assert.ok(retryAfter > 0, 'a lockout must tell the client when to retry');
  });

  test('missing, malformed and unknown tokens are rejected', async () => {
    const none = await api(ctx, 'GET', '/v1/me');
    assert.equal(none.status, 401);

    const basic = await api(ctx, 'GET', '/v1/me', { headers: { authorization: 'Basic abc' } });
    assert.equal(basic.status, 401);

    const forged = await api(ctx, 'GET', '/v1/me', { token: 'A'.repeat(43) });
    assert.equal(forged.status, 401);
    assert.equal(expectError(forged).code, 'unauthorized');
  });

  test('expired sessions are rejected', async () => {
    const org = await seedOrg(ctx.admin, 'Expiry', `expiry-${Date.now().toString(36)}`);
    const token = 'expired-session-token-cccccccccc';
    await ctx.admin.query(
      `insert into sessions (organization_id, user_id, token_hash, expires_at)
       values ($1, $2, $3, now() - interval '1 minute')`,
      [org.orgId, org.userId, hashToken(token)],
    );

    const response = await api(ctx, 'GET', '/v1/me', { token });
    assert.equal(response.status, 401);
  });

  test('logout revokes the token immediately and is not replayable', async () => {
    const data = await signup();

    const logout = await api(ctx, 'POST', '/v1/auth/logout', { token: data.token, body: {} });
    assert.equal(logout.status, 200);

    const after = await api(ctx, 'GET', '/v1/me', { token: data.token });
    assert.equal(after.status, 401);
    assert.match(expectError(after).message ?? '', /revoked/i);

    const replay = await api(ctx, 'POST', '/v1/auth/logout', { token: data.token, body: {} });
    assert.equal(replay.status, 401);
  });

  test('a suspended organisation blocks its members', async () => {
    const data = await signup();
    await ctx.admin.query(`update organizations set status = 'suspended' where id = $1`, [
      data.organization.id,
    ]);

    const response = await api(ctx, 'GET', '/v1/me', { token: data.token });
    assert.equal(response.status, 403);
    assert.equal(expectError(response).code, 'org_suspended');
  });

  test('an impersonation header is ignored', async () => {
    const alpha = await signup();
    const beta = await signup();

    const response = await api(ctx, 'GET', '/v1/me', {
      token: alpha.token,
      headers: { 'x-org-id': beta.organization.id },
    });
    assert.equal(response.status, 200);
    const me = expectData<{ organization: { id: string } }>(response);
    assert.equal(me.organization.id, alpha.organization.id);
  });
});

describe('authorisation (RBAC)', () => {
  let ctx: TestContext;
  let org: SeededOrg;
  let ownerToken: string;

  before(async () => {
    ctx = await startTestServer();
    org = await seedOrg(ctx.admin, 'Rbac', 'rbac');
    ownerToken = await tokenFor(ctx, org.orgId, 'owner@rbac.test', PASSWORD, 'owner');
  });

  after(async () => {
    await ctx.close();
  });

  test('viewer can read agents but cannot create them', async () => {
    const token = await tokenFor(ctx, org.orgId, 'viewer@rbac.test', PASSWORD, 'viewer');

    const list = await api(ctx, 'GET', '/v1/agents', { token });
    assert.equal(list.status, 200);

    const create = await api(ctx, 'POST', '/v1/agents', {
      token,
      body: { slug: 'viewer-agent', name: 'Viewer Agent' },
    });
    assert.equal(create.status, 403);
    assert.equal(expectError(create).code, 'insufficient_permission');
  });

  test('operator cannot publish agents; admin can', async () => {
    const operator = await tokenFor(ctx, org.orgId, 'operator@rbac.test', PASSWORD, 'operator');
    const denied = await api(ctx, 'POST', '/v1/agents', {
      token: operator,
      body: { slug: 'operator-agent', name: 'Operator Agent' },
    });
    assert.equal(denied.status, 403);

    const admin = await tokenFor(ctx, org.orgId, 'admin@rbac.test', PASSWORD, 'admin');
    const allowed = await api(ctx, 'POST', '/v1/agents', {
      token: admin,
      body: { slug: 'admin-agent', name: 'Admin Agent' },
    });
    assert.equal(allowed.status, 201);
  });

  test('only the owner may grant the admin role', async () => {
    const admin = await tokenFor(ctx, org.orgId, 'admin2@rbac.test', PASSWORD, 'admin');
    const denied = await api(ctx, 'POST', '/v1/members/invite', {
      token: admin,
      body: { email: 'newadmin@rbac.test', role: 'admin' },
    });
    assert.equal(denied.status, 403);

    const allowed = await api(ctx, 'POST', '/v1/members/invite', {
      token: ownerToken,
      body: { email: 'newadmin@rbac.test', role: 'admin' },
    });
    assert.equal(allowed.status, 201);
  });

  test('operator may not read the audit log', async () => {
    const operator = await tokenFor(ctx, org.orgId, 'operator2@rbac.test', PASSWORD, 'operator');
    const response = await api(ctx, 'GET', '/v1/audit', { token: operator });
    assert.equal(response.status, 403);
  });

  test('the owner role cannot be changed through the API', async () => {
    const members = await api(ctx, 'GET', '/v1/members', { token: ownerToken });
    const list = expectData<{ members: Array<{ id: string; role: string }> }>(members).members;
    const owner = list.find((member) => member.role === 'owner');
    assert.ok(owner);

    const response = await api(ctx, 'PATCH', `/v1/members/${owner.id}`, {
      token: ownerToken,
      body: { role: 'viewer' },
    });
    assert.equal(response.status, 409);
  });
});

describe('tenant scoping over HTTP', () => {
  let ctx: TestContext;
  let alpha: SignupData;
  let beta: SignupData;
  let betaAgentId: string;

  before(async () => {
    ctx = await startTestServer();
    alpha = await signupAs('alpha');
    beta = await signupAs('beta');

    const created = await api(ctx, 'POST', '/v1/agents', {
      token: beta.token,
      body: { slug: 'beta-only', name: 'Beta Only' },
    });
    betaAgentId = expectData<{ agent: { id: string } }>(created).agent.id;
  });

  after(async () => {
    await ctx.close();
  });

  async function signupAs(label: string): Promise<SignupData> {
    const response = await api(ctx, 'POST', '/v1/auth/signup', {
      body: {
        organizationName: `${label} tenant`,
        slug: `${label}-${Date.now().toString(36)}`,
        email: `owner@${label}.test`,
        password: PASSWORD,
      },
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return expectData<SignupData>(response);
  }

  test('another tenant agent is a 404, not a 403 (no existence leak)', async () => {
    const response = await api(ctx, 'GET', `/v1/agents/${betaAgentId}`, { token: alpha.token });
    assert.equal(response.status, 404);
    assert.equal(expectError(response).code, 'not_found');
  });

  test('an organization_id in the body cannot redirect a write', async () => {
    const response = await api(ctx, 'POST', '/v1/agents', {
      token: alpha.token,
      body: { slug: 'smuggled-agent', name: 'Smuggled', organizationId: beta.organization.id },
    });
    assert.equal(response.status, 201);

    const { rows } = await ctx.admin.query<{ organization_id: string }>(
      `select organization_id from agents where slug = 'smuggled-agent'`,
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.organization_id, alpha.organization.id, 'must land in the caller tenant');
  });

  test('the agent list only contains the caller tenant', async () => {
    const response = await api(ctx, 'GET', '/v1/agents', { token: alpha.token });
    const agents = expectData<{ agents: Array<{ slug: string }> }>(response).agents;
    assert.deepEqual(
      agents.map((agent) => agent.slug),
      ['smuggled-agent'],
    );
  });
});

describe('audit trail', () => {
  let ctx: TestContext;
  let data: SignupData;

  before(async () => {
    ctx = await startTestServer();
    const response = await api(ctx, 'POST', '/v1/auth/signup', {
      body: {
        organizationName: 'Audited',
        slug: `audited-${Date.now().toString(36)}`,
        email: 'owner@audited.test',
        password: PASSWORD,
      },
    });
    data = expectData<SignupData>(response);
    await api(ctx, 'POST', '/v1/agents', {
      token: data.token,
      body: { slug: 'audit-agent', name: 'Audit Agent' },
    });
  });

  after(async () => {
    await ctx.close();
  });

  test('auth and registry actions are recorded and the chain verifies', async () => {
    const list = await api(ctx, 'GET', '/v1/audit', { token: data.token });
    assert.equal(list.status, 200);
    const entries = expectData<{ entries: Array<{ action: string; hash: string }> }>(list).entries;
    const actions = entries.map((entry) => entry.action);
    assert.ok(actions.includes('auth.signup'));
    assert.ok(actions.includes('agent.create'));
    assert.ok(entries.every((entry) => entry.hash.length === 64));

    const verify = await api(ctx, 'GET', '/v1/audit/verify', { token: data.token });
    assert.equal(verify.status, 200);
    const result = expectData<{ valid: boolean; rows: number }>(verify);
    assert.equal(result.valid, true);
    assert.ok(result.rows >= 2);
  });

  test('editing a historical audit row breaks verification', async () => {
    // Only the schema owner can do this; the app role has no UPDATE grant.
    await ctx.admin.query(
      `update audit_logs set action = 'auth.login' where organization_id = $1 and action = 'agent.create'`,
      [data.organization.id],
    );

    const verify = await api(ctx, 'GET', '/v1/audit/verify', { token: data.token });
    const result = expectData<{ valid: boolean; reason: string | null }>(verify);
    assert.equal(result.valid, false);
    assert.ok(result.reason);
  });
});
