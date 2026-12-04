# 06 — Data Model

Status: Phase 1 · Schema: [`../db/schema.sql`](../db/schema.sql) (= migration `0001_init`) · Migrations: [`../db/migrations/`](../db/migrations/) · Owner: Platform

---

## 1. Conventions

| Concern | Rule |
| --- | --- |
| Tenancy | Every tenant-scoped table has `organization_id uuid not null` and RLS forced on it |
| IDs | `uuid` (`gen_random_uuid()`); upgrade to UUIDv7 when ordering pressure appears |
| Money | `integer` paise (INR). No floats, ever |
| Time | `timestamptz`, UTC in storage, `Asia/Kolkata` for display/schedules |
| Soft delete | `status`/`deleted_at`, never `DELETE` from the app role |
| Immutability | `*_versions`, `*_calls`, `*_events`, `audit_logs`, `usage_ledger` are append-only |
| JSON | `jsonb` only for genuinely schema-less payloads (tool args, step output, spec body) |
| Vectors | `vector(1536)` + HNSW cosine, always filtered by org + permission tag first |

The app role has no `DELETE` grant on any table and no `UPDATE` grant on append-only tables. That is what makes the
audit trail evidence rather than a suggestion.

---

## 2. Isolation model

```sql
begin;
set local app.current_org = '00000000-0000-0000-0000-000000000000';  -- per request transaction
select * from tasks;   -- RLS filters to that org, always
commit;
```

Three layers, in order:

1. **API** derives org from the authenticated session/membership — never from a request body or header.
2. **Postgres RLS** (`FORCE ROW LEVEL SECURITY`, policy `organization_id = app.current_org()`) makes the filter
   mandatory even for a buggy query.
3. **Query scoping** in the data layer as the third, visible layer.

If `app.current_org` is unset, `app.current_org()` returns NULL and the policy yields zero rows. Fail-closed by
construction: a missing setting is an empty result, not a full table read.

Global (non-tenant) tables: `users`, `plans`, `permissions`, `tools`, `tool_versions`. Membership is what ties a
user to an org; `memberships` itself is RLS-protected.

Phase 1 added a second transaction-local setting, `app.current_user`, for the two reads that must work before a tenant
is known: `memberships` and `sessions` also allow `user_id = app.current_user()`. `organizations` is RLS-protected as
well (`id = app.current_org()` or an own membership), so signup pins the new org id before inserting rather than
exempting the table. Resolving a token goes through `app.session_lookup(token_hash)` — the system's only
`SECURITY DEFINER` read, with `EXECUTE` revoked from `PUBLIC`.

`schema_migrations` is runner bookkeeping, not a domain table: **37 domain tables** plus that one.

---

## 3. Table groups (37 tables)

| Group | Tables | Notes |
| --- | --- | --- |
| Identity | `organizations`, `users`, `memberships`, `roles`, `permissions`, `role_permissions`, `sessions` | `roles.organization_id` NULL = built-in; `role_permissions` inherits tenancy via `roles`; `sessions` stores a SHA-256 token hash only, revocable via `revoked_at` |
| Registry | `agents`, `agent_versions`, `tools`, `tool_versions`, `agent_tools`, `agent_permissions` | Versions immutable; runs pin version ids |
| Execution | `tasks`, `task_steps`, `task_events` | `task_events` append-only, the trace source of truth; `tasks` carries the worker lease (`worker_id`, `lease_expires_at`, `heartbeat_at`); `task_steps.attempt` counts starts (0 = never started) |
| Workflow | `workflows`, `workflow_versions`, `workflow_runs` | Definition jsonb, pinned per run |
| Memory | `memories` | Scoped agent/user/org + TTL; optional embedding |
| Knowledge | `knowledge_sources`, `documents`, `document_chunks` | `organization_id` denormalised onto chunks for RLS |
| Governance | `approvals`, `audit_logs`, `security_events` | Hash-chained audit |
| Metering | `model_calls`, `tool_calls`, `usage_ledger` | Ledger is the only billing source |
| Billing | `billing_accounts`, `plans`, `subscriptions`, `invoices` | One active subscription per org (partial unique index) |
| Secrets | `credentials` | Ciphertext + KMS key ref only; never a plaintext column |
| Evals | `eval_suites`, `eval_cases`, `eval_runs` | Publish gate evidence |

---

## 4. State machines stored as enums

`task_status`: `queued → running → {paused | waiting | succeeded | failed | cancelled | needs_human}`, plus
`rejected` from admission. `step_status`: `pending → running → {succeeded | failed | blocked | skipped | cancelled}`.
Transitions are validated in code; the DB stores the result. Terminal states are terminal — a "succeeded" task is
never reopened, a retry creates a new task with `parent_task_id`.

---

## 5. Budget & metering flow

```
admission:   org monthly cap check        → reject 402
pre-step:    step/tool/token reserve      → pause if exhausted
post-call:   actual tokens & cost settle  → model_calls / tool_calls row
post-step:   usage_ledger append          → billing + dashboards read from here
nightly:     reconcile ledger vs invoice  → AC-9 (≤2% deviation)
```

`usage_ledger` is append-only and is the only thing billing is allowed to read. Dashboards may read aggregates; they
may never be the source of an invoice.

---

## 6. Retrieval & permissions

`document_chunks` carries `permission_tags text[]`. A retrieval query is always:

```sql
select content
from document_chunks
where organization_id = app.current_org()          -- RLS also enforces
  and permission_tags && $1                        -- caller's granted tags
order by embedding <=> $2
limit 8;
```

Two independent filters (RLS + tags), because "the model only sees what its role allows" is a security claim and
should not rest on one predicate.

---

## 7. Retention

| Data | Retention | Reason |
| --- | --- | --- |
| `task_steps` / `task_events` | 90 days hot, 12 months cold (S3) | Debuggability vs cost |
| `audit_logs` | 24 months minimum, append-only | Compliance and disputes |
| `model_calls` / `tool_calls` | 90 days, then aggregates | Volume |
| `documents` / chunks | until customer deletes | Customer-owned |
| `security_events` | 24 months | Incident forensics |
| Prompt/response bodies | 30 days default, configurable | PII minimisation |

Org deletion = hard delete of tenant rows plus S3 prefix, with a deletion certificate row in `audit_logs`.

---

## 8. Migrations

Forward-only, numbered, reviewed, and never destructive in one step (add → backfill → switch → drop). Each migration
runs as a distinct role with DDL rights; the runtime role never has DDL. RLS policies are part of the migration, so
a new table without a policy fails review by construction.

---

## 9. Capacity (rough, MVP)

| Item | Estimate |
| --- | --- |
| 5 pilot orgs | < 1 GB, single 2 vCPU Postgres |
| 1k tasks/day, 6 steps | ~6k step rows + ~12k calls/day → trivial |
| Chunks | 10k docs × 40 chunks × 1536 dims ≈ 1.2 GB vectors |
| First real scaling pressure | Vector recall latency, then worker concurrency — not table size |

The honest scaling statement: nothing in this schema needs replacing before a few hundred paying orgs. Anything
built for that scale today would be paid for monthly and used never.
