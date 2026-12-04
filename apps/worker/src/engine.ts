import { withContext, type Pool, type PoolClient } from '@gaas/db';
import { GatewayError, type ChatMessage, type ModelGateway } from '@gaas/gateway';
import type { Logger } from '@gaas/shared/logger';

/**
 * The step engine.
 *
 * Ordering rule (docs/02 §2, AD-3): persist, then act. A step is marked
 * `running` in its own committed transaction *before* the model is called, and
 * the result is written in a second transaction afterwards. If the worker dies
 * in between, the row says exactly that: the step is running, its attempt went
 * up, and the lease is the only thing that can reclaim it.
 *
 * Every write is guarded by `worker_id`, so a worker that lost its lease cannot
 * overwrite the results of the worker that took over.
 */
export interface ClaimedTask {
  taskId: string;
  orgId: string;
}

export interface EngineDeps {
  pool: Pool;
  gateway: ModelGateway;
  logger: Logger;
  workerId: string;
  leaseSeconds: number;
  maxSteps: number;
  maxCostPaise: number;
  promptCharLimit: number;
}

export type TaskOutcome = 'succeeded' | 'failed' | 'paused' | 'cancelled' | 'lost';

interface TaskRow {
  id: string;
  status: string;
  worker_id: string | null;
  input: unknown;
  budget: unknown;
  agent_version_id: string | null;
  spec: unknown;
  model_profile: unknown;
}

interface StepRow {
  id: string;
  seq: number;
  kind: string;
  status: string;
  attempt: number;
  input: unknown;
  output: unknown;
  error: unknown;
  cost_paise: number;
}

type NextAction =
  | { kind: 'done' }
  | { kind: 'no_steps' }
  | { kind: 'cancelled' }
  | { kind: 'failed'; stepId: string; failure: Failure }
  | { kind: 'paused'; failure: Failure }
  | { kind: 'unsupported'; step: StepRow }
  | { kind: 'step'; step: StepRow };

interface Failure {
  code: string;
  message: string;
}

interface Heartbeat {
  signal: AbortSignal;
  stop(): void;
}

/**
 * Pure decision function: given the persisted state, what should happen next?
 * Kept free of I/O so the budget and failure rules can be read in one place.
 */
export function nextAction(
  steps: readonly StepRow[],
  limits: { maxSteps: number; maxCostPaise: number },
): NextAction {
  if (steps.some((step) => step.status === 'cancelled')) return { kind: 'cancelled' };

  const failed = steps.find((step) => step.status === 'failed');
  if (failed) return { kind: 'failed', stepId: failed.id, failure: failureFrom(failed.error) };

  if (steps.length === 0) return { kind: 'no_steps' };

  const next = steps.find((step) => step.status === 'pending' || step.status === 'running');
  if (!next) return { kind: 'done' };

  const started = steps.filter((step) => step.status === 'running' || step.status === 'succeeded').length;
  if (started >= limits.maxSteps) {
    return {
      kind: 'paused',
      failure: {
        code: 'budget_exceeded',
        message: `step cap reached (${limits.maxSteps} steps for this task)`,
      },
    };
  }

  const spentPaise = steps.reduce((total, step) => total + step.cost_paise, 0);
  if (spentPaise >= limits.maxCostPaise) {
    return {
      kind: 'paused',
      failure: {
        code: 'budget_exceeded',
        message: `cost cap reached (${spentPaise} of ${limits.maxCostPaise} paise)`,
      },
    };
  }

  if (next.kind !== 'model') {
    return { kind: 'unsupported', step: next };
  }
  return { kind: 'step', step: next };
}

export async function runTask(deps: EngineDeps, claimed: ClaimedTask): Promise<TaskOutcome> {
  const heartbeat = createHeartbeat(deps, claimed);
  // Each iteration performs at most one step; the extra room covers the final
  // "nothing left to do" pass and keeps a buggy state from spinning forever.
  const iterations = deps.maxSteps + 5;

  try {
    for (let iteration = 0; iteration < iterations; iteration += 1) {
      const state = await loadState(deps, claimed);
      if (!state) return 'lost';

      const { task, steps } = state;
      if (task.worker_id !== deps.workerId) return 'lost';
      if (task.status === 'cancelled') return 'cancelled';
      if (task.status !== 'running') return 'lost';

      const action = nextAction(steps, {
        maxSteps: positiveInteger(task.budget, 'maxSteps') ?? deps.maxSteps,
        maxCostPaise: positiveInteger(task.budget, 'maxCostPaise') ?? deps.maxCostPaise,
      });

      switch (action.kind) {
        case 'done':
          return (await completeTask(deps, claimed, steps)) ? 'succeeded' : 'lost';
        case 'no_steps':
          await failTask(deps, claimed, { code: 'no_steps', message: 'task has no steps' }, null);
          return 'failed';
        case 'failed':
          return (await failTask(deps, claimed, action.failure, action.stepId)) ? 'failed' : 'lost';
        case 'cancelled':
          return 'cancelled';
        case 'paused':
          return (await pauseTask(deps, claimed, action.failure)) ? 'paused' : 'lost';
        case 'unsupported':
          await pauseTask(deps, claimed, {
            code: 'unsupported_step_kind',
            message: `step ${action.step.seq} is a '${action.step.kind}' step; only model steps are implemented in this runtime slice`,
          });
          return 'paused';
        case 'step': {
          const outcome = await runStep(deps, claimed, task, action.step, heartbeat);
          if (outcome === 'advanced') continue;
          return outcome;
        }
      }
    }

    await failTask(deps, claimed, { code: 'no_progress', message: 'task did not converge' }, null);
    return 'failed';
  } finally {
    heartbeat.stop();
  }
}

async function runStep(
  deps: EngineDeps,
  claimed: ClaimedTask,
  task: TaskRow,
  step: StepRow,
  heartbeat: Heartbeat,
): Promise<'advanced' | TaskOutcome> {
  const running = await claimStep(deps, claimed, step.id);
  if (!running) return 'lost';

  let result;
  try {
    const request = buildModelRequest(deps, task, running);
    result = await deps.gateway.complete({ ...request, signal: heartbeat.signal });
  } catch (error) {
    // A lost lease aborts the in-flight call; the task belongs to someone else
    // now, so writing anything here would corrupt their run.
    if (error instanceof GatewayError && error.code === 'aborted') return 'lost';
    return finishStepFailure(deps, claimed, running, error);
  }

  return finishStepSuccess(deps, claimed, running, result);
}

async function loadState(
  deps: EngineDeps,
  claimed: ClaimedTask,
): Promise<{ task: TaskRow; steps: StepRow[] } | null> {
  return withContext(deps.pool, { orgId: claimed.orgId }, async (client) => {
    const taskResult = await client.query<TaskRow>(
      `select t.id, t.status, t.worker_id, t.input, t.budget, t.agent_version_id,
              v.spec, v.model_profile
         from tasks t
         left join agent_versions v on v.id = t.agent_version_id
        where t.id = $1`,
      [claimed.taskId],
    );
    const task = taskResult.rows[0];
    if (!task) return null;

    const stepResult = await client.query<StepRow>(
      `select id, seq, kind, status, attempt, input, output, error, cost_paise
         from task_steps
        where task_id = $1
        order by seq`,
      [claimed.taskId],
    );
    return { task, steps: stepResult.rows };
  });
}

/**
 * Marks the step running and increments its attempt in the same statement that
 * verifies ownership: either this worker owns the task or nothing is written.
 */
async function claimStep(
  deps: EngineDeps,
  claimed: ClaimedTask,
  stepId: string,
): Promise<StepRow | null> {
  return withContext(deps.pool, { orgId: claimed.orgId }, async (client) => {
    const { rows } = await client.query<StepRow>(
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
          and s.status in ('pending', 'running')
        returning s.id, s.seq, s.kind, s.status, s.attempt, s.input, s.output, s.error, s.cost_paise`,
      [stepId, claimed.taskId, deps.workerId],
    );
    const step = rows[0];
    if (!step) return null;

    await insertEvent(client, claimed, {
      stepId: step.id,
      type: 'step.started',
      payload: { seq: step.seq, attempt: step.attempt },
    });
    return step;
  });
}

async function finishStepSuccess(
  deps: EngineDeps,
  claimed: ClaimedTask,
  step: StepRow,
  result: Awaited<ReturnType<ModelGateway['complete']>>,
): Promise<'advanced' | 'cancelled' | 'lost'> {
  return withContext(deps.pool, { orgId: claimed.orgId }, async (client) => {
    const current = await client.query<{ status: string; worker_id: string | null }>(
      'select status, worker_id from tasks where id = $1',
      [claimed.taskId],
    );
    const task = current.rows[0];
    if (!task || task.worker_id !== deps.workerId) return 'lost';

    if (task.status === 'cancelled') {
      // Cancelled while the call was in flight: keep the spend, discard the work.
      await client.query(
        `update task_steps
            set status = 'cancelled', finished_at = now(),
                error = jsonb_build_object('code', 'cancelled', 'message', 'task cancelled during the model call')
          where id = $1 and status = 'running'`,
        [step.id],
      );
      await insertEvent(client, claimed, { stepId: step.id, type: 'step.cancelled' });
      return 'cancelled';
    }
    if (task.status !== 'running') return 'lost';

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
          and s.status = 'running'
        returning s.id`,
      [
        step.id,
        claimed.taskId,
        JSON.stringify({ text: result.text, profile: result.profile, model: result.model }),
        result.usage.inputTokens,
        result.usage.outputTokens,
        result.costPaise,
        result.latencyMs,
        deps.workerId,
      ],
    );
    if (updated.rowCount === 0) return 'lost';

    await client.query(
      `insert into model_calls
         (organization_id, task_id, step_id, provider, model, tokens_in, tokens_out, cost_paise, latency_ms, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'succeeded')`,
      [
        claimed.orgId,
        claimed.taskId,
        step.id,
        result.provider,
        result.model,
        result.usage.inputTokens,
        result.usage.outputTokens,
        result.costPaise,
        result.latencyMs,
      ],
    );

    await client.query(
      `insert into usage_ledger (organization_id, kind, quantity, unit, cost_paise, task_id, meta)
       values ($1, 'model', $2, 'token', $3, $4, $5::jsonb)`,
      [
        claimed.orgId,
        result.usage.inputTokens + result.usage.outputTokens,
        result.costPaise,
        claimed.taskId,
        JSON.stringify({ stepId: step.id, profile: result.profile, model: result.model, attempts: result.attempts }),
      ],
    );

    await refreshUsage(client, claimed.taskId);

    await insertEvent(client, claimed, {
      stepId: step.id,
      type: 'step.succeeded',
      payload: {
        seq: step.seq,
        attempt: step.attempt,
        tokensIn: result.usage.inputTokens,
        tokensOut: result.usage.outputTokens,
        costPaise: result.costPaise,
        latencyMs: result.latencyMs,
        attempts: result.attempts,
        profile: result.profile,
        model: result.model,
      },
    });
    return 'advanced';
  });
}

async function finishStepFailure(
  deps: EngineDeps,
  claimed: ClaimedTask,
  step: StepRow,
  error: unknown,
): Promise<'failed' | 'lost'> {
  const failure = describeFailure(error);
  return withContext(deps.pool, { orgId: claimed.orgId }, async (client) => {
    const current = await client.query<{ status: string; worker_id: string | null }>(
      'select status, worker_id from tasks where id = $1',
      [claimed.taskId],
    );
    const task = current.rows[0];
    if (!task || task.worker_id !== deps.workerId || task.status !== 'running') return 'lost';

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
          and t.status = 'running'
          and s.status = 'running'
        returning s.id`,
      [step.id, claimed.taskId, JSON.stringify(failure.error), deps.workerId],
    );
    if (updated.rowCount === 0) return 'lost';

    await client.query(
      `insert into model_calls
         (organization_id, task_id, step_id, provider, model, status)
       values ($1, $2, $3, 'gateway', 'unknown', $4::call_status)`,
      [claimed.orgId, claimed.taskId, step.id, failure.callStatus],
    );

    await insertEvent(client, claimed, {
      stepId: step.id,
      type: 'step.failed',
      payload: { seq: step.seq, attempt: step.attempt, ...failure.error },
    });

    const closed = await client.query(
      `update tasks
          set status = 'failed',
              finished_at = now(),
              error = $2::jsonb,
              worker_id = null,
              lease_expires_at = null,
              heartbeat_at = null
        where id = $1 and worker_id = $3 and status = 'running'
        returning id`,
      [claimed.taskId, JSON.stringify(failure.error), deps.workerId],
    );
    if (closed.rowCount === 0) return 'lost';

    await insertEvent(client, claimed, {
      type: 'task.failed',
      payload: { code: failure.error.code, message: failure.error.message, retryable: failure.error.retryable },
    });
    return 'failed';
  });
}

async function completeTask(
  deps: EngineDeps,
  claimed: ClaimedTask,
  steps: readonly StepRow[],
): Promise<boolean> {
  const lastOutput = [...steps].reverse().find((step) => step.status === 'succeeded')?.output ?? null;

  return withContext(deps.pool, { orgId: claimed.orgId }, async (client) => {
    const closed = await client.query(
      `update tasks t
          set status = 'succeeded',
              finished_at = now(),
              output = $3::jsonb,
              error = null,
              worker_id = null,
              lease_expires_at = null,
              heartbeat_at = null,
              usage = coalesce((
                select jsonb_build_object(
                         'steps', count(*) filter (where s.status = 'succeeded'),
                         'tokens_in', coalesce(sum(s.tokens_in) filter (where s.status = 'succeeded'), 0),
                         'tokens_out', coalesce(sum(s.tokens_out) filter (where s.status = 'succeeded'), 0),
                         'cost_paise', coalesce(sum(s.cost_paise) filter (where s.status = 'succeeded'), 0))
                  from task_steps s where s.task_id = t.id), '{}'::jsonb)
        where t.id = $1 and t.worker_id = $2 and t.status = 'running'
        returning t.id`,
      [claimed.taskId, deps.workerId, lastOutput === null ? null : JSON.stringify(lastOutput)],
    );
    if (closed.rowCount === 0) return false;

    await insertEvent(client, claimed, {
      type: 'task.succeeded',
      payload: { steps: steps.length, workerId: deps.workerId },
    });
    return true;
  });
}

async function failTask(
  deps: EngineDeps,
  claimed: ClaimedTask,
  failure: Failure,
  stepId: string | null,
): Promise<boolean> {
  return withContext(deps.pool, { orgId: claimed.orgId }, async (client) => {
    const closed = await client.query(
      `update tasks
          set status = 'failed',
              finished_at = now(),
              error = $3::jsonb,
              worker_id = null,
              lease_expires_at = null,
              heartbeat_at = null
        where id = $1 and worker_id = $2 and status = 'running'
        returning id`,
      [claimed.taskId, deps.workerId, JSON.stringify(failure)],
    );
    if (closed.rowCount === 0) return false;

    await insertEvent(client, claimed, {
      ...(stepId ? { stepId } : {}),
      type: 'task.failed',
      payload: { code: failure.code, message: failure.message },
    });
    return true;
  });
}

async function pauseTask(
  deps: EngineDeps,
  claimed: ClaimedTask,
  failure: Failure,
): Promise<boolean> {
  const eventType = failure.code === 'budget_exceeded' ? 'budget.paused' : 'task.paused';
  return withContext(deps.pool, { orgId: claimed.orgId }, async (client) => {
    const paused = await client.query(
      `update tasks
          set status = 'paused',
              error = $3::jsonb,
              worker_id = null,
              lease_expires_at = null,
              heartbeat_at = null
        where id = $1 and worker_id = $2 and status = 'running'
        returning id`,
      [claimed.taskId, deps.workerId, JSON.stringify(failure)],
    );
    if (paused.rowCount === 0) return false;

    await insertEvent(client, claimed, { type: eventType, payload: { code: failure.code, message: failure.message } });
    return true;
  });
}

/** Recomputes the task-level counters the API reads from one place: its steps. */
async function refreshUsage(client: PoolClient, taskId: string): Promise<void> {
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
    [taskId],
  );
}

/**
 * Renews the lease while a step is in flight. If the renew finds no row, this
 * worker no longer owns the task: abort the call instead of writing a result
 * that belongs to another worker's run.
 */
function createHeartbeat(deps: EngineDeps, claimed: ClaimedTask): Heartbeat {
  const controller = new AbortController();
  const intervalMs = Math.max(250, Math.floor((deps.leaseSeconds * 1000) / 3));

  const timer = setInterval(() => {
    void renew();
  }, intervalMs);
  timer.unref();

  async function renew(): Promise<void> {
    try {
      const result = await withContext(deps.pool, { orgId: claimed.orgId }, (client) =>
        client.query(
          `update tasks
              set lease_expires_at = now() + make_interval(secs => $3),
                  heartbeat_at = now()
            where id = $1 and worker_id = $2 and status = 'running'`,
          [claimed.taskId, deps.workerId, deps.leaseSeconds],
        ),
      );
      if (result.rowCount === 0) controller.abort();
    } catch (error) {
      deps.logger.warn('worker.heartbeat_failed', {
        taskId: claimed.taskId,
        message: (error as Error).message,
      });
    }
  }

  return {
    signal: controller.signal,
    stop: () => {
      clearInterval(timer);
      if (!controller.signal.aborted) controller.abort();
    },
  };
}

async function insertEvent(
  client: PoolClient,
  claimed: ClaimedTask,
  event: { stepId?: string; type: string; payload?: Record<string, unknown> },
): Promise<void> {
  await client.query(
    `insert into task_events (organization_id, task_id, step_id, type, payload, actor)
     values ($1, $2, $3, $4, $5::jsonb, 'worker')`,
    [
      claimed.orgId,
      claimed.taskId,
      event.stepId ?? null,
      event.type,
      JSON.stringify(event.payload ?? {}),
    ],
  );
}

function buildModelRequest(
  deps: EngineDeps,
  task: TaskRow,
  step: StepRow,
): { profile: string; messages: ChatMessage[] } {
  const spec = asRecord(task.spec);
  const input = asRecord(step.input);
  const source = Object.keys(input).length > 0 ? input : asRecord(task.input);

  const explicit = readMessages(input.messages);
  const messages: ChatMessage[] =
    explicit ??
    ([
      { role: 'system', content: systemPrompt(spec) },
      {
        role: 'user',
        content: clamp(JSON.stringify(source.content ?? source), deps.promptCharLimit),
      },
    ] satisfies ChatMessage[]);

  const specProfile = asRecord(spec.model_profile).profile;
  const profile =
    typeof input.profile === 'string'
      ? input.profile
      : typeof specProfile === 'string'
        ? specProfile
        : 'fast';

  return { profile, messages };
}

function systemPrompt(spec: Record<string, unknown>): string {
  if (typeof spec.systemPrompt === 'string' && spec.systemPrompt.length > 0) return spec.systemPrompt;
  if (typeof spec.purpose === 'string' && spec.purpose.length > 0) return spec.purpose;
  return 'You are an agent step. Answer with the result only.';
}

function readMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const messages: ChatMessage[] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    const role = record.role;
    const content = record.content;
    if ((role === 'system' || role === 'user' || role === 'assistant') && typeof content === 'string') {
      messages.push({ role, content });
    }
  }
  return messages.length > 0 ? messages : null;
}

function describeFailure(error: unknown): {
  error: Failure & { retryable: boolean };
  callStatus: 'failed' | 'timeout';
} {
  if (error instanceof GatewayError) {
    return {
      error: { code: error.code, message: error.message, retryable: error.retryable },
      callStatus: error.code === 'timeout' ? 'timeout' : 'failed',
    };
  }
  const message = error instanceof Error ? error.message : 'unexpected failure';
  return { error: { code: 'internal_error', message, retryable: false }, callStatus: 'failed' };
}

function failureFrom(value: unknown): Failure {
  const record = asRecord(value);
  return {
    code: typeof record.code === 'string' ? record.code : 'step_failed',
    message: typeof record.message === 'string' ? record.message : 'step failed',
  };
}

function positiveInteger(value: unknown, key: string): number | null {
  const record = asRecord(value);
  const candidate = record[key];
  if (typeof candidate !== 'number' || !Number.isFinite(candidate) || candidate <= 0) return null;
  return Math.floor(candidate);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function clamp(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit)}…[truncated]`;
}
