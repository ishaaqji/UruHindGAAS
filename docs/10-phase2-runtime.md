# 10 — Phase 2: Agent Runtime (worker slice)

Status: **runtime slice delivered, gate green** · Owner: Platform · Date: 2026-11-09

The Phase 2 gate in [08 §1](08-roadmap-and-gates.md) is "a 5-step agent run completes, resumes after worker kill,
and pauses at each budget cap". This document covers the worker, the step engine and the model gateway. Registry
publishing rules, tool adapters, approvals and the workflow engine are listed in §6 as not yet built.

---

## 1. What shipped

```
apps/worker/src/config.ts    env parsing, fail-fast, provider selection
apps/worker/src/engine.ts    step engine: claim step → call gateway → persist result
apps/worker/src/worker.ts    claim / reap / poll loop, graceful stop
apps/worker/src/main.ts      process entry, schema guard, SIGTERM handling
packages/gateway/            provider-agnostic model gateway (no provider SDK)
db/migrations/0003_…         leases, claim/reap/release functions, attempt semantics
tests/integration/worker.test.ts   4 process-level tests (one SIGKILLs the worker)
tests/unit/gateway.test.ts         8 gateway tests
```

---

## 2. Claiming without breaking tenancy

The worker is an ordinary RLS-scoped client: it connects as `gaas_api` (member of `gaas_app`) and cannot read across
organisations. That is deliberate — a compromised worker cannot see the whole task table — but it creates the same
chicken-and-egg problem the session lookup had: to find queued work you must scan tenants, and the scan is filtered
to zero rows.

`app.claim_task(worker_id, lease_seconds)` is a `SECURITY DEFINER` function that returns **only** `(task_id,
organization_id)` for one task, selected with `FOR UPDATE SKIP LOCKED`. It is the worker's analogue of
`app.session_lookup`: one privileged operation, ids only, `EXECUTE` revoked from `PUBLIC`. Everything after the claim
runs under `app.current_org`.

`app.reap_expired_leases()` and `app.release_task(id, worker)` are the other two privileged operations. Reaping
requeues tasks whose lease died and resets the interrupted step; releasing hands a task back on graceful shutdown
instead of making the next worker wait out the lease.

---

## 3. Crash safety: persist-then-act, then guard every write

A step is claimed in its own committed transaction — status `running`, `attempt` incremented, `step.started` event —
**before** the model is called. The result is written in a second transaction afterwards. If the process dies in
between, the database says exactly what happened: the step is running, the attempt went up, and the lease is the only
thing that can reclaim it.

Three rules make that recovery correct rather than merely safe-looking:

1. **The lease is renewed by a heartbeat** every third of its TTL while a call is in flight, so a healthy worker keeps
   long model calls. A dead worker stops renewing, and the reaper requeues the task.
2. **Every write is guarded by `worker_id`.** If a worker's heartbeat finds no row, it aborts the in-flight call and
   writes nothing — the task belongs to someone else now. A resurrected worker cannot overwrite the new owner's result.
3. **`attempt` counts starts, not rows.** A resumed step shows `attempt = 2`; completed steps stay at 1. That
   distinction is what the kill test asserts, and it is how an operator tells a slow step from a retried one.

A model call is not idempotent at the provider. If the worker dies after the provider charged but before the result
row committed, the retry pays again. The exposure is bounded by the lease window and by `maxSteps`; the gateway never
retries a call that already returned, so this is a crash window, not a steady-state cost.

---

## 4. Model gateway

`packages/gateway` is the only path from runtime code to a model. Agent code calls
`gateway.complete({ profile, messages })`; it never imports a provider SDK (docs/02 §5, AD-7).

| Concern | Behaviour |
| --- | --- |
| Profiles | `fast` / `balanced` / `deep`, each with a model, token ceiling and integer paise-per-million-token rates |
| Money | Integer paise, rounded up per call; a call that used a token is never billed as free |
| Retries | Retryable provider errors (429/5xx) retried with linear backoff; 4xx and schema errors are final |
| Timeout | Hard per-call deadline via `AbortController`, surfaced as `timeout` |
| Cancellation | Caller signal aborts the in-flight request and surfaces as `aborted` |
| Providers | `scripted` (offline, deterministic, can simulate slow/failing turns) and OpenAI-compatible over `fetch` |

Every success writes a `model_calls` row, a `usage_ledger` row (kind `model`, quantity tokens, cost paise) and a
`step.succeeded` event in the same transaction as the step result. Every failure writes a `model_calls` row with
status `failed` or `timeout` before the task is closed.

---

## 5. Gate evidence

| Gate item | Test | Result |
| --- | --- | --- |
| 5-step run completes | `a five-step agent run completes through the model gateway` | pass |
| Resumes after worker kill | `a killed worker resumes the task at the interrupted step` (SIGKILL mid-step) | pass |
| Pauses at a budget cap | `a cost cap pauses the task instead of spending past it` | pass |
| Visible pause, never a silent stop | `a step kind the runtime cannot execute pauses the task visibly` | pass |
| Gateway contract | 8 unit tests: cost rounding, retries, timeout, cancellation, exhaustion, unknown profile | pass |

Full gate at the time of writing: `npm run typecheck` 0 errors, `npm run lint` 0 problems, `npm test` **59 tests, 12
suites, 0 failures**. The worker tests run the real process (`node --import tsx apps/worker/src/main.ts`) against a
throwaway database, as the RLS-scoped role. The kill test asserts all of:

- every step ends `succeeded`, with attempts `[1, 1, 2, 1, 1]`;
- exactly 5 `model_calls` rows — completed steps were not paid for twice;
- exactly one `step.lease_expired` event;
- the task is still `running` while the lease belongs to the dead worker, and only the reaper moves it.

Reproduce:

```bash
npm run db:up
MIGRATION_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/postgres npm test
DATABASE_URL=postgresql://gaas_api:gaas_api_local_dev@127.0.0.1:55432/gaas_dev npm run worker
```

---

## 6. Deliberately not in this slice

None of these are hidden behind a stub; each is simply absent, and the runtime pauses or fails visibly rather than
pretending.

| Missing | Consequence today |
| --- | --- |
| `POST /v1/tasks` admission API | Tasks must be enqueued directly (the test harness does this). Admission checks, plans and budget headroom are Phase 2 work |
| Tool adapters (3) and the tool gateway | Only `model` steps execute; other kinds pause the task with `unsupported_step_kind` |
| Approval steps | Not reachable until tool steps exist; approvals table is unused by the worker |
| Cancel endpoint and mid-call abort | Cancellation is observed at step boundaries; an in-flight model call is not aborted from another connection |
| Token pre-authorisation (reserve → call → settle) | Cost is enforced after each step, so at most one step's spend can pass a cap |
| Per-org concurrency caps | Not enforced; one tenant can occupy all workers |
| Registry publishing rules, eval gates | Agent versions are pinned rows; publishing workflow is untouched |
| Workflow engine (DAG, conditions, parallel/join) | Phase 3 |

---

## 7. Operating notes

- `WORKER_LEASE_SECONDS` (default 60) is the crash-detection window. It must be several times the heartbeat interval
  (TTL/3) and longer than a normal step, or a slow but healthy worker will be reaped.
- `WORKER_MAX_STEPS` / `WORKER_MAX_COST_PAISE` are the default caps; a task can override them in `tasks.budget`.
- Reaping is safe to run from every worker and on every poll interval: `SKIP LOCKED` means one winner.
- The worker refuses to start against a schema version it does not expect, exactly like the API.
- `MODEL_PROVIDER=scripted` is for local runs and tests only; production defaults to `openai` and fails fast without
  `OPENAI_API_KEY`.
