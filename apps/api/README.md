# `@gaas/api`

The Phase 1 HTTP skeleton: framework-free (`node:http`), no runtime dependencies beyond `pg`. Every request runs
against the RLS-scoped application role, so tenancy is enforced by Postgres even when a handler forgets.

```bash
npm run db:up                 # local Postgres + migrations
export DATABASE_URL=postgresql://gaas_api:gaas_api_local_dev@127.0.0.1:55432/gaas_dev
npm run dev                   # listens on 127.0.0.1:3000
```

## Endpoints

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/healthz` | public | Liveness only — never touches the database |
| `GET` | `/readyz` | public | 503 unless `schema_migrations` matches the code's expected version |
| `POST` | `/v1/auth/signup` | public | Creates org + owner + billing account + session in one transaction |
| `POST` | `/v1/auth/login` | public | Throttled per account; returns a fresh opaque token |
| `POST` | `/v1/auth/logout` | session | Revokes the session; a replay returns 401 |
| `GET` | `/v1/me` | session | Identity, org, role and resolved permissions |
| `GET` | `/v1/members` | session | Members of the caller's org only |
| `POST` | `/v1/members/invite` | `org.manage` | Owner-only for the `admin` role |
| `PATCH` | `/v1/members/:memberId` | `org.manage` | Owner role is immutable; self-role change rejected |
| `GET` | `/v1/agents` | session | Registry list (Phase 1 scope: prove tenant writes + RBAC) |
| `POST` | `/v1/agents` | `agent.publish` | `organization_id` always comes from the session, never the body |
| `GET` | `/v1/agents/:agentId` | session | Another tenant's id is a 404, not a 403 |
| `GET` | `/v1/audit` | `audit.read` | Newest first, capped at 200 |
| `GET` | `/v1/audit/verify` | `audit.read` | Recomputes the hash chain for the caller's org |

## Sessions

Opaque bearer tokens (32 random bytes, base64url). Only the SHA-256 hash is stored, so a database read cannot mint a
session. Sessions are revocable and expire (`SESSION_TTL_HOURS`, default 12); `last_seen_at` is touched on use.

Login failures are counted in the database: after `LOGIN_MAX_FAILURES` (5), the account locks for
`LOGIN_LOCK_MINUTES` (15) and the API returns `429` with `retry-after`. Unknown email and wrong password return the
same `401 invalid_credentials` body, and an unknown email still runs a dummy scrypt derivation so timing does not
enumerate accounts.

## Errors

Every error body is `{ ok: false, error: { code, message, requestId } }`; success is `{ ok: true, data }`. Postgres
errors are mapped to a small vocabulary rather than leaked:

| SQLSTATE | Response |
| --- | --- |
| `23505` unique violation | `409 conflict` |
| `23503` foreign key | `400 invalid_request` |
| `22P02` bad input syntax | `400 invalid_request` |
| `42501` permission denied (RLS refused) | `403 insufficient_permission` |
| anything else | `500 internal_error`, details only in the server log |

`requestId` is also returned in the `x-request-id` header and appears in the JSON log line, so a support ticket maps
to exactly one request.

## Configuration

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | required | Must be the RLS-scoped app role, not the schema owner |
| `PORT` / `HOST` | `3000` / `127.0.0.1` | |
| `SESSION_TTL_HOURS` | `12` | |
| `LOGIN_MAX_FAILURES` / `LOGIN_LOCK_MINUTES` | `5` / `15` | |
| `MAX_BODY_BYTES` | `65536` | Larger bodies get `413` |

Boot fails closed: if the applied migration version is not the version this build expects, the process logs
`schema.out_of_date` and exits 1 instead of serving against a half-migrated schema.
