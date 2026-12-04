import { createPool } from '@gaas/db';
import { expectedVersion } from '@gaas/db/migrate';
import { createGateway } from '@gaas/gateway';
import { createLogger } from '@gaas/shared/logger';
import { loadWorkerConfig } from './config.js';
import { Worker } from './worker.js';

const config = loadWorkerConfig();
const logger = createLogger(config.env === 'production' ? 'info' : 'debug', {
  service: 'gaas-worker',
  workerId: config.workerId,
});

const pool = createPool({ connectionString: config.databaseUrl, applicationName: 'gaas-worker' });

// Same rule as the API: never take work against a schema this build does not
// understand, and never fall back to "probably fine".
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

const gateway = createGateway({
  provider: config.model.kind,
  attempts: config.gatewayAttempts,
  timeoutMs: config.modelTimeoutMs,
  ...(config.model.kind === 'scripted'
    ? { script: config.model.script }
    : { openai: { baseUrl: config.model.baseUrl, apiKey: config.model.apiKey } }),
});

const worker = new Worker({
  pool,
  gateway,
  logger,
  workerId: config.workerId,
  leaseSeconds: config.leaseSeconds,
  pollMs: config.pollMs,
  reapIntervalMs: config.reapIntervalMs,
  maxSteps: config.maxSteps,
  maxCostPaise: config.maxCostPaise,
  promptCharLimit: config.promptCharLimit,
});

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info('worker.shutdown', { signal });
  await worker.stop();
  await pool.end();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

logger.info('worker.started', {
  env: config.env,
  provider: config.model.kind,
  leaseSeconds: config.leaseSeconds,
  maxSteps: config.maxSteps,
  maxCostPaise: config.maxCostPaise,
});

await worker.run();
await pool.end();
process.exit(0);
