import http from 'node:http';
import { createPool } from '@gaas/db';
import { expectedVersion } from '@gaas/db/migrate';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';

const config = loadConfig();
const logger = createLogger(config.env === 'production' ? 'info' : 'debug');
const pool = createPool({ connectionString: config.databaseUrl, applicationName: 'gaas-api' });

// Refuse to serve traffic against a schema this build does not expect: a
// half-migrated database is a security bug, not a warning.
const expected = await expectedVersion(process.cwd());
const appliedRow = await pool.query<{ version: string | null }>(
  'select max(version) as version from public.schema_migrations',
);
const applied = appliedRow.rows[0]?.version ?? null;
if (applied !== expected) {
  logger.error('schema.out_of_date', { applied, expected });
  await pool.end();
  process.exit(1);
}
logger.info('schema.ready', { migration: applied });

const server = http.createServer(createApp({ pool, config, logger, rootDir: process.cwd() }));
server.listen(config.port, config.host, () => {
  logger.info('api.listening', { host: config.host, port: config.port, env: config.env });
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('api.shutdown', { signal });
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
