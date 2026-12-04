import { expectedVersion } from '@gaas/db/migrate';
import { sendJson, sendOk } from '../http/respond.js';
import type { Route } from '../http/router.js';

export const healthRoutes: Route[] = [
  {
    method: 'GET',
    path: '/healthz',
    auth: 'public',
    handler: async ({ res }) => {
      // Liveness only: must not touch the database, or a DB blip kills pods.
      sendJson(res, 200, { ok: true, data: { status: 'ok' } });
    },
  },
  {
    method: 'GET',
    path: '/readyz',
    auth: 'public',
    handler: async ({ res, pool, rootDir, config }) => {
      try {
        const expected = await expectedVersion(rootDir);
        const { rows } = await pool.query<{ version: string | null }>(
          'select max(version) as version from public.schema_migrations',
        );
        const applied = rows[0]?.version ?? null;
        if (applied !== expected) {
          sendJson(res, 503, {
            ok: false,
            error: {
              code: 'not_ready',
              message: 'database schema is not at the expected migration version',
              applied,
              expected,
            },
          });
          return;
        }
        sendOk(res, { status: 'ready', migration: applied, env: config.env });
      } catch {
        // Never surface driver/connection detail on an unauthenticated probe.
        sendJson(res, 503, {
          ok: false,
          error: { code: 'not_ready', message: 'database unavailable' },
        });
      }
    },
  },
];
