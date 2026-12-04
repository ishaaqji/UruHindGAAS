import { requirePermission } from '@gaas/auth';
import { appendAudit } from '@gaas/db/audit';
import { notFound, requireObject, requireSlug, requireString, requireUuid } from '@gaas/shared';
import { sendOk } from '../http/respond.js';
import { requireSession, type Route } from '../http/router.js';

/**
 * Phase 1 scope: the registry surface exists only to prove tenant-scoped writes
 * and RBAC end to end. Versions, publishing and eval gates are Phase 2.
 * `organization_id` is always `app.current_org()` — never taken from the body.
 */
export const agentRoutes: Route[] = [
  {
    method: 'GET',
    path: '/v1/agents',
    auth: 'session',
    handler: async (ctx) => {
      requireSession(ctx);
      const agents = await ctx.tenant(async (client) => {
        const { rows } = await client.query(
          `select a.id, a.slug, a.name, a.status, a.created_at, v.version as current_version
             from agents a
             left join agent_versions v on v.id = a.current_version_id
            order by a.created_at desc`,
        );
        return rows;
      });
      sendOk(ctx.res, { agents });
    },
  },
  {
    method: 'POST',
    path: '/v1/agents',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'agent.publish');
      const body = requireObject(ctx.body);

      const agent = await ctx.tenant(async (client) => {
        const inserted = await client.query<{ id: string; slug: string; name: string; status: string }>(
          `insert into agents (organization_id, slug, name, created_by)
           values (app.current_org(), $1, $2, $3)
           returning id, slug, name, status`,
          [
            requireSlug(body.slug, 'slug'),
            requireString(body.name, 'name', { max: 120 }),
            session.userId,
          ],
        );
        const row = inserted.rows[0]!;
        await appendAudit(client, {
          actorType: 'user',
          actorId: session.userId,
          action: 'agent.create',
          resourceType: 'agent',
          resourceId: row.id,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          meta: { slug: row.slug },
        });
        return row;
      });

      sendOk(ctx.res, { agent }, 201);
    },
  },
  {
    method: 'GET',
    path: '/v1/agents/:agentId',
    auth: 'session',
    handler: async (ctx) => {
      requireSession(ctx);
      const agentId = requireUuid(ctx.params.agentId, 'agentId');
      const agent = await ctx.tenant(async (client) => {
        const { rows } = await client.query(
          `select a.id, a.slug, a.name, a.status, a.created_at, a.updated_at,
                  v.version as current_version, v.purpose
             from agents a
             left join agent_versions v on v.id = a.current_version_id
            where a.id = $1`,
          [agentId],
        );
        return rows[0] ?? null;
      });
      if (!agent) throw notFound('agent not found');
      sendOk(ctx.res, { agent });
    },
  },
];
