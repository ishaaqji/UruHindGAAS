import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import type { ScriptedTurn } from '@gaas/gateway';
import { seedRunnableTask, startTestServer, type TestContext } from '../harness.js';

/**
 * These tests run the real worker process against a real database as the
 * RLS-scoped app role. One of them kills it with SIGKILL mid-step: the lease,
 * not the process, is what makes the run resumable.
 */
const ROOT = process.cwd();

interface ScriptOptions {
  slowTurn?: { index: number; delayMs: number };
}

function script(count: number, options: ScriptOptions = {}): ScriptedTurn[] {
  return Array.from({ length: count }, (_, index) => ({
    text: `step ${index + 1}`,
    inputTokens: 100,
    outputTokens: 50,
    ...(options.slowTurn && options.slowTurn.index === index
      ? { delayMs: options.slowTurn.delayMs }
      : {}),
  }));
}

interface WorkerProcess {
  child: ReturnType<typeof spawn>;
  exited: Promise<number | null>;
  logs: () => string;
}

function spawnWorker(
  ctx: TestContext,
  turns: ScriptedTurn[],
  env: Record<string, string> = {},
): WorkerProcess {
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/worker/src/main.ts'], {
    cwd: ROOT,
    env: {
      ...process.env,
      DATABASE_URL: ctx.appUrl,
      NODE_ENV: 'test',
      MODEL_PROVIDER: 'scripted',
      MODEL_SCRIPT: JSON.stringify(turns),
      MODEL_ATTEMPTS: '1',
      MODEL_TIMEOUT_MS: '20000',
      WORKER_ID: `worker-${randomUUID().slice(0, 8)}`,
      WORKER_LEASE_SECONDS: '2',
      WORKER_POLL_MS: '40',
      WORKER_REAP_INTERVAL_MS: '200',
      WORKER_MAX_STEPS: '20',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  child.stdout?.on('data', (chunk) => {
    output += String(chunk);
  });
  child.stderr?.on('data', (chunk) => {
    output += String(chunk);
  });
  const exited = new Promise<number | null>((resolve) => {
    child.once('exit', (code) => resolve(code));
  });

  return { child, exited, logs: () => output };
}

async function waitFor<T>(
  label: string,
  probe: () => Promise<T | null>,
  timeoutMs = 30_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(`timed out waiting for ${label}`);
}

interface TaskState {
  status: string;
  usage: Record<string, number>;
  error: { code?: string } | null;
}

async function taskState(ctx: TestContext, taskId: string): Promise<TaskState> {
  const { rows } = await ctx.admin.query<TaskState>(
    'select status, usage, error from tasks where id = $1',
    [taskId],
  );
  return rows[0]!;
}

async function stepStates(
  ctx: TestContext,
  taskId: string,
): Promise<Array<{ seq: number; status: string; attempt: number }>> {
  const { rows } = await ctx.admin.query<{ seq: number; status: string; attempt: number }>(
    'select seq, status, attempt from task_steps where task_id = $1 order by seq',
    [taskId],
  );
  return rows;
}

async function eventTypes(ctx: TestContext, taskId: string): Promise<string[]> {
  const { rows } = await ctx.admin.query<{ type: string }>(
    'select type from task_events where task_id = $1 order by id',
    [taskId],
  );
  return rows.map((row) => row.type);
}

async function modelCallCount(ctx: TestContext, taskId: string): Promise<number> {
  const { rows } = await ctx.admin.query<{ n: number }>(
    'select count(*)::int as n from model_calls where task_id = $1',
    [taskId],
  );
  return rows[0]!.n;
}

describe('task worker', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await startTestServer();
  });

  after(async () => {
    await ctx.close();
  });

  test('a five-step agent run completes through the model gateway', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 5 });
    const worker = spawnWorker(ctx, script(5));

    const finished = await waitFor('task to succeed', async () => {
      const state = await taskState(ctx, task.taskId);
      return state.status === 'succeeded' ? state : null;
    });

    assert.equal(finished.usage.steps, 5);
    assert.ok(finished.usage.cost_paise > 0, 'the run must record a cost in paise');

    const steps = await stepStates(ctx, task.taskId);
    assert.deepEqual(
      steps.map((step) => step.status),
      ['succeeded', 'succeeded', 'succeeded', 'succeeded', 'succeeded'],
    );
    assert.deepEqual(
      steps.map((step) => step.attempt),
      [1, 1, 1, 1, 1],
    );

    assert.equal(await modelCallCount(ctx, task.taskId), 5);
    const types = await eventTypes(ctx, task.taskId);
    assert.equal(types.filter((type) => type === 'step.succeeded').length, 5);
    assert.ok(types.includes('task.succeeded'));

    const ledger = await ctx.admin.query<{ calls: number; cost_paise: number }>(
      `select count(*)::int as calls, coalesce(sum(cost_paise), 0)::int as cost_paise
         from usage_ledger where task_id = $1`,
      [task.taskId],
    );
    assert.equal(ledger.rows[0]!.calls, 5);
    assert.ok(ledger.rows[0]!.cost_paise > 0);

    worker.child.kill('SIGTERM');
    assert.equal(await worker.exited, 0, worker.logs());
  });

  test('a killed worker resumes the task at the interrupted step', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 5 });
    const first = spawnWorker(ctx, script(5, { slowTurn: { index: 2, delayMs: 5_000 } }));

    await waitFor('step 3 to start', async () => {
      const { rows } = await ctx.admin.query<{ status: string; attempt: number }>(
        'select status, attempt from task_steps where id = $1',
        [task.stepIds[2]!],
      );
      const row = rows[0];
      return row && row.status === 'running' && row.attempt === 1 ? row : null;
    });

    first.child.kill('SIGKILL');
    await first.exited;

    const interrupted = await taskState(ctx, task.taskId);
    assert.equal(interrupted.status, 'running', 'the lease still belongs to the dead worker');

    // Force the lease into the past instead of waiting out WORKER_LEASE_SECONDS.
    await ctx.admin.query(
      "update tasks set lease_expires_at = now() - interval '1 second' where id = $1",
      [task.taskId],
    );

    const second = spawnWorker(ctx, script(5));
    await waitFor('task to succeed after resume', async () => {
      const state = await taskState(ctx, task.taskId);
      return state.status === 'succeeded' ? state : null;
    });

    const steps = await stepStates(ctx, task.taskId);
    assert.deepEqual(
      steps.map((step) => step.status),
      ['succeeded', 'succeeded', 'succeeded', 'succeeded', 'succeeded'],
    );
    assert.deepEqual(
      steps.map((step) => step.attempt),
      [1, 1, 2, 1, 1],
      'only the interrupted step is retried',
    );

    assert.equal(
      await modelCallCount(ctx, task.taskId),
      5,
      'completed steps must not be paid for twice',
    );

    const types = await eventTypes(ctx, task.taskId);
    assert.equal(types.filter((type) => type === 'step.lease_expired').length, 1);

    second.child.kill('SIGTERM');
    assert.equal(await second.exited, 0, second.logs());
  });

  test('a cost cap pauses the task instead of spending past it', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 5, budget: { maxCostPaise: 1 } });
    const worker = spawnWorker(ctx, script(5));

    const paused = await waitFor('task to pause at its budget', async () => {
      const state = await taskState(ctx, task.taskId);
      return state.status === 'paused' ? state : null;
    });

    assert.equal(paused.error?.code, 'budget_exceeded');
    assert.equal(await modelCallCount(ctx, task.taskId), 1, 'it must stop at the cap, not after it');

    const types = await eventTypes(ctx, task.taskId);
    assert.ok(types.includes('budget.paused'));

    worker.child.kill('SIGTERM');
    assert.equal(await worker.exited, 0, worker.logs());
  });

  test('a step kind the runtime cannot execute pauses the task visibly', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 1, stepKind: 'tool' });
    const worker = spawnWorker(ctx, script(1));

    const paused = await waitFor('task to pause on an unsupported step', async () => {
      const state = await taskState(ctx, task.taskId);
      return state.status === 'paused' ? state : null;
    });

    assert.equal(paused.error?.code, 'unsupported_step_kind');
    assert.equal(await modelCallCount(ctx, task.taskId), 0);
    const types = await eventTypes(ctx, task.taskId);
    assert.ok(types.includes('task.paused'));

    worker.child.kill('SIGTERM');
    assert.equal(await worker.exited, 0, worker.logs());
  });
});
