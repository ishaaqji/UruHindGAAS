-- ============================================================================
-- 0002 — Phase 1 identity: sessions, self-service policies, login throttling
--
-- Three problems this migration closes:
--   1. No session storage. A stateless token cannot be revoked, so disabling a
--      user would not take effect until expiry.
--   2. `organizations` shipped without RLS in 0001, so the app role could read
--      every tenant's name/slug.
--   3. Auth needs to read a user's own memberships and sessions *before* an
--      organisation is chosen. That is granted narrowly: a self policy plus one
--      SECURITY DEFINER lookup by token hash, not a blanket RLS exemption.
-- ============================================================================

begin;

create or replace function app.current_user() returns uuid
language sql stable as $$
  select nullif(current_setting('app.current_user', true), '')::uuid
$$;

-- ------------------------------------------------------------ login throttling
alter table users
  add column if not exists failed_login_count integer not null default 0,
  add column if not exists locked_until       timestamptz,
  add column if not exists password_updated_at timestamptz;

-- ------------------------------------------------------------------- sessions
-- Only the SHA-256 of the bearer token is stored. A database leak does not
-- yield a usable session.
create table sessions (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  user_id          uuid not null references users(id) on delete cascade,
  token_hash       text not null unique,
  expires_at       timestamptz not null,
  created_at       timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  revoked_at       timestamptz,
  ip               inet,
  user_agent       text
);
create index sessions_user_active_idx on sessions (user_id) where revoked_at is null;
create index sessions_expires_idx     on sessions (expires_at);

alter table sessions enable row level security;
alter table sessions force row level security;

create policy tenant_isolation on sessions
  using (organization_id = app.current_org())
  with check (organization_id = app.current_org());

-- Logout / session listing happen before an org is pinned to the request.
create policy session_self_access on sessions
  using (user_id = app.current_user())
  with check (user_id = app.current_user());

-- A user may enumerate only their own memberships while logging in.
create policy membership_self_read on memberships
  using (user_id = app.current_user());

-- ---------------------------------------------------------- organizations RLS
alter table organizations enable row level security;
alter table organizations force row level security;

create policy organization_member_access on organizations
  using (
    id = app.current_org()
    or exists (
      select 1 from memberships m
      where m.organization_id = organizations.id
        and m.user_id = app.current_user()
    )
  );

-- Signup creates the org in the transaction that pins it as the current org.
create policy organization_self_write on organizations
  using (id = app.current_org())
  with check (id = app.current_org());

-- --------------------------------------------------- pre-auth token resolution
-- The chicken-and-egg problem: reading `sessions` needs app.current_org, but the
-- org is derived from the session. This function is the only privileged read in
-- the system: it takes an exact 256-bit token hash and returns one row.
create or replace function app.session_lookup(p_token_hash text)
returns table (
  session_id       uuid,
  organization_id  uuid,
  user_id          uuid,
  expires_at       timestamptz,
  revoked_at       timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id, s.organization_id, s.user_id, s.expires_at, s.revoked_at
  from sessions s
  where s.token_hash = p_token_hash
$$;

revoke all on function app.session_lookup(text) from public;
grant execute on function app.session_lookup(text) to gaas_app;

grant select, insert, update on sessions to gaas_app;

-- /readyz and boot check the applied migration version through the app role.
grant select on public.schema_migrations to gaas_app;

commit;
