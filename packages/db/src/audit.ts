import { createHash } from 'node:crypto';
import type { PoolClient, QueryResultRow } from 'pg';
import { requireOrgId } from './index.js';

/**
 * Hash-chained audit log.
 *
 * Each row's hash covers the previous row's hash plus this row's auditable
 * fields, so deleting or editing a row in the middle breaks verification. The
 * digest deliberately uses only columns that round-trip exactly through
 * Postgres (timestamptz at millisecond precision, inet text form, jsonb), which
 * keeps `verifyAuditChain` reproducible instead of approximate.
 */
export type AuditOutcome = 'ok' | 'denied' | 'error';

export interface AuditEntry {
  actorType: 'user' | 'agent' | 'system';
  actorId?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  outcome?: AuditOutcome;
  ip?: string | null;
  userAgent?: string | null;
  meta?: Record<string, unknown>;
}

interface DigestibleRow {
  actor_type: string;
  actor_id: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  outcome: string;
  ip: string | null;
  user_agent: string | null;
  meta: Record<string, unknown>;
}

export interface AuditRow extends QueryResultRow, DigestibleRow {
  id: string;
  ts: Date;
  prev_hash: Buffer | null;
  hash: Buffer | null;
}

export interface ChainVerification {
  valid: boolean;
  rows: number;
  brokenAtRowId: string | null;
  reason: string | null;
}

function digest(row: DigestibleRow, prevHashHex: string | null, epochMs: number): Buffer {
  const payload = [
    epochMs,
    prevHashHex ?? '',
    row.actor_type,
    row.actor_id ?? '',
    row.action,
    row.resource_type ?? '',
    row.resource_id ?? '',
    row.outcome,
    row.ip ?? '',
    row.user_agent ?? '',
    JSON.stringify(row.meta),
  ].join('\u0000');
  return createHash('sha256').update(payload, 'utf8').digest();
}

export async function appendAudit(
  client: PoolClient,
  entry: AuditEntry,
): Promise<{ id: string; hash: string }> {
  const orgId = await requireOrgId(client);

  // Serialise appends per organisation. Without this, two concurrent writes
  // would both chain off the same predecessor and fork the history.
  await client.query('select pg_advisory_xact_lock(hashtext($1))', [`audit:${orgId}`]);

  const prev = await client.query<{ hash: Buffer | null }>('select hash from audit_logs order by id desc limit 1');
  const prevHash = prev.rows[0]?.hash ?? null;

  const clock = await client.query<{ ts: Date }>('select clock_timestamp() as ts');
  const ts = clock.rows[0]!.ts;

  const row: DigestibleRow = {
    actor_type: entry.actorType,
    actor_id: entry.actorId ?? null,
    action: entry.action,
    resource_type: entry.resourceType ?? null,
    resource_id: entry.resourceId ?? null,
    outcome: entry.outcome ?? 'ok',
    ip: normalizeIp(entry.ip ?? null),
    user_agent: entry.userAgent ?? null,
    meta: entry.meta ?? {},
  };
  const hash = digest(row, prevHash ? prevHash.toString('hex') : null, ts.getTime());

  const inserted = await client.query<{ id: string }>(
    `insert into audit_logs
       (organization_id, ts, actor_type, actor_id, action, resource_type, resource_id,
        outcome, ip, user_agent, meta, prev_hash, hash)
     values (app.current_org(), $1, $2, $3, $4, $5, $6, $7, $8::inet, $9, $10::jsonb, $11, $12)
     returning id`,
    [
      ts,
      row.actor_type,
      row.actor_id,
      row.action,
      row.resource_type,
      row.resource_id,
      row.outcome,
      row.ip,
      row.user_agent,
      JSON.stringify(row.meta),
      prevHash,
      hash,
    ],
  );

  return { id: inserted.rows[0]!.id, hash: hash.toString('hex') };
}

/**
 * Recomputes the whole chain visible in the current tenant context.
 * Call it inside `withTenant` (or as an admin connection for forensics).
 */
export async function verifyAuditChain(client: PoolClient): Promise<ChainVerification> {
  const { rows } = await client.query<AuditRow>(
    `select id, ts, actor_type, actor_id, action, resource_type, resource_id,
            outcome, ip, user_agent, meta, prev_hash, hash
     from audit_logs order by id`,
  );

  let previous: Buffer | null = null;
  for (const row of rows) {
    const expectedPrev: string | null = previous === null ? null : previous.toString('hex');
    const storedPrev: string | null = row.prev_hash === null ? null : row.prev_hash.toString('hex');
    if (storedPrev !== expectedPrev) {
      return { valid: false, rows: rows.length, brokenAtRowId: row.id, reason: 'prev_hash mismatch' };
    }
    if (!row.hash) {
      return { valid: false, rows: rows.length, brokenAtRowId: row.id, reason: 'missing hash' };
    }
    if (!digest(row, expectedPrev, row.ts.getTime()).equals(row.hash)) {
      return { valid: false, rows: rows.length, brokenAtRowId: row.id, reason: 'hash mismatch' };
    }
    previous = row.hash;
  }
  return { valid: true, rows: rows.length, brokenAtRowId: null, reason: null };
}

/** `::ffff:127.0.0.1` and `127.0.0.1` must digest identically. */
export function normalizeIp(ip: string | null): string | null {
  if (!ip) return null;
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}
