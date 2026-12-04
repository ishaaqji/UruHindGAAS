import { requirePermission } from '@gaas/auth';
import { verifyAuditChain } from '@gaas/db/audit';
import { sendOk } from '../http/respond.js';
import { requireSession, type Route } from '../http/router.js';

export const auditRoutes: Route[] = [
  {
    method: 'GET',
    path: '/v1/audit',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'audit.read');

      const requested = Number(ctx.url.searchParams.get('limit') ?? '50');
      const limit = Number.isInteger(requested) && requested > 0 && requested <= 200 ? requested : 50;

      const entries = await ctx.tenant(async (client) => {
        const { rows } = await client.query(
          `select id, ts, actor_type, actor_id, action, resource_type, resource_id,
                  outcome, ip, user_agent, meta, encode(hash, 'hex') as hash
             from audit_logs
            order by id desc
            limit $1`,
          [limit],
        );
        return rows;
      });

      sendOk(ctx.res, { entries, limit });
    },
  },
  {
    method: 'GET',
    path: '/v1/audit/verify',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'audit.read');
      const result = await ctx.tenant((client) => verifyAuditChain(client));
      sendOk(ctx.res, result);
    },
  },
];
