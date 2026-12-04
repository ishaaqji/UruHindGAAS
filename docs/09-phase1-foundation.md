# 09 — Phase 1: Foundation (status)

Status: **delivered, gate green** · Owner: Eng lead · Date: 2026-11-09

The Phase 1 gate in [08 §1](08-roadmap-and-gates.md) is "cross-tenant RLS suite green; auth abuse tests green; CI
blocks on lint+test+dep-scan". This document records the evidence, the design decisions that make the gate meaningful,
and every place the implementation differs from the plan.

---

## 1. Gate evidence

| Gate item | Evidence | Result |
| --- | --- | --- |
| Cross-tenant RLS suite green | `tests/integration/rls.test.ts` — 16 tests over 32 RLS tables | pass |
| Auth abuse tests green | `tests/integration/auth.test.ts` — 23 tests (auth, RBAC, tenant scoping over HTTP, audit chain) | pass |
| Unit primitives | `tests/unit/primitives.test.ts` — 8 tests (scrypt, tokens, canonical JSON, permission checks) | pass |
| CI blocks on lint + test + dep scan | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — lint, typecheck, `npm test`, `npm audit --omit=dev` | configured |
| Type safety | `npm run typecheck` (strict, `noUncheckedIndexedAccess`) | pass, 0 errors |
| Lint | `npm run lint` (typescript-eslint, flat config) | pass, 0 problems |

`npm test` → **47 tests, 10 suites, 0 failures, exit 0**. Suites run with `--test-concurrency=1`; each file creates its
own throwaway database, migrates it with the real runner, and starts the API against a non-superuser role.

Reproduce:

```bash
npm install
npm run db:up
MIGRATION_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/postgres npm test
```

---

## 2. What ships

```
apps/api/src/          config, JSON logger with redaction, router, respond helpers,
                       routes/{health,auth,members,agents,audit}, services/session, app, main
packages/shared/src/   HttpError + error codes, canonical JSON, request validators
packages/db/src/       pool factory, withContext/withTenant, hash-chained audit,
                       checksummed migration runner + CLI
packages/auth/src/     scrypt hashing, session tokens, built-in roles/permissions
db/schema.sql          0001_init — the base schema (37 domain tables, 20 enums, 32 RLS tables)
db/migrations/         0002_identity_sessions — current_user GUC, sessions, organizations RLS
tests/                 harness (per-suite database + server), RLS suite, auth suite, unit suite
scripts/               local-postgres.sh — rootless PG16 + pgvector up/down/status/reset
```

API surface: `/healthz`, `/readyz`, `/v1/auth/{signup,login,logout}`, `/v1/me`, `/v1/members`,
`/v1/members/invite`, `/v1/members/:id`, `/v1/agents`, `/v1/agents/:id`, `/v1/audit`, `/v1/audit/verify`.
Details in [apps/api/README.md](../apps/api/README.md); schema and grant rules in [db/README.md](../db/README.md).

---

## 3. The isolation design, and why it needed new plumbing

`FORCE ROW LEVEL SECURITY` plus `app.current_org` was already in the Phase 0 schema, but a session cannot use it
directly: to set the tenant you must know the tenant, and the tenant lives in the session row that RLS will not let you
read yet. Three additions close that loop in `0002`:

1. `app.session_lookup(token_hash)` — a single `SECURITY DEFINER` function, `EXECUTE` revoked from `PUBLIC`, that
   resolves *only* the session row for a hash. It is the one privileged read in the system, and it returns no tenant
   data beyond the ids needed to pin context.
2. `app.current_user` — a second transaction-local GUC, with permissive-self policies on `memberships` and `sessions`
   (`user_id = app.current_user()`). A user can always see their own memberships; nothing else.
3. `organizations` gets RLS with `id = app.current_org() OR EXISTS(own membership)`, so signup pins the new org id
   *before* inserting and needs no exemption from the policy.

Everything after the lookup — membership check, org status, permissions, session touch — runs under RLS. There is no
code path that reads tenant tables without `app.current_org` set.

Tested, not asserted: the suite queries every tenant table with no context (0 rows), with org A (its own rows), and
with org B (0 rows of A); a write carrying a foreign `organization_id` is rejected by the `with check` clause; a
cross-tenant update touches 0 rows; the cost view respects RLS through `security_invoker`.

---

## 4. Migrations

`db/schema.sql` **is** `0001_init`; there is no duplicate copy to drift. Later changes are `db/migrations/NNNN_name.sql`.

- Each migration and its `schema_migrations` row commit in one transaction — an applied migration leaves no partial
  state.
- Checksums are verified on every run. Editing an applied migration fails loudly:

  ```
  migration 0001_init changed after being applied (recorded a5f539cfe909…, file dc256d60fb71…).
  Migrations are forward-only: add a new migration instead.
  ```

  This was exercised for real during Phase 1: a missing grant was fixed in the base schema, which forced a local
  database reset rather than a silent edit.
- Re-running is idempotent (`applied: [], skipped: [0001_init, 0002_identity_sessions]`).

Two grant defects were found by the isolation suite and fixed in the base schema: `agent_tools` and
`agent_permissions` had RLS but no grants, so the app role could not read tables the policies already protected.
That is exactly the failure mode the catalog test exists to catch.

---

## 5. Deviations from the plan

Recorded here because docs that do not match reality are worse than no docs.

| Planned | Shipped | Why | Cost / when |
| --- | --- | --- | --- |
| Redis for queue, locks, rate limits | Deferred to Phase 2 | Nothing in Phase 1 needs a queue; login throttling fits in the database | Throttling is per-account in Postgres (`failed_login_count`, `locked_until`). Distributed rate limits arrive with the worker pool |
| Fastify (or similar) HTTP framework | `node:http` router, `<150` lines | Three primitives used, zero runtime dependencies added | No schema-based validation yet; request validators in `@gaas/shared` are explicit instead |
| Docker Compose for local Postgres | `scripts/local-postgres.sh` (micromamba → PG 16.15 + pgvector 0.7.4, port 55432) | No Docker socket or root in the build environment | CI uses the `pgvector/pgvector:pg16` service container instead; both paths were exercised |
| Email-delivered invitations | `POST /v1/members/invite` creates the member in `invited` state | No mailer chosen yet | Invite acceptance UI/token lands with the dashboard (Phase 6); until then an admin sets the password out of band |
| KMS-backed credential encryption | `credentials` table stores ciphertext + `kms_key_id` | Encryption path belongs with the tool adapters that use secrets (Phase 2) | Table shape is already correct; no plaintext column exists to migrate away from |

Nothing else in the Phase 1 deliverable list (monorepo, CI/CD, Postgres + migrations + RLS, auth, orgs, RBAC, secrets
storage, audit, API skeleton) was deferred.

---

## 6. Security properties with a test behind them

| Property | How it is enforced | Test |
| --- | --- | --- |
| Tenant isolation | `FORCE RLS` + `app.current_org` per transaction | 32 tables × {no context, own org, other org} |
| No cross-tenant write | `with check` on every tenant table | foreign `organization_id` insert fails; body injection ignored |
| No existence leak | RLS makes a foreign id indistinguishable from missing | foreign agent id → `404`, never `403` |
| Token theft from DB is useless | only SHA-256 of the token is stored | session row ≠ token; hash matches |
| No account enumeration | identical `401 invalid_credentials`; dummy scrypt for unknown emails | timing-equivalent path asserted by message/body equality |
| Brute force | 5 failures → 15 min lock, `429` + `retry-after` | correct password stays locked during the window |
| Session revocation | `revoked_at`, checked on every request | logout → 401, replay → 401 |
| Org suspension | status checked during authenticate | `403 org_suspended` |
| Audit tamper | hash chain over 11 exact-round-trip fields | edit a row as owner → `valid: false` |
| Immutable history | grants: no `UPDATE`/`DELETE` for the app role | `has_table_privilege` per append-only table |
| Impersonation via header | org always from the session | `x-org-id` has no effect |
| Fail-closed boot | `/readyz` and boot compare `schema_migrations` | 503/exit 1 on version mismatch |

---

## 7. Open items before Phase 2

1. ~~**Worker + queue.**~~ Delivered in the Phase 2 runtime slice: lease-based claim, step engine, model gateway and
   crash resume, with evidence in [10](10-phase2-runtime.md). Tool adapters and the task admission API remain.
2. **Real Redis** for distributed locks and rate limits, per §5.
3. **KMS encryption path** for `credentials`.
4. **Managed Postgres.** All runtime evidence is from PostgreSQL 16.15 (local) and the CI container; no managed
   provider has been exercised, so connection limits, extension availability and failover behaviour are unverified.
5. **Invite acceptance** and password reset (no reset flow exists yet — deliberate, it needs the mailer).
