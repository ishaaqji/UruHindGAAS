# UruHind GAAS

**Agentic as a Service** — AI agents that don't just answer, they plan, execute, verify and report.

> UruHind GAAS — AI Agents That Get Work Done.

This repository contains the **Phase 0 (Product Definition)** pack — vision, PRD, architecture, threat model, agent
and workflow specs, pricing — the **Phase 1 (Foundation)** code built on it: a running API, a checksummed migration
runner, database-enforced tenant isolation, and the cross-tenant test suite that proves it — and the **Phase 2
runtime** that claims queued tasks, executes steps through an internal model gateway, and resumes when a worker is
killed mid-step.

Gate evidence and every deviation from plan are recorded in
[docs/09-phase1-foundation.md](docs/09-phase1-foundation.md) and
[docs/10-phase2-runtime.md](docs/10-phase2-runtime.md).

---

## What UruHind GAAS sells

An outcome, not an agent. The customer asks for a result; the platform composes, runs, supervises and audits the
agent system that produces it.

| Customer says | Platform composes |
| --- | --- |
| "Mujhe roz naye leads chahiye." | Lead Research → Qualification → CRM → Follow-up → Reporting |
| "Meri invoices aur payments manage karo." | Invoice → Verification → Reminder → Reconciliation → Finance Report |
| "Mere YouTube channel ke liye content prepare karo." | Research → Script → Translation → Thumbnail Brief → SEO → Publish Assist → Analytics |

Positioning, stated once so it does not drift:

> **UruHind GAAS is an agent execution platform that lets businesses deploy, govern and operate AI workers.**

Not a chatbot company. Not an AI dev agency.

---

## Repository map

| Path | Contents |
| --- | --- |
| [docs/01-prd.md](docs/01-prd.md) | Problem, personas, MVP scope (in/out), onboarding, acceptance criteria |
| [docs/02-architecture.md](docs/02-architecture.md) | 7 layers mapped to components, execution lifecycle, budgets, gateway design, ADRs |
| [docs/03-agent-spec.md](docs/03-agent-spec.md) | Agent registry contract, versioning lifecycle, tool scopes, risk policy, eval gates |
| [docs/04-workflow-spec.md](docs/04-workflow-spec.md) | Workflow DSL, node semantics, approval nodes, failure/retry rules |
| [docs/05-security-threat-model.md](docs/05-security-threat-model.md) | Assets, trust boundaries, 14 agent-specific threats, controls, red-team gate |
| [docs/06-data-model.md](docs/06-data-model.md) | Table groups, tenant isolation via RLS, append-only rules, money/time/ID conventions |
| [docs/07-pricing-and-business-model.md](docs/07-pricing-and-business-model.md) | Unit economics first, plan table, budget caps, margin math, what pilots must validate |
| [docs/08-roadmap-and-gates.md](docs/08-roadmap-and-gates.md) | 8 phases with testable exit gates, staffing, risk register |
| [docs/09-phase1-foundation.md](docs/09-phase1-foundation.md) | Phase 1 deliverables, gate evidence, deviations, Phase 2 entry criteria |
| [docs/10-phase2-runtime.md](docs/10-phase2-runtime.md) | Worker leases, step engine, model gateway, crash-resume evidence, remaining Phase 2 scope |
| [db/schema.sql](db/schema.sql) | PostgreSQL 16 + pgvector base schema — it **is** migration `0001_init`: 37 tables, enums, RLS, grants, seeds |
| [db/migrations/](db/migrations/) | Forward-only migrations after the base; each applies in one transaction with its bookkeeping row |
| [apps/api/](apps/api/) | Phase 1 HTTP API: health/readiness, auth + sessions, members, agent registry, audit |
| [apps/worker/](apps/worker/) | Phase 2 worker: lease-based claim, step engine, budget pauses, graceful shutdown |
| [packages/](packages/) | `shared` (errors, validation, canonical JSON, logging) · `db` (pool, tenant context, migrations, audit chain) · `auth` (scrypt, tokens, RBAC) · `gateway` (model profiles, retries, integer-paise cost, no provider SDK) |
| [tests/](tests/) | Cross-tenant RLS suite, auth-abuse suite, worker kill/resume suite, unit tests — one throwaway database per suite |
| [scripts/local-postgres.sh](scripts/local-postgres.sh) | Rootless Postgres 16 + pgvector for machines without Docker |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | CI gate: lint + typecheck + tests + dependency scan |
| [agents/](agents/) | The five MVP agents as versioned specs: research, business assistant, sales, content, reporting |

---

## Assumptions made while writing this pack

Recorded here because they are load-bearing and cheap to challenge now, expensive later:

1. **Single Postgres database, RLS-enforced tenancy.** Tenant isolation is a database guarantee (`FORCE ROW LEVEL
   SECURITY` + a per-transaction `app.current_org` GUC), not an application-code convention. See
   [docs/06](docs/06-data-model.md).
2. **Postgres 16+ with `pgvector`.** No separate vector database until retrieval quality, not volume, demands it.
3. **Money is stored as integer paise.** No floats, no `numeric` rounding drift in billing paths.
4. **Modular monolith + worker pool** for Phases 1–6. Kubernetes, service mesh and multi-region are explicitly out.
5. **The five MVP agents all run on one runtime.** Five agents must never mean five architectures.
6. **Currency is INR, market is India-first SME + content/media**, per the phase-1 vertical recommendation.
7. **Model access goes through an internal gateway.** No provider SDK is imported by agent code, so no vendor lock-in.

---

## How to use this repo

```bash
npm install
npm run db:up     # rootless Postgres 16 + pgvector, then apply migrations
npm run dev       # API on 127.0.0.1:3000
npm run worker    # task worker (scripted model provider by default)
npm test          # RLS + auth abuse + worker kill/resume + unit suites
```

The database is the isolation boundary. Every query runs as `gaas_app` with `app.current_org` pinned for the
transaction, so a missing tenant context yields zero rows rather than a full table read. `npm test` creates a
throwaway database per suite, migrates it with the real runner, and asserts that one organisation cannot read, write
or infer a single row belonging to another.

Every agent spec in `agents/` must validate against the contract in [docs/03](docs/03-agent-spec.md) before it is
allowed into the registry, and must pass its eval suite before `status: published`.

---

## The one strategic rule

If a proposed feature does not improve **verified task completion under governance** — plan, execute, verify,
approve, report — it waits. That single line is what separates this platform from an agent demo.
