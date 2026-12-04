import { randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { hashPassword } from '@gaas/auth';
import { createPool, type Pool } from '@gaas/db';
import { migrate } from '@gaas/db/migrate';
import pg from 'pg';
import { createApp } from '../apps/api/src/app.js';
import { loadConfig } from '../apps/api/src/config.js';
import { createLogger } from '../apps/api/src/logger.js';

const ROOT = process.cwd();
const ADMIN_URL = process.env.MIGRATION_DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:55432/postgres';
const APP_ROLE = 'gaas_api';
const APP_PASSWORD = randomBytes(18).toString('hex');

export interface TestContext {
  baseUrl: string;
  /** Same credentials shape as production: non-superuser, RLS enforced. */
  appUrl: string;
  /** Schema owner connection: bypasses RLS, used only to seed and to inspect. */
  admin: Pool;
  /** Application role connection: RLS enforced, same credentials shape as production. */
  app: Pool;
  dbName: string;
  close(): Promise<void>;
}

/**
 * Each suite gets a throwaway database migrated with the real runner, and an
 * API server running against the RLS-scoped `gaas_api` role. Nothing is mocked:
 * if RLS is misconfigured, these tests fail.
 */
export async function startTestServer(): Promise<TestContext> {
  const adminUrl = new URL(ADMIN_URL);
  const maintenance = new pg.Pool({ connectionString: ADMIN_URL, max: 1 });
  const dbName = `gaas_test_${randomBytes(6).toString('hex')}`;

  await maintenance.query(`create database ${ident(dbName)}`);
  const dbAdminUrl = urlWith(adminUrl, dbName, adminUrl.username || 'postgres', adminUrl.password || '');
  await migrate({ connectionString: dbAdminUrl, rootDir: ROOT });

  await maintenance.query(
    `do $$ begin
       if not exists (select 1 from pg_roles where rolname = '${APP_ROLE}') then
         create role ${APP_ROLE} login;
       end if;
     end $$`,
  );
  await maintenance.query(`alter role ${APP_ROLE} with login password '${APP_PASSWORD}'`);
  await maintenance.query(`grant gaas_app to ${APP_ROLE}`);

  let closing = false;
  const admin = new pg.Pool({ connectionString: dbAdminUrl, max: 4 });
  // Teardown drops the database out from under any socket still open; a late
  // client error must not be reported as an unhandled exception.
  admin.on('error', (error: Error) => {
    if (!closing) console.error(`pg admin pool error: ${error.message}`);
  });
  maintenance.on('error', (error: Error) => {
    if (!closing) console.error(`pg maintenance pool error: ${error.message}`);
  });

  const appUrl = urlWith(adminUrl, dbName, APP_ROLE, APP_PASSWORD);
  const app = createPool({ connectionString: appUrl, max: 6, applicationName: 'gaas-api-test' });

  const config = loadConfig({ ...process.env, DATABASE_URL: appUrl, NODE_ENV: 'test' });
  const server = http.createServer(
    createApp({ pool: app, config, logger: createLogger('error'), rootDir: ROOT }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    appUrl,
    admin,
    app,
    dbName,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      // Let handlers that were mid-query finish before the pools are closed.
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
      closing = true;
      await app.end();
      await admin.end();

      // Drop only once no backend is attached: `drop database` terminating a live
      // connection surfaces as an uncaught error in the test process.
      let backends = -1;
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const { rows } = await maintenance.query<{ n: number }>(
          'select count(*)::int as n from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()',
          [dbName],
        );
        backends = rows[0]!.n;
        if (backends === 0) break;
        await new Promise<void>((resolve) => setTimeout(resolve, 50));
      }
      if (backends !== 0) {
        throw new Error(`${dbName}: ${backends} backend(s) still attached at teardown`);
      }

      await maintenance.query(`drop database if exists ${ident(dbName)}`);
      await maintenance.end();
    },
  };
}

function ident(name: string): string {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`unsafe identifier: ${name}`);
  return `"${name}"`;
}

function urlWith(base: URL, dbName: string, user: string, password: string): string {
  const url = new URL(base.toString());
  url.username = user;
  url.password = password;
  url.pathname = `/${dbName}`;
  return url.toString();
}

export interface ApiResponse {
  status: number;
  body: unknown;
  headers: Headers;
}

export async function api(
  ctx: TestContext,
  method: string,
  path: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = { ...options.headers };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.token) headers.authorization = `Bearer ${options.token}`;

  const response = await fetch(`${ctx.baseUrl}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  return { status: response.status, body: text.length > 0 ? JSON.parse(text) : null, headers: response.headers };
}

export interface ApiErrorBody {
  code?: string;
  message?: string;
  requestId?: string;
}

export function expectData<T>(response: ApiResponse): T {
  const body = response.body as { ok?: boolean; data?: T; error?: ApiErrorBody } | null;
  if (!body?.ok) {
    throw new Error(`expected success, got ${response.status}: ${JSON.stringify(body?.error)}`);
  }
  return body.data as T;
}

export function expectError(response: ApiResponse): ApiErrorBody {
  const body = response.body as { ok?: boolean; error?: ApiErrorBody } | null;
  if (body?.ok !== false || !body.error) {
    throw new Error(`expected an error body, got ${response.status}: ${JSON.stringify(response.body)}`);
  }
  return body.error;
}

export interface SeededOrg {
  orgId: string;
  userId: string;
  agentId: string;
  taskId: string;
}

/**
 * Seeds one row in every tenant table for a fresh organisation, as the schema
 * owner. The RLS suite then asserts that no other tenant can see any of it.
 */
export async function seedOrg(admin: Pool, name: string, slug: string): Promise<SeededOrg> {
  const client = await admin.connect();
  const ids = {
    orgId: randomUUID(),
    userId: randomUUID(),
    memberId: randomUUID(),
    roleId: randomUUID(),
    agentId: randomUUID(),
    agentVersionId: randomUUID(),
    workflowId: randomUUID(),
    workflowVersionId: randomUUID(),
    taskId: randomUUID(),
    stepId: randomUUID(),
    sourceId: randomUUID(),
    documentId: randomUUID(),
    suiteId: randomUUID(),
  };

  try {
    await client.query('begin');

    await client.query('insert into organizations (id, name, slug) values ($1, $2, $3)', [
      ids.orgId,
      name,
      slug,
    ]);
    await client.query('insert into users (id, email, full_name) values ($1, $2, $3)', [
      ids.userId,
      `owner@${slug}.test`,
      `${name} Owner`,
    ]);
    await client.query(
      `insert into memberships (id, organization_id, user_id, role, status)
       values ($1, $2, $3, 'owner', 'active')`,
      [ids.memberId, ids.orgId, ids.userId],
    );
    await client.query(
      `insert into roles (id, organization_id, code, name)
       values ($1, $2, 'custom-auditor', 'Custom Auditor')`,
      [ids.roleId, ids.orgId],
    );
    await client.query(`insert into role_permissions (role_id, permission_code) values ($1, 'task.read')`, [
      ids.roleId,
    ]);

    await client.query(
      `insert into agents (id, organization_id, slug, name, status, created_by)
       values ($1, $2, 'demo-agent', 'Demo Agent', 'draft', $3)`,
      [ids.agentId, ids.orgId, ids.userId],
    );
    await client.query(
      `insert into agent_versions (id, organization_id, agent_id, version, purpose, spec, spec_hash)
       values ($1, $2, $3, '1.0.0', 'seed', '{}'::jsonb, 'seedhash')`,
      [ids.agentVersionId, ids.orgId, ids.agentId],
    );
    await client.query('update agents set current_version_id = $2 where id = $1', [
      ids.agentId,
      ids.agentVersionId,
    ]);
    await client.query(
      `insert into agent_tools (organization_id, agent_version_id, tool_id, scopes)
       select $1, $2, id, '{read}' from tools where code = 'web.search'`,
      [ids.orgId, ids.agentVersionId],
    );
    await client.query(
      `insert into agent_permissions (organization_id, agent_version_id, permission_code)
       values ($1, $2, 'task.create')`,
      [ids.orgId, ids.agentVersionId],
    );

    await client.query(
      `insert into workflows (id, organization_id, slug, name, created_by)
       values ($1, $2, 'demo-flow', 'Demo Flow', $3)`,
      [ids.workflowId, ids.orgId, ids.userId],
    );
    await client.query(
      `insert into workflow_versions (id, organization_id, workflow_id, version, definition, created_by)
       values ($1, $2, $3, '1.0.0', '{}'::jsonb, $4)`,
      [ids.workflowVersionId, ids.orgId, ids.workflowId, ids.userId],
    );
    await client.query('update workflows set current_version_id = $2 where id = $1', [
      ids.workflowId,
      ids.workflowVersionId,
    ]);

    await client.query(
      `insert into tasks (id, organization_id, agent_version_id, kind, status, created_by)
       values ($1, $2, $3, 'agent', 'queued', $4)`,
      [ids.taskId, ids.orgId, ids.agentVersionId, ids.userId],
    );
    await client.query(
      `insert into workflow_runs (organization_id, workflow_version_id, task_id) values ($1, $2, $3)`,
      [ids.orgId, ids.workflowVersionId, ids.taskId],
    );
    await client.query(
      `insert into task_steps (id, organization_id, task_id, seq, kind, status)
       values ($1, $2, $3, 1, 'model', 'pending')`,
      [ids.stepId, ids.orgId, ids.taskId],
    );
    await client.query(
      `insert into task_events (organization_id, task_id, step_id, type)
       values ($1, $2, $3, 'plan.created')`,
      [ids.orgId, ids.taskId, ids.stepId],
    );
    await client.query(
      `insert into approvals (organization_id, task_id, step_id, tool_code, action, action_hash)
       values ($1, $2, $3, 'email.send', '{}'::jsonb, 'deadbeef')`,
      [ids.orgId, ids.taskId, ids.stepId],
    );
    await client.query(`insert into audit_logs (organization_id, actor_type, action) values ($1, 'system', 'seed')`, [
      ids.orgId,
    ]);
    await client.query(
      `insert into security_events (organization_id, kind, severity) values ($1, 'tenant_probe', 'low')`,
      [ids.orgId],
    );
    await client.query(`insert into memories (organization_id, scope, key, value) values ($1, 'org', 'seed', '{}'::jsonb)`, [
      ids.orgId,
    ]);

    await client.query(
      `insert into knowledge_sources (id, organization_id, kind, name) values ($1, $2, 'upload', 'Seed source')`,
      [ids.sourceId, ids.orgId],
    );
    await client.query(
      `insert into documents (id, organization_id, source_id, title, mime, storage_key)
       values ($1, $2, $3, 'Seed doc', 'text/plain', 'seed/doc.txt')`,
      [ids.documentId, ids.orgId, ids.sourceId],
    );
    await client.query(
      `insert into document_chunks (organization_id, document_id, chunk_index, content)
       values ($1, $2, 0, 'seed chunk')`,
      [ids.orgId, ids.documentId],
    );

    await client.query(
      `insert into model_calls (organization_id, task_id, step_id, provider, model)
       values ($1, $2, $3, 'gateway', 'test-model')`,
      [ids.orgId, ids.taskId, ids.stepId],
    );
    await client.query(
      `insert into tool_calls (organization_id, task_id, step_id, tool_code)
       values ($1, $2, $3, 'web.search')`,
      [ids.orgId, ids.taskId, ids.stepId],
    );
    await client.query(`insert into usage_ledger (organization_id, kind, unit) values ($1, 'task', 'task')`, [
      ids.orgId,
    ]);
    await client.query(
      `insert into credentials (organization_id, name, provider, kind, ciphertext, kms_key_id)
       values ($1, 'seed-cred', 'seed', 'api_key', $2, 'kms/local')`,
      [ids.orgId, Buffer.from([0, 1, 2, 3])],
    );
    await client.query(
      `insert into billing_accounts (organization_id, billing_email) values ($1, $2)`,
      [ids.orgId, `billing@${slug}.test`],
    );
    await client.query(
      `insert into subscriptions (organization_id, plan_code, status, period_start, period_end)
       values ($1, 'starter', 'active', current_date, current_date + 30)`,
      [ids.orgId],
    );
    await client.query(
      `insert into invoices (organization_id, number, period_start, period_end)
       values ($1, $2, current_date, current_date + 30)`,
      [ids.orgId, `INV-${slug}`],
    );

    await client.query(
      `insert into eval_suites (id, organization_id, agent_id, name) values ($1, $2, $3, 'Base suite')`,
      [ids.suiteId, ids.orgId, ids.agentId],
    );
    await client.query(
      `insert into eval_cases (organization_id, suite_id, name, kind, input)
       values ($1, $2, 'case-1', 'contract', '{}'::jsonb)`,
      [ids.orgId, ids.suiteId],
    );
    await client.query(
      `insert into eval_runs (organization_id, agent_version_id, suite_id) values ($1, $2, $3)`,
      [ids.orgId, ids.agentVersionId, ids.suiteId],
    );

    await client.query('commit');
    return { orgId: ids.orgId, userId: ids.userId, agentId: ids.agentId, taskId: ids.taskId };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Ensures `email` can sign in with `password` and holds `role` in `orgId`, then
 * returns a live token. Seeded fixture users have no password, so the password
 * is (re)set here rather than assumed.
 */
export async function tokenFor(
  ctx: TestContext,
  orgId: string,
  email: string,
  password: string,
  role: 'owner' | 'admin' | 'operator' | 'viewer',
): Promise<string> {
  const passwordHash = await hashPassword(password);
  const existing = await ctx.admin.query<{ id: string }>(
    'select id from users where lower(email) = lower($1)',
    [email],
  );

  let userId = existing.rows[0]?.id;
  if (userId) {
    await ctx.admin.query(
      `update users
          set password_hash = $2, password_updated_at = now(),
              failed_login_count = 0, locked_until = null
        where id = $1`,
      [userId, passwordHash],
    );
  } else {
    userId = randomUUID();
    await ctx.admin.query(
      `insert into users (id, email, password_hash, password_updated_at)
       values ($1, $2, $3, now())`,
      [userId, email, passwordHash],
    );
  }

  const membership = await ctx.admin.query<{ id: string }>(
    'select id from memberships where organization_id = $1 and user_id = $2',
    [orgId, userId],
  );
  if (membership.rows[0]) {
    await ctx.admin.query(`update memberships set role = $2, status = 'active' where id = $1`, [
      membership.rows[0].id,
      role,
    ]);
  } else {
    await ctx.admin.query(
      `insert into memberships (id, organization_id, user_id, role, status)
       values ($1, $2, $3, $4, 'active')`,
      [randomUUID(), orgId, userId, role],
    );
  }

  const response = await api(ctx, 'POST', '/v1/auth/login', { body: { email, password } });
  return expectData<{ token: string }>(response).token;
}

/** Creates a user who can actually sign in, with the given role in `orgId`. */
export async function seedMember(
  admin: Pool,
  orgId: string,
  email: string,
  password: string,
  role: 'owner' | 'admin' | 'operator' | 'viewer',
): Promise<string> {
  const userId = randomUUID();
  const passwordHash = await hashPassword(password);
  await admin.query(
    `insert into users (id, email, password_hash, password_updated_at) values ($1, $2, $3, now())`,
    [userId, email, passwordHash],
  );
  await admin.query(
    `insert into memberships (id, organization_id, user_id, role, status)
     values ($1, $2, $3, $4, 'active')`,
    [randomUUID(), orgId, userId, role],
  );
  return userId;
}

/**
 * Seeds a queued task with `steps` model steps and a published agent version,
 * as the schema owner. This is the fixture the worker suite consumes: the
 * runtime itself has no admission endpoint yet (that is Phase 2's task API).
 */
export interface RunnableTask {
  orgId: string;
  taskId: string;
  stepIds: string[];
}

export async function seedRunnableTask(
  admin: Pool,
  options: {
    steps?: number;
    profile?: string;
    systemPrompt?: string;
    budget?: Record<string, unknown>;
    stepKind?: string;
  } = {},
): Promise<RunnableTask> {
  const steps = options.steps ?? 5;
  const stepKind = options.stepKind ?? 'model';
  const orgId = randomUUID();
  const agentId = randomUUID();
  const agentVersionId = randomUUID();
  const taskId = randomUUID();
  const stepIds: string[] = [];
  const slug = `run-${randomUUID().slice(0, 8)}`;

  const client = await admin.connect();
  try {
    await client.query('begin');
    await client.query('insert into organizations (id, name, slug) values ($1, $2, $3)', [
      orgId,
      `Runtime ${slug}`,
      slug,
    ]);
    await client.query(
      `insert into agents (id, organization_id, slug, name, status)
       values ($1, $2, 'runtime-agent', 'Runtime Agent', 'published')`,
      [agentId, orgId],
    );
    await client.query(
      `insert into agent_versions
         (id, organization_id, agent_id, version, purpose, spec, spec_hash, status, model_profile, published_at)
       values ($1, $2, $3, '1.0.0', 'runtime fixture', $4::jsonb, 'fixture-hash', 'published', $5::jsonb, now())`,
      [
        agentVersionId,
        orgId,
        agentId,
        JSON.stringify({ systemPrompt: options.systemPrompt ?? 'You are a fixture agent.' }),
        JSON.stringify({ profile: options.profile ?? 'fast' }),
      ],
    );
    await client.query('update agents set current_version_id = $2 where id = $1', [
      agentId,
      agentVersionId,
    ]);
    await client.query(
      `insert into tasks (id, organization_id, agent_version_id, kind, status, input, budget)
       values ($1, $2, $3, 'agent', 'queued', $4::jsonb, $5::jsonb)`,
      [taskId, orgId, agentVersionId, JSON.stringify({ prompt: 'run the fixture' }), JSON.stringify(options.budget ?? {})],
    );

    for (let seq = 1; seq <= steps; seq += 1) {
      const stepId = randomUUID();
      stepIds.push(stepId);
      await client.query(
        `insert into task_steps (id, organization_id, task_id, seq, kind, status, input)
         values ($1, $2, $3, $4, $5, 'pending', $6::jsonb)`,
        [
          stepId,
          orgId,
          taskId,
          seq,
          stepKind,
          JSON.stringify({ messages: [{ role: 'user', content: `step ${seq}` }] }),
        ],
      );
    }

    await client.query('commit');
    return { orgId, taskId, stepIds };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
