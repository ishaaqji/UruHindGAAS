import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool, PoolClient } from '@gaas/db';
import { unauthorized } from '@gaas/shared';
import type { Config } from '../config.js';
import type { Logger } from '../logger.js';
import type { SessionInfo } from '../services/session.js';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface RequestContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  body: unknown;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
  session: SessionInfo | undefined;
  config: Config;
  logger: Logger;
  pool: Pool;
  rootDir: string;
  /** Runs a callback inside a transaction pinned to the session's tenant. */
  tenant<T>(fn: (client: PoolClient) => Promise<T>): Promise<T>;
}

export interface Route {
  method: HttpMethod;
  path: string;
  auth: 'public' | 'session';
  handler: (ctx: RequestContext) => Promise<void>;
}

export function requireSession(ctx: RequestContext): SessionInfo {
  if (!ctx.session) throw unauthorized();
  return ctx.session;
}

export interface RouteMatch {
  route: Route;
  params: Record<string, string>;
}

function segments(path: string): string[] {
  return path.split('/').filter((part) => part.length > 0);
}

export function matchRoute(
  routes: readonly Route[],
  method: string | undefined,
  pathname: string,
): RouteMatch | null {
  if (!method) return null;
  const actual = segments(pathname);

  for (const route of routes) {
    if (route.method !== method) continue;
    const expected = segments(route.path);
    if (expected.length !== actual.length) continue;

    const params: Record<string, string> = {};
    let matched = true;
    for (let index = 0; index < expected.length; index += 1) {
      const pattern = expected[index]!;
      const value = actual[index]!;
      if (pattern.startsWith(':')) {
        params[pattern.slice(1)] = decodeURIComponent(value);
        continue;
      }
      if (pattern !== value) {
        matched = false;
        break;
      }
    }
    if (matched) return { route, params };
  }
  return null;
}
