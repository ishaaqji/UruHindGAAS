import { randomUUID } from 'node:crypto';
import { ASSIGNABLE_ROLES, newId, requirePermission } from '@gaas/auth';
import { appendAudit } from '@gaas/db/audit';
import {
  conflict,
  forbidden,
  notFound,
  optionalString,
  requireEmail,
  requireObject,
  requireOneOf,
  requireUuid,
} from '@gaas/shared';
import { sendOk } from '../http/respond.js';
import { requireSession, type Route } from '../http/router.js';

export const memberRoutes: Route[] = [
  {
    method: 'GET',
    path: '/v1/members',
    auth: 'session',
    handler: async (ctx) => {
      requireSession(ctx);
      const members = await ctx.tenant(async (client) => {
        const { rows } = await client.query(
          `select m.id, u.email, u.full_name, m.role, m.status, m.created_at
             from memberships m
             join users u on u.id = m.user_id
            order by m.created_at`,
        );
        return rows;
      });
      sendOk(ctx.res, { members });
    },
  },
  {
    method: 'POST',
    path: '/v1/members/invite',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'org.manage');
      const body = requireObject(ctx.body);
      const email = requireEmail(body.email);
      const role = requireOneOf(body.role ?? 'operator', 'role', ASSIGNABLE_ROLES);
      const fullName = optionalString(body.fullName, 'fullName', 120);

      if (role === 'admin' && session.role !== 'owner') {
        throw forbidden('only the owner can grant the admin role', 'insufficient_permission');
      }

      const member = await ctx.tenant(async (client) => {
        const existing = await client.query<{ id: string }>(
          'select id from users where lower(email) = lower($1)',
          [email],
        );
        const userId = existing.rows[0]?.id ?? newId();
        if (!existing.rows[0]) {
          await client.query('insert into users (id, email, full_name) values ($1, $2, $3)', [
            userId,
            email,
            fullName,
          ]);
        }

        const membershipId = randomUUID();
        const inserted = await client.query<{ id: string }>(
          `insert into memberships (id, organization_id, user_id, role, status)
           values ($1, app.current_org(), $2, $3, 'invited')
           returning id`,
          [membershipId, userId, role],
        );

        await appendAudit(client, {
          actorType: 'user',
          actorId: session.userId,
          action: 'member.invite',
          resourceType: 'membership',
          resourceId: inserted.rows[0]!.id,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          meta: { email, role },
        });
        return { id: inserted.rows[0]!.id, email, role, status: 'invited' };
      });

      sendOk(ctx.res, { member }, 201);
    },
  },
  {
    method: 'PATCH',
    path: '/v1/members/:memberId',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      requirePermission(session.permissions, 'org.manage');
      const memberId = requireUuid(ctx.params.memberId, 'memberId');
      const body = requireObject(ctx.body);
      const role = requireOneOf(body.role, 'role', ASSIGNABLE_ROLES);

      const updated = await ctx.tenant(async (client) => {
        const target = await client.query<{ id: string; role: string; user_id: string }>(
          'select id, role, user_id from memberships where id = $1',
          [memberId],
        );
        const member = target.rows[0];
        // RLS makes another tenant's membership indistinguishable from a missing one.
        if (!member) throw notFound('member not found');
        if (member.role === 'owner') throw conflict('the owner role cannot be changed through the API');
        if (member.user_id === session.userId) throw conflict('you cannot change your own role');
        if (role === 'admin' && session.role !== 'owner') {
          throw forbidden('only the owner can grant the admin role', 'insufficient_permission');
        }

        await client.query('update memberships set role = $2 where id = $1', [memberId, role]);
        await appendAudit(client, {
          actorType: 'user',
          actorId: session.userId,
          action: 'member.role_change',
          resourceType: 'membership',
          resourceId: memberId,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          meta: { from: member.role, to: role },
        });
        return { id: memberId, role };
      });

      sendOk(ctx.res, { member: updated });
    },
  },
];
