import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { hashToken } from '@gaas/auth';
import { withContext, withTenant } from '@gaas/db';
import { seedOrg, startTestServer, type SeededOrg, type TestContext } from '../harness.js';

/** Exactly the tenant tables the schema puts under FORCE RLS. */
const TENANT_TABLES = [
  'memberships',
  'roles',
  'agents',
  'agent_versions',
  'agent_tools',
  'agent_permissions',
  'workflows',
  'workflow_versions',
  'workflow_runs',
  'tasks',
  'task_steps',
  'task_events',
  'approvals',
  'audit_logs',
  'security_events',
  'memories',
  'knowledge_sources',
  'documents',
  'document_chunks',
  'model_calls',
  'tool_calls',
  'usage_ledger',
  'credentials',
  'billing_accounts',
  'subscriptions',
  'invoices',
  'eval_suites',
  'eval_cases',
  'eval_runs',
] as const;

/** Tenant tables whose catalogue rows are legitimately org-agnostic. */
const SHARED_CATALOGUE = new Set(['roles', 'role_permissions']);

const APPEND_ONLY = [
  'task_events',
  'audit_logs',
  'security_events',
  'model_calls',
  'tool_calls',
  'usage_ledger',
] as const;

describe('cross-tenant isolation', () => {
  let ctx: TestContext;
  let alpha: SeededOrg;
  let beta: SeededOrg;

  before(async () => {
    ctx = await startTestServer();
    alpha = await seedOrg(ctx.admin, 'Alpha Industries', 'alpha');
    beta = await seedOrg(ctx.admin, 'Beta Holdings', 'beta');
  });

  after(async () => {
    await ctx.close();
  });

  test('every tenant table has RLS enabled and FORCEd', async () => {
    const { rows } = await ctx.admin.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'`,
    );
    const byName = new Map(rows.map((row) => [row.relname, row]));

    for (const table of [...TENANT_TABLES, 'role_permissions', 'organizations', 'sessions']) {
      const row = byName.get(table);
      assert.ok(row, `${table} should exist`);
      assert.equal(row.relrowsecurity, true, `${table}: RLS must be enabled`);
      assert.equal(row.relforcerowsecurity, true, `${table}: RLS must be FORCEd (owner included)`);
    }
  });

  test('every policied table is keyed on app.current_org()', async () => {
    const { rows } = await ctx.admin.query<{ tablename: string; expressions: string }>(
      `select tablename, string_agg(coalesce(qual, '') || ' ' || coalesce(with_check, ''), ' | ') as expressions
         from pg_policies
        where schemaname = 'public'
        group by tablename`,
    );
    const byName = new Map(rows.map((row) => [row.tablename, row.expressions]));

    for (const table of [...TENANT_TABLES, 'role_permissions', 'organizations', 'sessions']) {
      const expression = byName.get(table);
      assert.ok(expression, `${table}: missing policy`);
      assert.match(expression, /current_org\(\)/, `${table}: policy must pin app.current_org()`);
      assert.doesNotMatch(expression, /\btrue\b/, `${table}: no policy may allow everything`);
    }
  });

  test('without tenant context every tenant table returns zero rows', async () => {
    for (const table of TENANT_TABLES) {
      const count = await withContext(ctx.app, {}, async (client) => {
        const { rows } = await client.query<{ n: number }>(`select count(*)::int as n from ${table}`);
        return rows[0]!.n;
      });

      if (SHARED_CATALOGUE.has(table)) {
        // Built-in roles/permissions are global catalogue data by design.
        const scoped = await withContext(ctx.app, {}, async (client) => {
          const { rows } = await client.query<{ n: number }>(
            table === 'roles'
              ? 'select count(*)::int as n from roles where organization_id is not null'
              : `select count(*)::int as n from role_permissions rp
                   join roles r on r.id = rp.role_id where r.organization_id is not null`,
          );
          return rows[0]!.n;
        });
        assert.equal(scoped, 0, `${table}: tenant rows must be invisible without context`);
        continue;
      }
      assert.equal(count, 0, `${table}: must return zero rows when app.current_org is unset`);
    }
  });

  test('each organisation sees its own seeded rows in every tenant table', async () => {
    for (const table of TENANT_TABLES) {
      const count = await withTenant(ctx.app, alpha.orgId, async (client) => {
        const { rows } = await client.query<{ n: number }>(`select count(*)::int as n from ${table}`);
        return rows[0]!.n;
      });
      assert.ok(count >= 1, `${table}: organisation A should see its own row (saw ${count})`);
    }
  });

  test('organisation B cannot read a single row of organisation A', async () => {
    for (const table of TENANT_TABLES) {
      const count = await withTenant(ctx.app, beta.orgId, async (client) => {
        const query = SHARED_CATALOGUE.has(table)
          ? table === 'roles'
            ? 'select count(*)::int as n from roles where organization_id = $1'
            : `select count(*)::int as n from role_permissions rp
                 join roles r on r.id = rp.role_id where r.organization_id = $1`
          : 'select count(*)::int as n from ' + table + ' where organization_id = $1';
        const { rows } = await client.query<{ n: number }>(query, [alpha.orgId]);
        return rows[0]!.n;
      });
      assert.equal(count, 0, `${table}: cross-tenant rows were visible to B`);
    }
  });

  test('a write against another tenant is rejected by the with-check clause', async () => {
    await assert.rejects(
      () =>
        withTenant(ctx.app, alpha.orgId, (client) =>
          client.query(`insert into agents (organization_id, slug, name) values ($1, 'smuggled', 'Smuggled')`, [
            beta.orgId,
          ]),
        ),
      /row-level security|permission denied/i,
      'writing with a foreign organization_id must fail',
    );

    const smuggled = await ctx.admin.query(`select 1 from agents where slug = 'smuggled'`);
    assert.equal(smuggled.rowCount, 0, 'nothing may be written for the other tenant');
  });

  test('a cross-tenant update changes zero rows', async () => {
    const result = await withTenant(ctx.app, beta.orgId, (client) =>
      client.query(`update tasks set status = 'cancelled' where id = $1`, [alpha.taskId]),
    );
    assert.equal(result.rowCount, 0);

    const check = await ctx.admin.query<{ status: string }>('select status from tasks where id = $1', [
      alpha.taskId,
    ]);
    assert.equal(check.rows[0]!.status, 'queued', 'the foreign row must be untouched');
  });

  test('organisations are visible only to their members', async () => {
    const rows = await withTenant(ctx.app, alpha.orgId, async (client) => {
      const { rows: result } = await client.query<{ id: string }>('select id from organizations');
      return result;
    });
    assert.deepEqual(
      rows.map((row) => row.id),
      [alpha.orgId],
    );
  });

  test('sessions are not readable across tenants', async () => {
    const alphaToken = 'alpha-session-token-aaaaaaaaaaaa';
    await ctx.admin.query(
      `insert into sessions (organization_id, user_id, token_hash, expires_at)
       values ($1, $2, $3, now() + interval '1 hour')`,
      [alpha.orgId, alpha.userId, hashToken(alphaToken)],
    );

    const visibleToBeta = await withTenant(ctx.app, beta.orgId, async (client) => {
      const { rows } = await client.query<{ n: number }>(
        'select count(*)::int as n from sessions where token_hash = $1',
        [hashToken(alphaToken)],
      );
      return rows[0]!.n;
    });
    assert.equal(visibleToBeta, 0);

    const visibleToAlpha = await withTenant(ctx.app, alpha.orgId, async (client) => {
      const { rows } = await client.query<{ n: number }>(
        'select count(*)::int as n from sessions where token_hash = $1',
        [hashToken(alphaToken)],
      );
      return rows[0]!.n;
    });
    assert.equal(visibleToAlpha, 1);
  });

  test('the cost view respects RLS through security_invoker', async () => {
    const taskIds = await withTenant(ctx.app, alpha.orgId, async (client) => {
      const { rows } = await client.query<{ task_id: string }>('select task_id from v_task_cost');
      return rows.map((row) => row.task_id);
    });
    assert.deepEqual(taskIds, [alpha.taskId]);
  });

  test('append-only tables grant no UPDATE or DELETE to the app role', async () => {
    for (const table of APPEND_ONLY) {
      const { rows } = await ctx.admin.query<{ can_update: boolean; can_delete: boolean }>(
        `select has_table_privilege('gaas_app', $1, 'UPDATE') as can_update,
                has_table_privilege('gaas_app', $1, 'DELETE') as can_delete`,
        [`public.${table}`],
      );
      assert.equal(rows[0]!.can_update, false, `${table}: app role must not update`);
      assert.equal(rows[0]!.can_delete, false, `${table}: app role must not delete`);
    }
  });

  test('curated catalogues are read-only for the app role', async () => {
    for (const table of ['plans', 'tools', 'tool_versions', 'permissions']) {
      const { rows } = await ctx.admin.query<{ can_insert: boolean }>(
        `select has_table_privilege('gaas_app', $1, 'INSERT') as can_insert`,
        [`public.${table}`],
      );
      assert.equal(rows[0]!.can_insert, false, `${table}: app role must not write the catalogue`);
    }
  });

  test('the app role cannot delete tenant rows at all', async () => {
    const { rows } = await ctx.admin.query<{ can_delete: boolean }>(
      `select has_table_privilege('gaas_app', 'public.tasks', 'DELETE') as can_delete`,
    );
    assert.equal(rows[0]!.can_delete, false);
  });
});

describe('session lookup gateway', () => {
  let ctx: TestContext;
  let org: SeededOrg;

  before(async () => {
    ctx = await startTestServer();
    org = await seedOrg(ctx.admin, 'Gamma', 'gamma');
  });

  after(async () => {
    await ctx.close();
  });

  test('session_lookup returns nothing for an unknown token hash', async () => {
    const { rows } = await withContext(ctx.app, {}, (client) =>
      client.query('select * from app.session_lookup($1)', [hashToken(randomUUID())]),
    );
    assert.equal(rows.length, 0);
  });

  test('session_lookup is not executable by PUBLIC', async () => {
    const { rows } = await ctx.admin.query<{ public_can_execute: boolean }>(
      `select has_function_privilege('public', 'app.session_lookup(text)', 'EXECUTE') as public_can_execute`,
    );
    assert.equal(rows[0]!.public_can_execute, false);
  });

  test('session_lookup resolves exactly one session for the right hash', async () => {
    const token = 'lookup-session-token-bbbbbbbbbbbb';
    const inserted = await ctx.admin.query<{ id: string }>(
      `insert into sessions (organization_id, user_id, token_hash, expires_at)
       values ($1, $2, $3, now() + interval '1 hour') returning id`,
      [org.orgId, org.userId, hashToken(token)],
    );
    const { rows } = await withContext(ctx.app, {}, (client) =>
      client.query<{ session_id: string; organization_id: string }>(
        'select session_id, organization_id from app.session_lookup($1)',
        [hashToken(token)],
      ),
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.session_id, inserted.rows[0]!.id);
    assert.equal(rows[0]!.organization_id, org.orgId);
  });
});
