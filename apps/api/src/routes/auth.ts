import { optionalString, requireEmail, requireObject, requireSlug, requireString } from '@gaas/shared';
import { sendOk } from '../http/respond.js';
import { requireSession, type Route } from '../http/router.js';
import { login, logout, signup, type SessionInfo } from '../services/session.js';

function publicView(session: SessionInfo): Record<string, unknown> {
  return {
    user: { id: session.userId },
    organization: { id: session.orgId, name: session.orgName },
    member: { id: session.memberId, role: session.role },
    permissions: session.permissions,
  };
}

export const authRoutes: Route[] = [
  {
    method: 'POST',
    path: '/v1/auth/signup',
    auth: 'public',
    handler: async (ctx) => {
      const body = requireObject(ctx.body);
      const result = await signup(
        ctx.pool,
        ctx.config,
        {
          orgName: requireString(body.organizationName, 'organizationName', { max: 120 }),
          slug: requireSlug(body.slug, 'slug'),
          email: requireEmail(body.email),
          password: requireString(body.password, 'password', { max: 200, trim: false }),
          fullName: optionalString(body.fullName, 'fullName', 120),
        },
        { ip: ctx.ip, userAgent: ctx.userAgent },
      );

      sendOk(
        ctx.res,
        {
          token: result.token,
          expiresAt: result.expiresAt.toISOString(),
          ...publicView(result.session),
        },
        201,
      );
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/login',
    auth: 'public',
    handler: async (ctx) => {
      const body = requireObject(ctx.body);
      const result = await login(
        ctx.pool,
        ctx.config,
        {
          email: requireEmail(body.email),
          password: requireString(body.password, 'password', { max: 200, trim: false }),
        },
        { ip: ctx.ip, userAgent: ctx.userAgent },
      );

      sendOk(ctx.res, {
        token: result.token,
        expiresAt: result.expiresAt.toISOString(),
        ...publicView(result.session),
      });
    },
  },
  {
    method: 'POST',
    path: '/v1/auth/logout',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      await logout(ctx.pool, session, { ip: ctx.ip, userAgent: ctx.userAgent });
      sendOk(ctx.res, { loggedOut: true });
    },
  },
  {
    method: 'GET',
    path: '/v1/me',
    auth: 'session',
    handler: async (ctx) => {
      const session = requireSession(ctx);
      const profile = await ctx.tenant(async (client) => {
        const { rows } = await client.query<{ email: string; full_name: string | null }>(
          'select email, full_name from users where id = $1',
          [session.userId],
        );
        return rows[0] ?? null;
      });

      sendOk(ctx.res, {
        ...publicView(session),
        user: { id: session.userId, email: profile?.email ?? null, fullName: profile?.full_name ?? null },
        session: { id: session.sessionId, orgStatus: session.orgStatus },
      });
    },
  },
];
