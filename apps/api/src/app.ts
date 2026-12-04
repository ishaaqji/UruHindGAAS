import { randomUUID } from 'node:crypto';
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { withContext, type Pool } from '@gaas/db';
import {
  HttpError,
  badRequest,
  conflict,
  forbidden,
  internalError,
  notFound,
  unauthorized,
} from '@gaas/shared';
import type { Config } from './config.js';
import { resolveClientIp } from './http/client-ip.js';
import { sendError } from './http/respond.js';
import { matchRoute, type RequestContext, type Route } from './http/router.js';
import type { Logger } from './logger.js';
import { authenticate } from './services/session.js';
import { adminLeadRoutes } from './routes/admin-leads.js';
import { agentRoutes } from './routes/agents.js';
import { auditRoutes } from './routes/audit.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { leadRoutes } from './routes/leads.js';
import { memberRoutes } from './routes/members.js';

export interface AppDeps {
  pool: Pool;
  config: Config;
  logger: Logger;
  rootDir?: string;
}

export function appRoutes(): Route[] {
  return [
    ...healthRoutes,
    ...authRoutes,
    ...memberRoutes,
    ...agentRoutes,
    ...auditRoutes,
    ...leadRoutes,
    ...adminLeadRoutes,
  ];
}

export function createApp(deps: AppDeps): http.RequestListener {
  const rootDir = deps.rootDir ?? process.cwd();
  const routes = appRoutes();

  return (req, res) => {
    void handle(req, res, { ...deps, rootDir, routes });
  };
}

type Env = AppDeps & { rootDir: string; routes: Route[] };

async function handle(req: IncomingMessage, res: ServerResponse, env: Env): Promise<void> {
  const requestId = randomUUID();
  const startedAt = Date.now();
  let path = req.url ?? '/';
  let orgId: string | undefined;

  res.setHeader('x-request-id', requestId);
  res.on('finish', () => {
    env.logger.info('http.request', {
      requestId,
      method: req.method,
      path,
      status: res.statusCode,
      ms: Date.now() - startedAt,
      orgId,
    });
  });

  let url: URL;
  try {
    url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  } catch {
    sendError(res, badRequest('invalid request url'), requestId);
    return;
  }
  path = url.pathname;

  const match = matchRoute(env.routes, req.method, url.pathname);
  if (!match) {
    sendError(res, notFound('no such endpoint'), requestId);
    return;
  }

  try {
    const body = req.method === 'GET' ? undefined : await readJsonBody(req, env.config.maxBodyBytes);

    const session =
      match.route.auth === 'session'
        ? await authenticate(env.pool, bearerToken(req.headers.authorization))
        : undefined;
    orgId = session?.orgId;

    const ctx: RequestContext = {
      req,
      res,
      url,
      params: match.params,
      body,
      requestId,
      // Trusted-proxy aware: a direct caller's X-Forwarded-For is ignored.
      ip: resolveClientIp(
        req.socket.remoteAddress ?? null,
        req.headers['x-forwarded-for'],
        env.config.trustedProxies,
      ),
      userAgent: headerText(req.headers['user-agent']),
      session,
      config: env.config,
      logger: env.logger,
      pool: env.pool,
      rootDir: env.rootDir,
      tenant: async (fn) => {
        if (!session) throw unauthorized();
        return withContext(env.pool, { orgId: session.orgId, userId: session.userId }, fn);
      },
    };

    await match.route.handler(ctx);
  } catch (error) {
    const httpError = toHttpError(error);
    if (httpError.code === 'internal_error' || httpError.status >= 500) {
      const cause = error as { message?: string; stack?: string; code?: string };
      env.logger.error('http.unhandled_error', {
        requestId,
        path,
        message: cause.message,
        code: cause.code,
        stack: cause.stack,
      });
    }
    if (!res.headersSent) sendError(res, httpError, requestId);
    else res.end();
  }
}

const JSON_TYPE_RE = /^application\/json\b/i;

async function readJsonBody(req: IncomingMessage, maxBytes: number): Promise<unknown> {
  const contentType = headerText(req.headers['content-type']) ?? '';
  if (!JSON_TYPE_RE.test(contentType)) {
    throw new HttpError(415, 'unsupported_media_type', 'content-type must be application/json');
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk as Uint8Array);
    size += buffer.length;
    if (size > maxBytes) {
      throw new HttpError(413, 'payload_too_large', `request body exceeds ${maxBytes} bytes`);
    }
    chunks.push(buffer);
  }

  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_json', 'request body must be valid JSON');
  }
}

function bearerToken(header: string | string[] | undefined): string | null {
  const value = headerText(header);
  if (!value) return null;
  const match = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(value.trim());
  return match ? (match[1] ?? null) : null;
}

function headerText(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/**
 * Postgres and runtime failures are mapped to a small, stable vocabulary.
 * SQL text and constraint names never reach the client.
 */
function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  const code = (error as { code?: string }).code;

  switch (code) {
    case '23505':
      return conflict('record already exists');
    case '23503':
      return badRequest('referenced record does not exist');
    case '22P02':
      return badRequest('invalid input syntax');
    case '42501':
      // Row-level security refused the write: the request tried to act outside
      // its tenant. Treat it as forbidden, never as a server error.
      return forbidden('operation not permitted for this tenant');
    default:
      return internalError();
  }
}
