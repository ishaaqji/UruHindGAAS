export type AppEnv = 'development' | 'test' | 'production';

import { parseTrustedProxies } from './http/client-ip.js';

export interface Config {
  env: AppEnv;
  host: string;
  port: number;
  databaseUrl: string;
  /** Peers whose X-Forwarded-For header is allowed to name the client. */
  trustedProxies: string[];
  sessionTtlHours: number;
  loginMaxFailures: number;
  loginLockMinutes: number;
  maxBodyBytes: number;
}

function positiveInt(raw: string | undefined, fallback: number, name: string, allowZero = false): number {
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  const floor = allowZero ? 0 : 1;
  if (!Number.isInteger(value) || value < floor) {
    throw new Error(`${name} must be an integer >= ${floor}`);
  }
  return value;
}

/** Fail fast on boot rather than at the first request. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required (connect as the RLS-scoped app role)');

  const appEnv = env.NODE_ENV;
  const resolvedEnv: AppEnv =
    appEnv === 'production' || appEnv === 'test' || appEnv === 'development' ? appEnv : 'development';

  return {
    env: resolvedEnv,
    host: env.HOST ?? '127.0.0.1',
    port: positiveInt(env.PORT, 3000, 'PORT', true),
    databaseUrl,
    trustedProxies: parseTrustedProxies(env.TRUSTED_PROXIES),
    sessionTtlHours: positiveInt(env.SESSION_TTL_HOURS, 12, 'SESSION_TTL_HOURS'),
    loginMaxFailures: positiveInt(env.LOGIN_MAX_FAILURES, 5, 'LOGIN_MAX_FAILURES'),
    loginLockMinutes: positiveInt(env.LOGIN_LOCK_MINUTES, 15, 'LOGIN_LOCK_MINUTES'),
    maxBodyBytes: positiveInt(env.MAX_BODY_BYTES, 65_536, 'MAX_BODY_BYTES'),
  };
}
