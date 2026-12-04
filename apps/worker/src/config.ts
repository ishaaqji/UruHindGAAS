import type { ScriptedTurn } from '@gaas/gateway';

export type AppEnv = 'development' | 'test' | 'production';

export type ModelConfig =
  | { kind: 'scripted'; script: ScriptedTurn[] }
  | { kind: 'openai'; baseUrl: string; apiKey: string };

export interface WorkerConfig {
  env: AppEnv;
  databaseUrl: string;
  workerId: string;
  leaseSeconds: number;
  pollMs: number;
  reapIntervalMs: number;
  maxSteps: number;
  maxCostPaise: number;
  promptCharLimit: number;
  gatewayAttempts: number;
  modelTimeoutMs: number;
  model: ModelConfig;
}

function positiveInt(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be an integer >= 1`);
  return value;
}

/** Fail fast on boot rather than at the first claimed task. */
export function loadWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required (connect as the RLS-scoped app role)');
  }

  const rawEnv = env.NODE_ENV;
  const resolvedEnv: AppEnv =
    rawEnv === 'production' || rawEnv === 'test' || rawEnv === 'development' ? rawEnv : 'development';

  const provider = env.MODEL_PROVIDER ?? (resolvedEnv === 'production' ? 'openai' : 'scripted');
  let model: ModelConfig;
  if (provider === 'scripted') {
    model = { kind: 'scripted', script: parseScript(env.MODEL_SCRIPT) };
  } else if (provider === 'openai') {
    const baseUrl = env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1';
    const apiKey = env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is required when MODEL_PROVIDER=openai');
    model = { kind: 'openai', baseUrl, apiKey };
  } else {
    throw new Error(`MODEL_PROVIDER must be 'scripted' or 'openai', got '${provider}'`);
  }

  return {
    env: resolvedEnv,
    databaseUrl,
    workerId: env.WORKER_ID ?? `worker-${process.pid}`,
    leaseSeconds: positiveInt(env.WORKER_LEASE_SECONDS, 60, 'WORKER_LEASE_SECONDS'),
    pollMs: positiveInt(env.WORKER_POLL_MS, 500, 'WORKER_POLL_MS'),
    reapIntervalMs: positiveInt(env.WORKER_REAP_INTERVAL_MS, 15_000, 'WORKER_REAP_INTERVAL_MS'),
    maxSteps: positiveInt(env.WORKER_MAX_STEPS, 12, 'WORKER_MAX_STEPS'),
    maxCostPaise: positiveInt(env.WORKER_MAX_COST_PAISE, 5_000, 'WORKER_MAX_COST_PAISE'),
    promptCharLimit: positiveInt(env.WORKER_PROMPT_CHAR_LIMIT, 8_000, 'WORKER_PROMPT_CHAR_LIMIT'),
    gatewayAttempts: positiveInt(env.MODEL_ATTEMPTS, 2, 'MODEL_ATTEMPTS'),
    modelTimeoutMs: positiveInt(env.MODEL_TIMEOUT_MS, 60_000, 'MODEL_TIMEOUT_MS'),
    model,
  };
}

function parseScript(raw: string | undefined): ScriptedTurn[] {
  if (raw === undefined || raw.trim() === '') {
    return [{ text: 'scripted response' }];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('MODEL_SCRIPT must be valid JSON (an array of scripted turns)');
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('MODEL_SCRIPT must be a non-empty array of scripted turns');
  }
  return parsed.map((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('each MODEL_SCRIPT turn must be an object');
    }
    return entry as ScriptedTurn;
  });
}
