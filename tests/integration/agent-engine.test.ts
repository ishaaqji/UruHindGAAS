import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import type { AgentSpec, Plan, StepDef } from '@gaas/agent-contracts';
import { createGateway, type CompletionResult, type ScriptedTurn } from '@gaas/gateway';
import { createLogger } from '@gaas/shared/logger';
import { runTask } from '../../packages/agent-engine/src/runner.js';
import {
  seedRunnableTask,
  startTestServer,
  type RunnableTask,
  type TestContext,
} from '../harness.js';

/**
 * The agent engine package is exercised directly against a real, RLS-scoped
 * database: claim -> call -> persist is the contract this suite proves.
 */
describe('agent engine runner', () => {
  let ctx: TestContext;
  const logger = createLogger('error');

  const SPEC: AgentSpec = {
    id: 'runtime-agent',
    version: '1.0.0',
    purpose: 'engine fixture',
    model: { profile: 'fast' },
    instructions: 'answer',
    tools: [],
    credentials: [],
    budget: {},
    risk: { level: 'low', approvalRequired: [] },
    guardrails: ['no_pii_in_logs'],
  };

  function modelStep(seq: number): StepDef {
    return {
      seq,
      kind: 'model',
      id: `step-${seq}`,
      messages: [{ role: 'user', content: `step ${seq}` }],
    };
  }

  function plan(steps: StepDef[], budget: Plan['budget'] = {}): Plan {
    return {
      agent: 'runtime-agent',
      version: '1.0.0',
      spec: SPEC,
      steps,
      approvalGates: [],
      budget,
    };
  }

  async function claimed(task: RunnableTask): Promise<string> {
    const workerId = `engine-${randomUUID().slice(0, 8)}`;
    await ctx.admin.query(
      `update tasks
          set worker_id = $2,
              lease_expires_at = now() + interval '60 seconds'
        where id = $1`,
      [task.taskId, workerId],
    );
    return workerId;
  }

  function script(turns: number): ScriptedTurn[] {
    return Array.from({ length: turns }, (_, index) => ({
      text: `answer ${index + 1}`,
      inputTokens: 120,
      outputTokens: 60,
    }));
  }

  before(async () => {
    ctx = await startTestServer();
  });

  after(async () => {
    await ctx.close();
  });

  test('a model plan runs, persists each step and closes the task', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 2 });
    const workerId = await claimed(task);
    const gateway = createGateway({ provider: 'scripted', script: script(2) });

    const result = await runTask(
      {
        pool: ctx.app,
        logger,
        taskId: task.taskId,
        orgId: task.orgId,
        workerId,
        stepIds: task.stepIds,
        gateway,
      },
      plan([modelStep(1), modelStep(2)]),
    );

    assert.equal(result.status, 'succeeded');
    assert.equal(result.usage.modelCalls, 2);
    assert.ok(result.usage.totalCostPaise > 0, 'the run records integer-paise cost');
    assert.deepEqual(
      result.steps.map((step) => step.status),
      ['succeeded', 'succeeded'],
    );

    const steps = await ctx.admin.query<{
      status: string;
      attempt: number;
      tokens_in: number;
      cost_paise: number;
      output: { text: string } | null;
      latency_ms: number | null;
    }>(
      `select status, attempt, tokens_in, cost_paise, output, latency_ms
         from task_steps where task_id = $1 order by seq`,
      [task.taskId],
    );
    assert.deepEqual(
      steps.rows.map((row) => row.status),
      ['succeeded', 'succeeded'],
    );
    assert.deepEqual(
      steps.rows.map((row) => row.attempt),
      [1, 1],
    );
    assert.equal(steps.rows[0]!.tokens_in, 120);
    assert.equal(steps.rows[0]!.output?.text, 'answer 1');
    assert.ok(steps.rows[0]!.latency_ms !== null);

    const taskRow = await ctx.admin.query<{
      status: string;
      usage: { steps: number; cost_paise: number };
      finished_at: Date | null;
    }>('select status, usage, finished_at from tasks where id = $1', [task.taskId]);
    assert.equal(taskRow.rows[0]!.status, 'succeeded');
    assert.equal(taskRow.rows[0]!.usage.steps, 2);
    assert.ok(taskRow.rows[0]!.usage.cost_paise > 0);
    assert.ok(taskRow.rows[0]!.finished_at !== null);

    const events = await ctx.admin.query<{ type: string }>(
      'select type from task_events where task_id = $1 order by id',
      [task.taskId],
    );
    assert.equal(events.rows.filter((row) => row.type === 'step.succeeded').length, 2);
  });

  test('a retryable model failure is retried once against the same step', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 1 });
    const workerId = await claimed(task);

    let calls = 0;
    const flaky = {
      async complete(): Promise<CompletionResult> {
        calls += 1;
        if (calls === 1) throw new Error('provider_error: transient upstream');
        return {
          text: 'recovered',
          usage: { inputTokens: 10, outputTokens: 5 },
          profile: 'fast',
          provider: 'scripted',
          model: 'fixture',
          costPaise: 1,
          latencyMs: 1,
          attempts: 1,
        };
      },
    };

    const result = await runTask(
      {
        pool: ctx.app,
        logger,
        taskId: task.taskId,
        orgId: task.orgId,
        workerId,
        stepIds: task.stepIds,
        gateway: flaky,
      },
      plan([modelStep(1)]),
    );

    assert.equal(result.status, 'succeeded');
    assert.equal(calls, 2, 'one failure plus one retry');

    const step = await ctx.admin.query<{ status: string; attempt: number; output: { text: string } }>(
      'select status, attempt, output from task_steps where task_id = $1',
      [task.taskId],
    );
    assert.equal(step.rows[0]!.status, 'succeeded');
    assert.equal(step.rows[0]!.attempt, 2);
    assert.equal(step.rows[0]!.output.text, 'recovered');
  });

  test('an approval gate pauses before executing anything', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 1 });
    const workerId = await claimed(task);

    const result = await runTask(
      {
        pool: ctx.app,
        logger,
        taskId: task.taskId,
        orgId: task.orgId,
        workerId,
        stepIds: task.stepIds,
        gateway: createGateway({ provider: 'scripted', script: script(1) }),
      },
      plan([{ seq: 1, kind: 'approval', id: 'gate-1' }]),
    );

    assert.equal(result.status, 'needs_human');
    assert.equal(result.error?.code, 'insufficient_permission');

    const step = await ctx.admin.query<{ status: string; attempt: number }>(
      'select status, attempt from task_steps where task_id = $1',
      [task.taskId],
    );
    assert.equal(step.rows[0]!.status, 'pending');
    assert.equal(step.rows[0]!.attempt, 0);

    const taskRow = await ctx.admin.query<{ status: string }>(
      'select status from tasks where id = $1',
      [task.taskId],
    );
    assert.equal(taskRow.rows[0]!.status, 'needs_human');
  });

  test('a spent budget pauses the run before the next step is claimed', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 2 });
    const workerId = await claimed(task);

    const result = await runTask(
      {
        pool: ctx.app,
        logger,
        taskId: task.taskId,
        orgId: task.orgId,
        workerId,
        stepIds: task.stepIds,
        gateway: createGateway({ provider: 'scripted', script: script(2) }),
      },
      plan([modelStep(1), modelStep(2)], { maxCostPaise: 0 }),
    );

    assert.equal(result.status, 'paused');
    assert.equal(result.error?.code, 'budget_exceeded');
    assert.equal(result.usage.modelCalls, 0);

    const steps = await ctx.admin.query<{ status: string }>(
      'select status from task_steps where task_id = $1',
      [task.taskId],
    );
    assert.deepEqual(
      steps.rows.map((row) => row.status),
      ['pending', 'pending'],
    );
  });

  test('a task this worker does not own is never executed', async () => {
    const task = await seedRunnableTask(ctx.admin, { steps: 1 });

    const result = await runTask(
      {
        pool: ctx.app,
        logger,
        taskId: task.taskId,
        orgId: task.orgId,
        workerId: `engine-${randomUUID().slice(0, 8)}`,
        stepIds: task.stepIds,
        gateway: createGateway({ provider: 'scripted', script: script(1) }),
      },
      plan([modelStep(1)]),
    );

    assert.equal(result.status, 'failed');
    assert.equal(result.error?.code, 'invalid_request');

    const step = await ctx.admin.query<{ status: string; attempt: number }>(
      'select status, attempt from task_steps where task_id = $1',
      [task.taskId],
    );
    assert.equal(step.rows[0]!.status, 'pending');
    assert.equal(step.rows[0]!.attempt, 0);
  });
});
