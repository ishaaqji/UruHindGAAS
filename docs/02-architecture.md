# 02 — Architecture

Status: Phase 0 deliverable · Owner: Engineering · Supersedes: none

---

## 1. Layer map

The blueprint's seven layers, mapped to the components Phase 1–6 actually builds. Nothing here is aspirational;
each box has an owner, a table set and a failure mode.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ CONTROL PLANE (config, truth, money)                                     │
│  Identity · Org & RBAC · Agent Registry · Tool Registry · Policy ·       │
│  Approvals · Budgets · Billing · Audit                                   │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ reads immutable versions, writes decisions
┌───────────────▼──────────────────────────────────────────────────────────┐
│ EXECUTION PLANE (does work, holds no authority)                          │
│  Supervisor ──▶ Workflow Engine ──▶ Agent Runtime ──▶ Step Engine        │
│                       │                  │                               │
│                       ▼                  ▼                               │
│                 Tool Gateway        Model Gateway                        │
│                 (MCP + REST)        (provider routing)                   │
└───────────────┬──────────────────────────────────────────────────────────┘
                │
┌───────────────▼──────────────────────────────────────────────────────────┐
│ DATA PLANE                                                               │
│  Postgres (truth + pgvector) · Redis (queue, locks, rate limits) ·        │
│  S3 (documents, artifacts, traces)                                       │
└──────────────────────────────────────────────────────────────────────────┘
                │
┌───────────────▼──────────────────────────────────────────────────────────┐
│ INTEGRATIONS  customer systems: CRM, mail, calendar, sheets, ERP, HTTP   │
└──────────────────────────────────────────────────────────────────────────┘
```

**The single most important structural rule:** the execution plane holds **no authority**. It cannot grant itself a
tool, raise a budget, widen a knowledge scope or skip an approval. All of that is decided by the control plane and
passed in as an immutable, signed-down *run context*. If a worker is compromised, the blast radius is the current
step's allowed tool, not the tenant.

---

## 2. Task lifecycle (the request path)

```
1. Trigger      user/cron/webhook  ──▶ POST /v1/tasks
2. Admit        authn → org → RBAC → plan limits → budget headroom
                  │ reject (402/403/429) with a machine-readable reason
3. Resolve      pick published agent_version / workflow_version (pin, never "latest")
4. Snapshot     freeze RunContext: allowed tools+scopes, knowledge tags, budgets,
                approval thresholds, credential handles (opaque refs, not secrets)
5. Plan         Supervisor produces an ordered plan; plan is persisted before execution
6. Execute      step loop: check budget → check policy → call model/tool → validate
                output → write event → advance
7. Verify       schema validation + task-specific verifier + optional second-model check
8. Gate         any high-risk action resolves to an approval; run pauses DURABLY
9. Report       result + cost + trace: tasks.output, usage_ledger, task_events; update CRM/etc.
10. Close       terminal state, timers stopped, budget released, audit row written
```

Steps 4 through 8 are all persisted before they act, in that order. Persist-then-act is what makes crash recovery
and "no side effects after cancel" possible; act-then-persist cannot be repaired later.

---

## 3. Runtime: the step engine

A **task** is one root request. A **step** is one model call or one tool call inside it.

```
task (status)                      step (status)
queued ─▶ running ─▶ succeeded     pending ─▶ running ─▶ succeeded
   │         │          │                       │  │
   │         ├─▶ paused (awaiting approval)     │  ├─▶ failed (retryable)
   │         ├─▶ waiting (child task)           │  ├─▶ failed (terminal)
   │         └─▶ cancelled / failed             │  └─▶ skipped
   └─▶ rejected (admission)                     └─▶ blocked (budget/policy)
```

Every step row carries `attempt`, `idempotency_key`, `tokens_in/out`, `cost_paise`, `latency_ms`. Reruns reuse the
key, so a retried email send or CRM write cannot double-apply.

**Loop control** (the blueprint's infinite-loop threat) is enforced by three independent counters, all checked
before each step: `max_steps`, `max_tool_calls`, `max_agent_hops`. Exceeding any one converts the task to `paused`
with reason `budget_exceeded` — never a silent stop, because the customer has to see why.

---

## 4. Budget model

One place computes and enforces money: `usage_ledger`, read inside the same transaction that claims the next step.

| Dimension | Unit | Enforced at | On breach |
| --- | --- | --- | --- |
| Steps | count | pre-step | pause + explain |
| Tool calls | count | pre-call | pause |
| Tokens | count | pre-call (estimated), post-call (actual) | truncate context, then pause |
| Cost | paise | post-step, pre-next-step | pause, require budget approval |
| Wall clock | seconds | watchdog timer | kill step, mark timeout |
| Monthly org cap | paise | admission + pre-step | reject new tasks, notify owner |

Pre-authorising spend (reserve → call → settle) prevents two parallel steps from both passing a check against the
same remaining budget.

---

## 5. Model Gateway

Agent code never imports a provider SDK. It calls `gateway.complete(profile, messages, tools)`.

Responsibilities: provider routing by cost/quality profile, retries and fallback, per-org rate limiting, token
accounting, streaming, prompt/response persistence for traces, PII redaction option, and a hard timeout ceiling.

Consequence: swapping `gpt-*` for `claude-*` or a local model is a config change in `model_profiles`, not a code
change. This is the whole vendor-lock-in answer.

---

## 6. Tool Gateway

Two adapter families behind one interface: **MCP servers** (for third-party context/tool ecosystems) and **REST/HTTP
adapters** (for customer systems that will never speak MCP).

Every call passes, in order: scope check → approval check → SSRF/egress allowlist → credential injection (in the
gateway, never in the prompt) → timeout → response size cap → PII/secret scrub on the way back → `tool_calls` row.

MCP is a *tool and context integration layer* here, not the platform's architecture. The platform stays a complete
execution system whether a given tool arrives via MCP or plain HTTP.

---

## 7. Memory

| Tier | Lives in | Lifetime | Read by |
| --- | --- | --- | --- |
| Short-term | prompt context window | one model call | current step |
| Working | `tasks.input`, `task_steps.output`, plan object | one task | supervisor + steps |
| Long-term | `memories` (scoped agent/user/org) | until TTL | agents with matching scope |
| Organisational | `documents` + `document_chunks` | until deleted | retrieval, filtered by permission tag |

Structured facts (customer name, price, stage) go in relational columns; only genuinely fuzzy text goes into
vectors. A vector index is not a database, and treating it as one is how agent systems lose the ability to answer
"what is this customer's phone number".

---

## 8. Reliability

- **Outbox pattern.** Business state and `task_events` are written in one transaction; a relay publishes
  post-commit. No lost events, no dual-write lies.
- **Claim with a lease.** Steps are claimed with `FOR UPDATE SKIP LOCKED` plus a lease expiry; a dead worker's lease
  expires and the step is retried with the same idempotency key.
- **Durable pause.** Approvals do not hold a worker. The run is serialised to the DB and resumed by event.
- **Backpressure.** Per-org concurrency caps in Redis; a noisy tenant cannot starve the queue.

---

## 9. Deployment (Phases 1–6)

```
Next.js (dashboard) ─┐
                     ├─▶ API (Node/TS, modular monolith) ─▶ Postgres 16 (primary + replica)
Worker pool (N) ─────┘            │                        ─▶ Redis (BullMQ, locks)
                                  └─▶ S3 (docs, artifacts, traces) ─▶ Model/Tool gateways
```

One repo, one deployable API, one worker image, one database. Modules: `identity`, `registry`, `runtime`,
`workflow`, `knowledge`, `tools`, `governance`, `billing`, `observability`. Modules talk through interfaces and the
outbox, so splitting a module into a service later is mechanical, not a rewrite.

Kubernetes, service mesh and multi-region wait until a paying customer's traffic or a compliance requirement forces
them. Premature distribution buys operational cost and buys zero product learning.

---

## 10. Decisions (ADR summary)

| # | Decision | Rationale | Rejected alternative |
| --- | --- | --- | --- |
| AD-1 | Postgres RLS for tenancy | Defence in depth; app bug cannot cross tenants | Schema-per-tenant (migration pain), app-only filtering (single bug = breach) |
| AD-2 | Immutable agent/workflow versions, runs pin IDs | Reproducible runs, safe rollback, honest evals | Mutable "latest" (untraceable regressions) |
| AD-3 | Persist-then-act ordering | Crash recovery, no post-cancel side effects | Act-then-log (unrecoverable) |
| AD-4 | Custom orchestration, framework-agnostic | LangGraph-class tools are useful but must not own our state model | Framework as the platform |
| AD-5 | Budget as a first-class security control | Bounds cost abuse, loops, exfil attempts | Rate limits only |
| AD-6 | pgvector, not a vector DB | One datastore, transactional retrieval with permission filters | Separate vector service (consistency + authz gaps) |
| AD-7 | Model gateway in-house | No lock-in, real cost metering, central redaction | Direct provider SDK calls |
| AD-8 | Modular monolith | Fast iteration, single migration path | Microservices, K8s day one |
| AD-9 | Tools as registry rows with scopes | Auditable, revocable, testable permissions | Prompt-level instructions ("please don't refund") |
| AD-10 | Money in integer paise | Exact billing arithmetic | Floats, `numeric` with implicit casts |

---

## 11. Non-goals

We are not building: a model, a GPU cluster, a general chat product, an agent IDE, a no-code website builder, or an
autonomous trader. Each is either someone else's moat or a compliance cliff.
