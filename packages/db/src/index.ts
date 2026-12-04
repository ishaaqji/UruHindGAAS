import pg from 'pg';
import type { Pool, PoolClient, PoolConfig } from 'pg';

export type { Pool, PoolClient } from 'pg';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DbPoolOptions {
  connectionString: string;
  max?: number;
  applicationName?: string;
  statementTimeoutMs?: number;
}

/**
 * The API always connects as a non-superuser role that is a member of
 * `gaas_app`. RLS is evaluated against that role, so a bug in a query cannot
 * read another tenant's rows.
 */
export function createPool(options: DbPoolOptions): Pool {
  const config: PoolConfig = {
    connectionString: options.connectionString,
    max: options.max ?? 10,
    application_name: options.applicationName ?? 'gaas-api',
  };
  if (options.statementTimeoutMs !== undefined) config.statement_timeout = options.statementTimeoutMs;

  const pool = new pg.Pool(config);
  pool.on('error', (error: Error) => {
    // A pooled client died (server restart, network). Log and let pg discard it.
    console.error(JSON.stringify({ level: 'error', event: 'pg.pool_error', message: error.message }));
  });
  return pool;
}

/**
 * Tenant context. `orgId` drives `app.current_org` (the RLS policy predicate)
 * and `userId` drives `app.current_user` (self-service policies: a user's own
 * memberships and sessions, which must be readable before an org is chosen).
 */
export interface TenantContext {
  orgId?: string;
  userId?: string;
}

function assertUuid(name: string, value: string): string {
  if (!UUID_RE.test(value)) throw new Error(`${name} must be a uuid`);
  return value.toLowerCase();
}

/**
 * Run `fn` inside a transaction whose tenant context is set with
 * `set_config(..., is_local => true)`. Local settings are transaction-scoped,
 * so context can never leak to the next borrower of a pooled connection.
 */
export async function withContext<T>(
  pool: Pool,
  context: TenantContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const orgId = context.orgId === undefined ? undefined : assertUuid('orgId', context.orgId);
  const userId = context.userId === undefined ? undefined : assertUuid('userId', context.userId);

  const client = await pool.connect();
  try {
    await client.query('begin');
    if (orgId) await client.query("select set_config('app.current_org', $1, true)", [orgId]);
    if (userId) await client.query("select set_config('app.current_user', $1, true)", [userId]);
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (error) {
    try {
      await client.query('rollback');
    } catch {
      // Connection is already unusable; releasing it is enough.
    }
    throw error;
  } finally {
    client.release();
  }
}

export function withTenant<T>(
  pool: Pool,
  orgId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  return withContext(pool, { orgId }, fn);
}

/** Throws when the transaction has no tenant context: fail-closed, never fallback. */
export async function requireOrgId(client: PoolClient): Promise<string> {
  const { rows } = await client.query<{ org: string | null }>('select app.current_org() as org');
  const org = rows[0]?.org ?? null;
  if (!org) throw new Error('tenant context missing: app.current_org is not set');
  return org;
}
