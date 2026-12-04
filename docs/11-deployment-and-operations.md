# Deployment and operations

Verified against the code in this repository and GoDaddy's published Node.js Hosting
contract on 2026-12-04. Nothing here is deployed.

## Runtime topology

The platform is one repository with **three independent processes** and one database.
They are not interchangeable and one start command cannot run all of them.

| Process | Entry point | Start command | Listens on | Needs |
| --- | --- | --- | --- | --- |
| Web (Next.js) | `apps/web` | `npm start` (→ `next start`, respects `PORT`) | `0.0.0.0:$PORT` | `API_BASE_URL` for the `/api/lead` proxy |
| API (Node HTTP) | `apps/api/src/main.ts` | `npm run start:api` | `HOST`:`PORT` (default `127.0.0.1:3000`) | `DATABASE_URL` (RLS role), migrations at head |
| Worker | `apps/worker/src/main.ts` | `npm run start:worker` | none | `DATABASE_URL`, `WORKER_*`, model gateway env |

The web app talks to the API only over HTTP (`API_BASE_URL`); it never imports
`@gaas/*` packages and needs no database connection. The API and worker connect to
PostgreSQL as the non-owner `gaas_api` role (member of `gaas_app`), so row-level
security applies to every query.

```
browser ──HTTPS──▶ web (Next) ──HTTPS──▶ API (Node) ──▶ PostgreSQL (RLS)
                                          worker ─────▶ PostgreSQL (leases, steps)
```

## Environment

See `.env.example`. Required for the API/worker: `DATABASE_URL`.
Required for the web only when the lead form must reach a remote API: `API_BASE_URL`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | RLS-scoped runtime role |
| `MIGRATION_DATABASE_URL` | Schema owner; used only by `npm run db:migrate` |
| `API_BASE_URL` | Origin the web `/api/lead` proxy forwards to |
| `HOST` / `PORT` | API bind address; the web reads `PORT` from the platform |
| `TRUSTED_PROXIES` | Peers allowed to set the client IP via `X-Forwarded-For` |
| `SESSION_TTL_HOURS`, `LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES` | Auth lifecycle |
| `WORKER_ID`, `WORKER_LEASE_SECONDS`, `WORKER_POLL_MS`, `WORKER_MAX_*` | Worker leasing and budgets |
| `MODEL_PROVIDER`, `MODEL_ATTEMPTS`, `MODEL_TIMEOUT_MS`, `OPENAI_*` | Model gateway |

Secrets belong in the platform's secret store. `.env` is ignored and must never be
uploaded; only `.env.example` is committed, with placeholders.

## Database and migrations

Forward-only, checksummed migrations: `db/schema.sql` is `0001_init`, then
`db/migrations/000N_*.sql`, one transaction per file. A changed file that was already
applied fails the runner by design.

```bash
MIGRATION_DATABASE_URL=postgresql://owner@host/db npm run db:migrate
```

Apply migrations **before** starting a new API/worker build: both processes read
`max(schema_migrations.version)` on boot and exit `1` with `schema.out_of_date` when
the database is behind. `GET /readyz` reports the applied migration and `503`s on
drift; `GET /healthz` is liveness only.

Roles created by migrations (idempotent, cluster-wide): `gaas_app` (group, RLS role),
`gaas_lead_admin` (`NOINHERIT`, read/update on `leads`, granted to `gaas_app` with
`INHERIT FALSE`). Public lead intake stays insert-only.

## GoDaddy Node.js Hosting — assessment

GoDaddy's Node.js Hosting (GA August 2026, beta terms) runs **one persistent Node.js
22 process per app**, built from a root `package.json` with `build` and `start`
scripts, listening on `process.env.PORT`. Environment secrets are injected per
preview/publish variant, HTTPS and a CDN are automatic, and each published app gets a
managed **MySQL** database.

Sources:

- GoDaddy Node.js Hosting FAQ and app requirements — `godaddy.com/help/godaddy-nodejs-hosting-faq-42915`
- Beta scope ("Not supported yet: monorepos or multiple apps in one upload — package
  a single app folder with one root package.json and one start command") —
  `host.beta.godaddy.com/paas`
- Deploy contract (single process, outbound HTTP/HTTPS only, platform MySQL via
  `DB_*` + `mysql2`) — `github.com/godaddy/nodejs-hosting-agent-skill`
- Product page (Node 22, managed MySQL, custom domain with automatic SSL) —
  `godaddy.com/hosting/nodejs`

### Verdict: the monorepo is not deployable there as-is

| Requirement | GoDaddy Node.js Hosting | This repository |
| --- | --- | --- |
| Node version | Node.js 22 | `engines.node >= 22` — compatible |
| Build/start | root `build` + `start`, `main` must exist | present (`next build` / `next start`); `main` points at `package.json` |
| `process.env.PORT` | required | web `next start` honours `PORT` (fixed in this change) |
| Process model | one process, one start command | web + API + worker are three processes |
| Monorepo | **not supported** (single app folder) | npm workspaces monorepo |
| Database | managed MySQL only; outbound limited to 80/443 + platform MySQL | PostgreSQL 16 + pgvector on 5432 |
| Wildcard subdomains/SSL | not documented; one hostname attached per domain | language routing expects `*.starhindis.com` |

Consequences:

1. **No path to host API + worker + PostgreSQL on GoDaddy Node.js Hosting.** The
   platform cannot reach a PostgreSQL server and cannot run a second process.
2. A **web-only** deployment is possible only by packaging `apps/web` as a standalone
   app folder (it has no workspace imports), pointing `API_BASE_URL` at an API hosted
   elsewhere over HTTPS, and accepting path-based languages (`/l/<code>`, `?lang=`)
   because wildcard subdomains are not offered.
3. **Dynamic language subdomains do not work on `gaas.uruhind.com` even off GoDaddy:**
   `apps/web/middleware.ts` matches `xx.starhindis.com` and `xx.localhost` only. A new
   domain needs its own suffix (and wildcard DNS + certificate) before subdomain
   routing can be claimed.

Recommended target: a VPS or container host with PostgreSQL, one web process, one API
process and one worker process, behind a reverse proxy that sets `X-Forwarded-For`
(and therefore a configured `TRUSTED_PROXIES`).

## Accepted risks

| Risk | Status |
| --- | --- |
| Rate limiting is in-process (`FixedWindowLimiter`) | Accepted while the API is a single instance; move to Redis/Postgres before scaling out |
| CSP allows `'unsafe-inline'` scripts/styles | Required by Next's inline bootstrap without a nonce; third-party script origins are still blocked |
| `frame-ancestors *` | Kept so the preview panel can frame the site; tighten to the deployment origins when previews are no longer needed |
| CSRF | Bearer tokens in `Authorization`, no cookies; the web form proxy also checks `Sec-Fetch-Site` |
| No password reset / email verification | No mail infrastructure in scope; accounts are owner-invited today |
| Lead retention and deletion | No policy implemented; leads are platform-level and readable by any owner/admin in the deployment |
| Sessions | Fixed 12h expiry, no refresh or idle timeout beyond expiry; logout revokes |
| `packages/agent-engine` `Orchestrator` | Exported but unused; its `next()` is synchronous around async adapters, so treat `runner.ts` as the supported entry point |
| Branding | Code identifiers remain `@gaas/*` / `star-hindis-web`; README and docs use UruHind GAAS |
| Form chrome | Field labels and consent copy remain English on non-English channels |
