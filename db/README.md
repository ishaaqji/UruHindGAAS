# Database

PostgreSQL 16 + pgvector. One database, many tenants. Isolation is enforced by the database, not by application
conventions.

| Path | Contents |
| --- | --- |
| `schema.sql` | The base schema — it *is* migration `0001_init`, not a copy of it |
| `migrations/NNNN_name.sql` | Forward-only changes after the base |

## Running migrations

```bash
npm run db:up        # rootless local Postgres + pgvector, then migrate
npm run db:migrate   # apply pending migrations
npm run db:status
```

The runner connects as the schema owner (`MIGRATION_DATABASE_URL`), not as the application role. The API must connect
as a **non-superuser** that is a member of `gaas_app` (`DATABASE_URL`), because `FORCE ROW LEVEL SECURITY` is what makes
the isolation real.

## How the runner behaves

- `public.schema_migrations` records version, checksum and applied-at, in the **same transaction** as the DDL. A
  migration either fully applies or leaves no trace.
- An applied migration whose file content changed is a hard error
  (`Migrations are forward-only: add a new migration instead`). Fixing a released migration means a new file.
- Migrations apply in filename order; `0001_init` is `schema.sql`.

To add a change: `db/migrations/0004_what_changed.sql`, ending in `commit;`. The runner injects the bookkeeping row into
that transaction.

## Tenant isolation

Two transaction-local settings drive every policy (`set_config(..., is_local => true)`, so nothing leaks between
pooled borrowers):

| Setting | Purpose |
| --- | --- |
| `app.current_org` | The tenant predicate: `organization_id = app.current_org()` |
| `app.current_user` | Self-service rows: a user's own memberships and sessions |

`withTenant(pool, orgId, fn)` in `@gaas/db` sets both inside a transaction. There is no fallback: a query with no
context sees zero tenant rows.

Details that are easy to get wrong:

- Built-in roles have `organization_id IS NULL` and are readable by every tenant; `role_permissions` has no
  `organization_id` and is scoped through `roles`.
- `users` is global (a person may belong to several organisations); `sessions` is tenant-scoped.
- `app.session_lookup(token_hash)` is the single `SECURITY DEFINER` read: it resolves a token *before* an org is known.
  Everything after it runs under RLS. It is not executable by `PUBLIC`.
- Signup pins `app.current_org` to the new org id before inserting, so `organizations` needs no RLS exemption.

## Worker leases

The worker is an RLS-scoped client too, so it cannot scan `tasks` across tenants. Three `SECURITY DEFINER` functions
are the only cross-tenant operations, and none of them returns tenant content — ids only:

| Function | Purpose |
| --- | --- |
| `app.claim_task(worker_id, lease_seconds)` | Locks one queued (or lease-expired) task with `FOR UPDATE SKIP LOCKED` and stamps owner + lease |
| `app.reap_expired_leases()` | Requeues tasks whose lease died and resets the interrupted step to `pending` |
| `app.release_task(task_id, worker_id)` | Hands a task back on graceful shutdown instead of waiting out the lease |

`tasks` carries `worker_id`, `lease_expires_at` and `heartbeat_at`; `task_steps.attempt` counts starts (0 = never
started), so a resumed step shows `attempt = 2`. All three functions are revoked from `PUBLIC`. See
[docs/10](../docs/10-phase2-runtime.md).

## Grants

`gaas_app` is deliberately narrow: `select, insert, update` on mutable tenant tables, `select, insert` on append-only
tables (`audit_logs`, `task_events`, `security_events`, `model_calls`, `tool_calls`, `usage_ledger`), `select` only on
curated catalogues (`plans`, `tools`, `tool_versions`, `permissions`), and **no `DELETE` anywhere**. Audit history is
verified by a hash chain (`verifyAuditChain`), so "no update, no delete" is a database property, not a code review
habit.

## Resetting a local database

```bash
bash scripts/local-postgres.sh reset   # wipes .local/pgdata and re-migrates
```
