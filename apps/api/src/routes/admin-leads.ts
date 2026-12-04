import { requirePermission } from '@gaas/auth';
import type { PoolClient } from '@gaas/db';
import { appendAudit } from '@gaas/db/audit';
import {
  badRequest,
  notFound,
  requireObject,
  requireOneOf,
  requireString,
  requireUuid,
} from '@gaas/shared';
import { sendOk } from '../http/respond.js';
import { requireSession, type RequestContext, type Route } from '../http/router.js';
import { LEAD_TYPES } from './leads.js';

/**
 * Authenticated lead administration.
 *
 * Leads are platform-level records written by the public form. The runtime role
 * that serves that form is insert-only (migration 0004/0005); these routes use
 * the separate, NOINHERIT `gaas_lead_admin` role inside an explicit
 * `set local role`, so read/update access exists only where an authenticated
 * member with `lead.read` / `lead.manage` is already behind it.
 *
 * Every mutation is written to the hash-chained audit log. Applicant details
 * never appear in logs: audit metadata carries the lead id and the names of
 * the fields that changed, nothing else.
 */
const LEAD_STATUSES = ['new', 'reviewing', 'contacted', 'qualified', 'closed', 'spam'] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Columns an administrator may see. `dedupe_hash` and `source_ip` are internal. */
const LEAD_COLUMNS = `l.id, l.created_at, l.updated_at, l.type, l.status,
       l.language_code, l.language_name, l.subdomain, l.membership_type,
       l.name, l.email, l.phone, l.location, l.contact_person, l.website_url,
       l.message, l.details, l.consent, l.assigned_to, l.follow_up_at,
       l.follow_up_note, l.last_contacted_at, l.updated_by`;

/**
 * `set local role` is transaction-scoped, so it is always paired with a reset:
 * the audit append that follows must run as the ordinary app role.
 */
async function runAsLeadAdmin<T>(client: PoolClient, fn: () => Promise<T>): Promise<T> {
  await client.query('set local role gaas_lead_admin');
  try {
    return await fn();
  } finally {
    try {
      await client.query('reset role');
    } catch {
      // The transaction is already failing; rollback restores the role.
    }
  }
}

function withLeadRead<T>(ctx: RequestContext, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  return ctx.tenant((client) => runAsLeadAdmin(client, () => fn(client)));
}

function intParam(url: URL, name: string, fallback: number, min: number, max: number): number {
  const raw = url.searchParams.get(name);
  if (raw === null || raw === '') return fallback;
  if (!/^\d{1,7}$/.test(raw)) throw badRequest(`${name} must be a positive integer`);
  const value = Number(raw);
  if (value < min || value > max) throw badRequest(`${name} must be between ${min} and ${max}`);
  return value;
}

function parseTimestamp(value: unknown, field: string): Date | null {
  if (value === null) return null;
  const raw = requireString(value, field, { max: 40 });
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) throw badRequest(`${field} must be an ISO-8601 timestamp`);
  return parsed;
}

export const adminLeadRoutes: Route[] = [
  {
    method: 'GET',
    path: '/v1/leads',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'lead.read');

      const limit = intParam(ctx.url, 'limit', 25, 1, 100);
      const offset = intParam(ctx.url, 'offset', 0, 0, 100_000);
      const status = ctx.url.searchParams.get('status');
      const type = ctx.url.searchParams.get('type');
      const language = ctx.url.searchParams.get('language');
      const assignedTo = ctx.url.searchParams.get('assignedTo');
      const search = ctx.url.searchParams.get('q')?.trim() ?? '';

      if (status !== null && !(LEAD_STATUSES as readonly string[]).includes(status)) {
        throw badRequest(`status must be one of: ${LEAD_STATUSES.join(', ')}`);
      }
      if (type !== null && !(LEAD_TYPES as readonly string[]).includes(type)) {
        throw badRequest(`type must be one of: ${LEAD_TYPES.join(', ')}`);
      }
      if (language !== null && !/^[a-z]{2}$/.test(language)) {
        throw badRequest('language must be a two-letter code');
      }
      if (assignedTo !== null && !UUID_RE.test(assignedTo)) {
        throw badRequest('assignedTo must be a uuid');
      }
      if (search.length > 120) throw badRequest('q must be at most 120 characters');

      const where: string[] = [];
      const values: unknown[] = [];
      const bind = (value: unknown): string => {
        values.push(value);
        return `$${values.length}`;
      };

      if (status) where.push(`l.status = ${bind(status)}`);
      if (type) where.push(`l.type = ${bind(type)}`);
      if (language) where.push(`l.language_code = ${bind(language)}`);
      if (assignedTo) where.push(`l.assigned_to = ${bind(assignedTo)}`);
      if (search) {
        const pattern = `%${search}%`;
        const placeholder = bind(pattern);
        where.push(
          `(l.name ilike ${placeholder}
            or l.email ilike ${placeholder}
            or coalesce(l.message, '') ilike ${placeholder}
            or coalesce(l.details->>'organization', '') ilike ${placeholder}
            or coalesce(l.location, '') ilike ${placeholder})`,
        );
      }

      const filter = where.length > 0 ? ` where ${where.join(' and ')}` : '';
      const { leads, total } = await withLeadRead(ctx, async (client) => {
        const counted = await client.query<{ total: number }>(
          `select count(*)::int as total from public.leads l${filter}`,
          values,
        );
        const rows = await client.query(
          `select ${LEAD_COLUMNS}
             from public.leads l${filter}
            order by l.created_at desc, l.id desc
            limit $${values.length + 1} offset $${values.length + 2}`,
          [...values, limit, offset],
        );
        return { leads: rows.rows, total: counted.rows[0]?.total ?? 0 };
      });

      sendOk(ctx.res, {
        leads,
        pagination: { limit, offset, total, hasMore: offset + leads.length < total },
      });
    },
  },
  {
    method: 'GET',
    path: '/v1/leads/:leadId',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'lead.read');
      const leadId = requireUuid(ctx.params.leadId, 'leadId');

      const result = await withLeadRead(ctx, async (client) => {
        const lead = await client.query(
          `select ${LEAD_COLUMNS} from public.leads l where l.id = $1`,
          [leadId],
        );
        const row = lead.rows[0];
        if (!row) throw notFound('lead not found');

        const notes = await client.query(
          `select id, author_user_id, body, created_at
             from public.lead_notes
            where lead_id = $1
            order by created_at desc, id desc`,
          [leadId],
        );
        return { lead: row, notes: notes.rows };
      });

      sendOk(ctx.res, result);
    },
  },
  {
    method: 'PATCH',
    path: '/v1/leads/:leadId',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'lead.manage');
      const leadId = requireUuid(ctx.params.leadId, 'leadId');
      const body = requireObject(ctx.body);

      const status =
        body.status === undefined ? undefined : requireOneOf(body.status, 'status', LEAD_STATUSES);
      const assignedTo =
        body.assignedTo === undefined
          ? undefined
          : body.assignedTo === null
            ? null
            : requireUuid(body.assignedTo, 'assignedTo');
      const followUpAt =
        body.followUpAt === undefined ? undefined : parseTimestamp(body.followUpAt, 'followUpAt');
      const followUpNote =
        body.followUpNote === undefined
          ? undefined
          : body.followUpNote === null
            ? null
            : requireString(body.followUpNote, 'followUpNote', { max: 2000 });

      const changed = [
        ...(status === undefined ? [] : ['status']),
        ...(assignedTo === undefined ? [] : ['assignedTo']),
        ...(followUpAt === undefined ? [] : ['followUpAt']),
        ...(followUpNote === undefined ? [] : ['followUpNote']),
      ];
      if (changed.length === 0) throw badRequest('no updatable fields supplied');

      const updated = await ctx.tenant(async (client) => {
        if (assignedTo) {
          // An assignee must be an active member of the acting organisation.
          const member = await client.query(
            `select 1 from memberships where user_id = $1 and status = 'active' limit 1`,
            [assignedTo],
          );
          if ((member.rowCount ?? 0) === 0) {
            throw badRequest('assignedTo must be an active member of this organization');
          }
        }

        const sets: string[] = [];
        const values: unknown[] = [];
        const bind = (value: unknown): string => {
          values.push(value);
          return `$${values.length}`;
        };

        if (status !== undefined) {
          sets.push(`status = ${bind(status)}`);
          if (status === 'contacted') sets.push('last_contacted_at = now()');
        }
        if (assignedTo !== undefined) sets.push(`assigned_to = ${bind(assignedTo)}`);
        if (followUpAt !== undefined) sets.push(`follow_up_at = ${bind(followUpAt)}`);
        if (followUpNote !== undefined) sets.push(`follow_up_note = ${bind(followUpNote)}`);
        sets.push(`updated_by = ${bind(session.userId)}`);

        const idPlaceholder = bind(leadId);
        const row = await runAsLeadAdmin(client, async () => {
          const result = await client.query(
            `update public.leads
                set ${sets.join(', ')}
              where id = ${idPlaceholder}
              returning ${LEAD_COLUMNS.replaceAll('l.', '')}`,
            values,
          );
          return result.rows[0];
        });
        if (!row) throw notFound('lead not found');

        await appendAudit(client, {
          actorType: 'user',
          actorId: session.userId,
          action: 'lead.update',
          resourceType: 'lead',
          resourceId: leadId,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          meta: { changed },
        });

        return row;
      });

      sendOk(ctx.res, { lead: updated });
    },
  },
  {
    method: 'POST',
    path: '/v1/leads/:leadId/notes',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'lead.manage');
      const leadId = requireUuid(ctx.params.leadId, 'leadId');
      const body = requireObject(ctx.body);
      const note = requireString(body.note, 'note', { max: 4000 });

      const created = await ctx.tenant(async (client) => {
        const row = await runAsLeadAdmin(client, async () => {
          const exists = await client.query('select 1 from public.leads where id = $1', [leadId]);
          if ((exists.rowCount ?? 0) === 0) throw notFound('lead not found');

          const inserted = await client.query(
            `insert into public.lead_notes (lead_id, author_user_id, body)
             values ($1, $2, $3)
             returning id, lead_id, author_user_id, body, created_at`,
            [leadId, session.userId, note],
          );
          return inserted.rows[0];
        });

        await appendAudit(client, {
          actorType: 'user',
          actorId: session.userId,
          action: 'lead.note_added',
          resourceType: 'lead',
          resourceId: leadId,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          // The note body may itself contain applicant data; log only its size.
          meta: { length: note.length },
        });

        return row;
      });

      sendOk(ctx.res, { note: created }, 201);
    },
  },
];
