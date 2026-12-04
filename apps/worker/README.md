# Worker

Consumes queued tasks, executes their steps through the model gateway, and keeps the task row truthful at every
step. Designed to be killed: the process holds no state that is not already in Postgres.

## Run

```bash
# terminals
npm run db:up
npm run db:migrate
DATABASE_URL=postgresql://gaas_api:gaas_api_local_dev@127.0.0.1:55432/gaas_dev npm run worker
```

`DATABASE_URL` must be the RLS-scoped app role (`gaas_api`), never the schema owner. The worker refuses to start if
the applied migration is not the one this build expects.

The scripted provider answers deterministically, so a local run works without a model account:

```bash
MODEL_PROVIDER=scripted MODEL_SCRIPT='[{"text":"a"},{"text":"b"},{"text":"c"}]' npm run worker
```

For a real provider, set `MODEL_PROVIDER=openai`, `OPENAI_BASE_URL` (any OpenAI-compatible endpoint) and
`OPENAI_API_KEY`. No provider SDK is linked; the gateway uses `fetch`.

## Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | — | RLS-scoped connection string (required) |
| `WORKER_ID` | `worker-<pid>` | Lease owner recorded on the task |
| `WORKER_LEASE_SECONDS` | `60` | Crash-detection window; heartbeat renews at TTL/3 |
| `WORKER_POLL_MS` | `500` | Idle poll interval |
| `WORKER_REAP_INTERVAL_MS` | `15000` | How often expired leases are requeued |
| `WORKER_MAX_STEPS` | `12` | Step cap per task (task budget can override) |
| `WORKER_MAX_COST_PAISE` | `5000` | Cost cap per task in paise (task budget can override) |
| `WORKER_PROMPT_CHAR_LIMIT` | `8000` | Prompt truncation guard |
| `MODEL_PROVIDER` | `openai` in production, `scripted` otherwise | Provider selection |
| `MODEL_ATTEMPTS` | `2` | Attempts per model call, including the first |
| `MODEL_TIMEOUT_MS` | `60000` | Per-call deadline |

## Lifecycle

```
queued ──claim_task──▶ running ──step ok──▶ running … ──last step──▶ succeeded
                         │                                  │
                         ├─ budget cap ─▶ paused            ├─ gateway error ─▶ failed
                         ├─ unsupported step kind ─▶ paused │
                         └─ lease expired ─▶ queued ────────┘
```

- **Persist then act.** The step is marked `running` (attempt incremented) in a committed transaction before the
  model call, and the result is committed after it. A kill between the two leaves a truthful `running` step.
- **Lease.** The owner heartbeats while a call is in flight. A dead worker stops renewing; `app.reap_expired_leases()`
  requeues the task and resets the interrupted step to `pending`. `attempt` becomes 2 on the retry.
- **Ownership guards.** Every write requires `tasks.worker_id = this worker`. A worker that lost its lease aborts the
  in-flight call instead of writing a result that belongs to another run.
- **Budgets.** Caps are checked before each step: steps started and paise spent so far. Breach → `paused` with
  `error.code = budget_exceeded` and a `budget.paused` event. The task is never silently stopped.
- **Shutdown.** `SIGTERM`/`SIGINT` stops claiming and finishes the current task. `SIGKILL` is covered by the lease.

## What it does not do yet

Only `model` steps execute. `tool`, `approval` and `verify` steps pause the task with `unsupported_step_kind` until
the tool gateway lands. Cancellation is observed at step boundaries; there is no admission endpoint yet, so tasks are
enqueued by whatever writes `tasks` rows. See [docs/10](../../docs/10-phase2-runtime.md).
