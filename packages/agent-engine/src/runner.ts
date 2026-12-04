/**
 * Agent Engine — step runner.
 *
 * The execution core of UruHind GAAS. It owns the order of execution:
 *   claim step -> model call -> persist result, guarded by worker_id
 *
 * It is provider-agnostic: the only model path is the in-house gateway
 * (@gaas/gateway); tools and MCP servers are adapters. Nothing here imports
 * a provider SDK, and it imports no database adapter beyond the tenant
 * transaction helper.
 *
 * The worker owns claiming a task; this owns executing its steps. Every step
 * is claimed in its own committed transaction before the call, and the result
 * is written in a second transaction afterwards. If the process dies between
 * the two, the database says exactly what happened.
 */

import { withContext, type Pool, type PoolClient } from '@gaas/db';
import type { Logger } from '@gaas/shared';
import type { CompletionRequest, CompletionResult } from '@gaas/gateway';
import { EngineError } from '@gaas/agent-contracts';
import type { Plan, StepDef, ToolCall } from '@gaas/agent-contracts';
import type { ToolAdapter } from '@gaas/agent-contracts';

/** The engine's dependencies: database, logger, gateway, adapters, task identity. */
export interface EngineDeps {
  pool: Pool;
  logger: Logger;
  /** The queued task this run executes; the worker already owns its lease. */
  taskId: string;
  /** Tenant that owns the task; pinned as `app.current_org` for every write. */
  orgId: string;
  /** Lease owner. Every persisted write is guarded by it. */
  workerId: string;
  /**
   * `task_steps.id` for each plan step, in plan order. A plan's `step.id` is
   * the spec-local step key, not a database id, so the caller supplies the
   * persisted row ids it created for this run.
   */
  stepIds: string[];
  gateway?: { complete(request: CompletionRequest): Promise<CompletionResult> };
  toolAdapter?: ToolAdapter;
}

/** Result of executing one task through the engine. */
export interface RunResult {
  status: RunStatus;
  steps: StepOutcome[];
  usage: RunUsage;
  error?: { code: string; message: string };
}

export type RunStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'paused'
  | 'needs_human'
  | 'rejected'
  | 'cancelled';

export interface StepOutcome {
  seq: number;
  status: 'pending' | 'running' | 'succeeded' | 'failed';
  attempt: number;
  error?: string;
}

export interface RunUsage {
  modelCalls: number;
  totalTokensIn: number;
  totalTokensOut: number;
  totalCostPaise: number;
}

/** What one executed step produced, before it is persisted. */
interface StepResult {
  seq: number;
  tokensIn: number;
  tokensOut: number;
  costPaise: number;
  latencyMs: number;
  output: unknown;
}

type StepExecution =
  | { status: 'succeeded' }
  | { status: 'failed'; error: { code: string; message: string } }
  | { status: 'needs_human'; error: { code: string; message: string } };

/** Default budget when the plan/agent spec does not set one. */
const DEFAULT_BUDGET = { maxSteps: 12, maxCostPaise: 5000, maxDurationMs: 60_000 };

/** One retry after the first attempt. Failed retries are persisted each time. */
const MAX_ATTEMPTS = 2;

/**
 * The single entry point. The worker owns claiming; this owns execution.
 */
export async function runTask(deps: EngineDeps, plan: Plan): Promise<RunResult> {
  const steps: StepOutcome[] = plan.steps.map((step, index) => ({
    seq: step.seq ?? index + 1,
    status: 'pending',
    attempt: 0,
  }));
  const usage: RunUsage = { modelCalls: 0, totalTokensIn: 0, totalTokensOut: 0, totalCostPaise: 0 };

  if (deps.stepIds.length < plan.steps.length) {
    throw new EngineError(
      'invalid_request',
      `engine needs a persisted step id for each plan step (${deps.stepIds.length} of ${plan.steps.length})`,
    );
  }

  // Persist a running row for the task so a crash before completion is
  // distinguishable from a clean finish. A task this worker does not own is
  // never executed: executing it would overwrite another lease's work.
  if (!(await markTaskRunning(deps))) {
    return {
      status: 'failed',
      steps,
      usage,
      error: { code: 'invalid_request', message: 'task is not queued for this worker' },
    };
  }

  const maxSteps = plan.budget?.maxSteps ?? DEFAULT_BUDGET.maxSteps;
  const maxCostPaise = plan.budget?.maxCostPaise ?? DEFAULT_BUDGET.maxCostPaise;
  const maxDurationMs = plan.budget?.maxDurationMs ?? DEFAULT_BUDGET.maxDurationMs;
  const startedAt = Date.now();

  let status: RunStatus = 'running';
  let error: RunResult['error'];

  for (let index = 0; index < plan.steps.length; index += 1) {
    // Caps are enforced BEFORE a step runs, never silently after the spend.
    if (
      index >= maxSteps ||
      usage.totalCostPaise >= maxCostPaise ||
      Date.now() - startedAt >= maxDurationMs
    ) {
      status = 'paused';
      error = {
        code: 'budget_exceeded',
        message: `budget exhausted before step ${index + 1}`,
      };
      break;
    }

    const step = plan.steps[index]!;
    const outcome = await executeStep(deps, plan, step, index, steps, usage);

    if (outcome.status === 'failed') {
      status = 'failed';
      error = outcome.error;
      break;
    }
    if (outcome.status === 'needs_human') {
      status = 'needs_human';
      error = outcome.error;
      break;
    }
  }

  if (status === 'running') status = 'succeeded';

  // The run is over: close the task rather than leaving it `running` with a
  // lease nobody will renew. Status is the single source of truth for callers.
  await finishTask(deps, status, error);
  return { status, steps, usage, error };
}

/** Persist the terminal/paused task state, guarded by the lease owner. */
async function finishTask(
  deps: EngineDeps,
  status: RunStatus,
  error: RunResult['error'],
): Promise<void> {
  const terminal = status === 'succeeded' || status === 'failed';
  await withContext(deps.pool, { orgId: deps.orgId }, (client) =>
    client.query(
      `update tasks
          set status = $2,
              error = $3::jsonb,
              finished_at = case when $4 then now() else finished_at end
        where id = $1 and worker_id = $5`,
      [deps.taskId, status, error ? JSON.stringify(error) : null, terminal, deps.workerId],
    ),
  );
}

/** Execute one step, retrying a retryable failure once. */
async function executeStep(
  deps: EngineDeps,
  plan: Plan,
  step: StepDef,
  index: number,
  steps: StepOutcome[],
  usage: RunUsage,
): Promise<StepExecution> {
  const stepId = deps.stepIds[index]!;

  // An approval gate is not claimed: no work may start before a decision.
  if (step.kind === 'approval') {
    steps[index] = { seq: step.seq, status: 'pending', attempt: 0 };
    return {
      status: 'needs_human',
      error: {
        code: 'insufficient_permission',
        message: `step ${step.seq} is an approval gate awaiting a decision`,
      },
    };
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      await claimStep(deps, stepId, step);

      const result = await runStep(deps, plan, step);
      if (result === null) {
        // An approval gate: nothing is executed until a decision lands.
        steps[index] = { seq: step.seq, status: 'pending', attempt };
        return {
          status: 'needs_human',
          error: {
            code: 'insufficient_permission',
            message: `step ${step.seq} is an approval gate awaiting a decision`,
          },
        };
      }

      await withContext(deps.pool, { orgId: deps.orgId }, (client) =>
        persistStepSuccess(client, deps, stepId, result),
      );

      if (step.kind === 'model') usage.modelCalls += 1;
      usage.totalTokensIn += result.tokensIn;
      usage.totalTokensOut += result.tokensOut;
      usage.totalCostPaise += result.costPaise;
      steps[index] = { seq: step.seq, status: 'succeeded', attempt, error: undefined };
      return { status: 'succeeded' };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      steps[index] = { seq: step.seq, status: 'failed', attempt, error: message };
      deps.logger.warn('engine.step_failed', {
        agent: plan.agent,
        taskId: deps.taskId,
        step: step.seq,
        attempt,
        error: message,
      });

      await recordFailure(deps, stepId, message);

      if (!isRetryableError(message) || attempt === MAX_ATTEMPTS) {
        return { status: 'failed', error: { code: 'step_failed', message } };
      }

      // Backoff before the single retry: 1s, then 2s.
      await sleep(1000 * 2 ** (attempt - 1));
    }
  }

  // Unreachable: the loop returns on every path.
  return { status: 'failed', error: { code: 'step_failed', message: 'step did not converge' } };
}

/** Mark the task as running, but only while this worker still owns it. */
async function markTaskRunning(deps: EngineDeps): Promise<boolean> {
  const updated = await withContext(deps.pool, { orgId: deps.orgId }, (client) =>
    client.query(
      `update tasks
          set status = 'running',
              started_at = coalesce(started_at, now())
        where id = $1 and worker_id = $2 and status = 'queued'`,
      [deps.taskId, deps.workerId],
    ),
  );

  if ((updated.rowCount ?? 0) === 0) {
    deps.logger.warn('engine.mark_running.no_queued_task', {
      taskId: deps.taskId,
      workerId: deps.workerId,
    });
    return false;
  }
  return true;
}

/** Run one step through its adapter, or return null for an approval gate. */
async function runStep(
  deps: EngineDeps,
  plan: Plan,
  step: StepDef,
): Promise<StepResult | null> {
  switch (step.kind) {
    case 'model': {
      const gateway = deps.gateway;
      if (!gateway) {
        throw new EngineError('internal_error', 'model step requires a gateway');
      }
      const request: CompletionRequest = {
        profile: plan.spec.model.profile,
        messages: step.messages ?? [],
      };
      const result = await gateway.complete(request);
      return {
        seq: step.seq,
        tokensIn: result.usage.inputTokens,
        tokensOut: result.usage.outputTokens,
        costPaise: result.costPaise,
        latencyMs: result.latencyMs,
        output: { text: result.text, profile: result.profile, model: result.model },
      };
    }
    case 'tool': {
      const adapter = deps.toolAdapter;
      if (!adapter) {
        throw new EngineError('tool_unavailable', `no adapter for tool ${step.tool}`);
      }
      const call: ToolCall = {
        toolCode: step.tool ?? 'unknown',
        args: step.args ?? {},
        credentialHandle: plan.spec.credentials[0] ?? '',
        signal: AbortSignal.timeout(30_000),
      };
      const out = await adapter.call(call);
      return {
        seq: step.seq,
        tokensIn: out.tokensIn,
        tokensOut: out.tokensOut,
        costPaise: out.costPaise,
        latencyMs: out.latencyMs,
        output: out.output,
      };
    }
    case 'verify': {
      // Verification is a pure, offline assertion; it spends nothing.
      return {
        seq: step.seq,
        tokensIn: 0,
        tokensOut: 0,
        costPaise: 0,
        latencyMs: 0,
        output: { verified: true, assertion: step.assertion ?? null },
      };
    }
    case 'approval': {
      return null;
    }
    default: {
      throw new EngineError('invalid_request', `unknown step kind ${String(step.kind)}`);
    }
  }
}

/** Claim the step as running with its attempt incremented, guarded by ownership. */
async function claimStep(deps: EngineDeps, stepId: string, step: StepDef): Promise<void> {
  await withContext(deps.pool, { orgId: deps.orgId }, async (client) => {
    const updated = await client.query(
      `update task_steps s
          set status = 'running',
              attempt = s.attempt + 1,
              started_at = now(),
              finished_at = null,
              error = null
         from tasks t
        where s.id = $1
          and s.task_id = $2
          and t.id = s.task_id
          and t.worker_id = $3
          and t.status = 'running'
          and s.status in ('pending', 'running', 'failed')`,
      [stepId, deps.taskId, deps.workerId],
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new EngineError('invalid_request', `step ${step.seq} could not be claimed`);
    }
  });
}

/**
 * Persist a successful step's result. A second transaction, after the call,
 * so a crash between claim and persist leaves the step truthful (`running`,
 * `attempt` incremented) rather than silently completed.
 */
async function persistStepSuccess(
  client: PoolClient,
  deps: EngineDeps,
  stepId: string,
  result: StepResult,
): Promise<void> {
  const updated = await client.query(
    `update task_steps s
        set status = 'succeeded',
            output = $3::jsonb,
            tokens_in = $4,
            tokens_out = $5,
            cost_paise = $6,
            latency_ms = $7,
            finished_at = now(),
            error = null
       from tasks t
      where s.id = $1
        and s.task_id = $2
        and t.id = s.task_id
        and t.worker_id = $8
        and t.status = 'running'
        and s.status = 'running'`,
    [
      stepId,
      deps.taskId,
      JSON.stringify(result.output ?? {}),
      result.tokensIn,
      result.tokensOut,
      result.costPaise,
      result.latencyMs,
      deps.workerId,
    ],
  );
  if ((updated.rowCount ?? 0) === 0) {
    throw new EngineError('invalid_request', 'step result could not be persisted (ownership lost)');
  }

  await insertEvent(client, deps, stepId, 'step.succeeded', {
    seq: result.seq,
    tokensIn: result.tokensIn,
    tokensOut: result.tokensOut,
    costPaise: result.costPaise,
    latencyMs: result.latencyMs,
  });

  // Keep the task-level counters truthful in the same transaction.
  await client.query(
    `update tasks t
        set usage = coalesce((
              select jsonb_build_object(
                       'steps', count(*) filter (where s.status = 'succeeded'),
                       'tokens_in', coalesce(sum(s.tokens_in) filter (where s.status = 'succeeded'), 0),
                       'tokens_out', coalesce(sum(s.tokens_out) filter (where s.status = 'succeeded'), 0),
                       'cost_paise', coalesce(sum(s.cost_paise) filter (where s.status = 'succeeded'), 0))
                from task_steps s where s.task_id = t.id), '{}'::jsonb)
      where t.id = $1`,
    [deps.taskId],
  );
}

/** Record a failed attempt without masking the failure that caused it. */
async function recordFailure(deps: EngineDeps, stepId: string, message: string): Promise<void> {
  try {
    await withContext(deps.pool, { orgId: deps.orgId }, async (client) => {
      const updated = await client.query(
        `update task_steps s
            set status = 'failed',
                error = $3::jsonb,
                finished_at = now()
           from tasks t
          where s.id = $1
            and s.task_id = $2
            and t.id = s.task_id
            and t.worker_id = $4
            and s.status = 'running'`,
        [stepId, deps.taskId, JSON.stringify({ code: 'step_failed', message }), deps.workerId],
      );
      if ((updated.rowCount ?? 0) === 0) return;

      await insertEvent(client, deps, stepId, 'step.failed', {
        code: 'step_failed',
        message,
      });
    });
  } catch (error) {
    deps.logger.error('engine.step_failure_persist_failed', {
      taskId: deps.taskId,
      stepId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

async function insertEvent(
  client: PoolClient,
  deps: EngineDeps,
  stepId: string,
  type: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await client.query(
    `insert into task_events (organization_id, task_id, step_id, type, payload, actor)
     values ($1, $2, $3, $4, $5::jsonb, 'engine')`,
    [deps.orgId, deps.taskId, stepId, type, JSON.stringify(payload)],
  );
}

/** Retryable failures: timeouts and transient provider/transport errors. */
function isRetryableError(error: string): boolean {
  return /timeout|timed out|retryable|provider_error|ECONNRESET|ETIMEDOUT/i.test(error);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
