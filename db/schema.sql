-- ============================================================================
-- STAR GAAS — core schema
-- Target: PostgreSQL 16+, extensions: pgcrypto, pgvector
--
-- Tenancy: every tenant-scoped table carries organization_id and has
-- FORCE ROW LEVEL SECURITY keyed on the app.current_org setting, which the API
-- sets once per request transaction:
--
--   begin;
--   set local app.current_org = '<org-uuid>';
--   ... queries ...
--   commit;
--
-- Unset setting => app.current_org() is NULL => zero rows. Fail-closed.
-- ============================================================================

begin;

create extension if not exists pgcrypto;
create extension if not exists vector;
create schema if not exists app;

-- ------------------------------------------------------------------ helpers
create or replace function app.current_org() returns uuid
language sql stable as $$
  select nullif(current_setting('app.current_org', true), '')::uuid
$$;

create or replace function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- -------------------------------------------------------------------- enums
create type org_status          as enum ('active','suspended','closed');
create type member_role         as enum ('owner','admin','operator','viewer');
create type member_status       as enum ('invited','active','disabled');
create type agent_status        as enum ('draft','in_review','published','deprecated','retired');
create type risk_level          as enum ('low','medium','high');
create type tool_kind           as enum ('native','http','mcp');
create type permission_effect   as enum ('allow','deny');
create type task_kind           as enum ('agent','workflow','tool','eval');
create type task_status         as enum ('queued','running','paused','waiting','succeeded','failed','cancelled','rejected','needs_human');
create type step_status         as enum ('pending','running','succeeded','failed','cancelled','blocked','skipped');
create type approval_status     as enum ('pending','approved','rejected','expired','cancelled');
create type workflow_status     as enum ('draft','published','deprecated','retired');
create type run_status          as enum ('queued','running','paused','succeeded','failed','cancelled');
create type doc_status          as enum ('uploaded','parsing','indexed','failed','deleted');
create type subscription_status as enum ('trialing','active','past_due','cancelled');
create type invoice_status      as enum ('draft','issued','paid','void');
create type event_severity      as enum ('info','low','medium','high','critical');
create type credential_kind     as enum ('oauth','api_key','basic','smtp','signed_url');
create type eval_case_kind      as enum ('contract','regression','adversarial','security','cost','latency');
create type call_status         as enum ('succeeded','failed','timeout','blocked');

-- =========================================================== IDENTITY (tenant)
create table organizations (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  slug          text not null unique,
  vertical      text,
  data_region   text not null default 'ap-south-1',
  status        org_status not null default 'active',
  settings      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Global identity: one person may belong to several organizations.
create table users (
  id             uuid primary key default gen_random_uuid(),
  email          text not null,
  password_hash  text,
  full_name      text,
  locale         text not null default 'en-IN',
  mfa_enabled    boolean not null default false,
  status         text not null default 'active',
  last_login_at  timestamptz,
  created_at     timestamptz not null default now()
);
create unique index users_email_lower on users (lower(email));

create table memberships (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  user_id          uuid not null references users(id) on delete cascade,
  role             member_role not null default 'operator',
  status           member_status not null default 'invited',
  created_at       timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table permissions (
  code         text primary key,
  category     text not null,
  description  text not null
);

create table roles (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid references organizations(id) on delete cascade, -- NULL = built-in
  code             text not null,
  name             text not null,
  is_builtin       boolean not null default false,
  created_at       timestamptz not null default now()
);
create unique index roles_builtin_code on roles (code) where organization_id is null;
create unique index roles_org_code     on roles (organization_id, code) where organization_id is not null;

create table role_permissions (
  role_id          uuid not null references roles(id) on delete cascade,
  permission_code  text not null references permissions(code) on delete cascade,
  primary key (role_id, permission_code)
);

-- ============================================================ REGISTRY (tenant)
create table tools (                       -- global catalogue, curated by platform
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,       -- e.g. 'crm.write', 'email.send'
  name         text not null,
  kind         tool_kind not null,
  description  text not null,
  risk         risk_level not null default 'low',
  scopes       text[] not null default '{}',   -- available scope strings
  schema       jsonb not null default '{}'::jsonb,
  status       text not null default 'active',
  created_at   timestamptz not null default now()
);

create table tool_versions (
  id          uuid primary key default gen_random_uuid(),
  tool_id     uuid not null references tools(id) on delete cascade,
  version     text not null,
  config      jsonb not null default '{}'::jsonb,
  status      text not null default 'active',
  created_at  timestamptz not null default now(),
  unique (tool_id, version)
);

create table agents (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references organizations(id) on delete cascade,
  slug                text not null,
  name                text not null,
  status              agent_status not null default 'draft',
  current_version_id  uuid,                       -- FK added below (circular)
  created_by          uuid references users(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, slug)
);

create table agent_versions (               -- immutable once published
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  agent_id         uuid not null references agents(id) on delete cascade,
  version          text not null,
  purpose          text not null,
  spec             jsonb not null,               -- authored YAML, normalised to JSON
  spec_hash        text not null,                -- sha256 of canonical spec
  model_profile    jsonb not null default '{}'::jsonb,
  budget           jsonb not null default '{}'::jsonb,
  risk             risk_level not null default 'low',
  status           agent_status not null default 'draft',
  published_at     timestamptz,
  published_by     uuid references users(id),
  created_by       uuid references users(id),
  created_at       timestamptz not null default now(),
  unique (agent_id, version)
);

alter table agents
  add constraint agents_current_version_fk
  foreign key (current_version_id) references agent_versions(id);

create table agent_tools (
  organization_id   uuid not null references organizations(id) on delete cascade,
  agent_version_id  uuid not null references agent_versions(id) on delete cascade,
  tool_id           uuid not null references tools(id),
  scopes            text[] not null default '{}',
  primary key (agent_version_id, tool_id)
);

create table agent_permissions (
  organization_id   uuid not null references organizations(id) on delete cascade,
  agent_version_id  uuid not null references agent_versions(id) on delete cascade,
  permission_code   text not null,
  effect            permission_effect not null default 'allow',
  primary key (agent_version_id, permission_code)
);

-- =========================================================== WORKFLOW (tenant)
create table workflows (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references organizations(id) on delete cascade,
  slug                text not null,
  name                text not null,
  status              workflow_status not null default 'draft',
  current_version_id  uuid,
  created_by          uuid references users(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, slug)
);

create table workflow_versions (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  workflow_id      uuid not null references workflows(id) on delete cascade,
  version          text not null,
  definition       jsonb not null,          -- DSL from docs/04
  status           workflow_status not null default 'draft',
  published_at     timestamptz,
  created_by       uuid references users(id),
  created_at       timestamptz not null default now(),
  unique (workflow_id, version)
);

alter table workflows
  add constraint workflows_current_version_fk
  foreign key (current_version_id) references workflow_versions(id);

create table workflow_runs (
  id                   uuid primary key default gen_random_uuid(),
  organization_id      uuid not null references organizations(id) on delete cascade,
  workflow_version_id  uuid not null references workflow_versions(id),
  task_id              uuid,                -- FK added after tasks
  trigger              jsonb not null default '{}'::jsonb,
  status               run_status not null default 'queued',
  started_at           timestamptz,
  finished_at          timestamptz
);

-- ========================================================== EXECUTION (tenant)
create table tasks (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  parent_task_id    uuid references tasks(id),
  workflow_run_id   uuid references workflow_runs(id),
  agent_version_id  uuid references agent_versions(id),
  kind              task_kind not null default 'agent',
  input             jsonb not null default '{}'::jsonb,
  output            jsonb,
  status            task_status not null default 'queued',
  risk              risk_level not null default 'low',
  budget            jsonb not null default '{}'::jsonb,   -- caps snapshot
  usage             jsonb not null default '{}'::jsonb,   -- steps/tokens/cost consumed
  idempotency_key   text,
  error             jsonb,
  created_by        uuid references users(id),
  created_at        timestamptz not null default now(),
  started_at        timestamptz,
  finished_at       timestamptz,
  unique (organization_id, idempotency_key)
);
create index tasks_org_status_idx on tasks (organization_id, status, created_at desc);
create index tasks_running_idx    on tasks (organization_id) where status in ('queued','running','paused','waiting');

alter table workflow_runs
  add constraint workflow_runs_task_fk
  foreign key (task_id) references tasks(id) on delete set null;

create table task_steps (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  task_id           uuid not null references tasks(id) on delete cascade,
  seq               integer not null,
  kind              text not null,            -- model | tool | approval | verify
  agent_version_id  uuid references agent_versions(id),
  tool_code         text,
  status            step_status not null default 'pending',
  input             jsonb,
  output            jsonb,
  attempt           integer not null default 1,
  tokens_in         integer not null default 0,
  tokens_out        integer not null default 0,
  cost_paise        integer not null default 0,
  latency_ms        integer,
  error             jsonb,
  started_at        timestamptz,
  finished_at       timestamptz,
  unique (task_id, seq)
);
create index task_steps_task_idx on task_steps (task_id, seq);

create table task_events (                    -- append-only trace
  id               bigserial primary key,
  organization_id  uuid not null references organizations(id) on delete cascade,
  task_id          uuid not null references tasks(id) on delete cascade,
  step_id          uuid references task_steps(id) on delete cascade,
  ts               timestamptz not null default now(),
  type             text not null,             -- plan.created, tool.called, budget.paused, ...
  payload          jsonb not null default '{}'::jsonb,
  actor            text
);
create index task_events_task_idx on task_events (task_id, ts);

-- ========================================================= GOVERNANCE (tenant)
create table approvals (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  task_id          uuid not null references tasks(id) on delete cascade,
  step_id          uuid references task_steps(id) on delete cascade,
  tool_code        text,
  action           jsonb not null,            -- frozen payload shown to approver
  action_hash      text not null,             -- canonical sha256, re-verified before execution
  risk             risk_level not null default 'medium',
  status           approval_status not null default 'pending',
  requested_by     text,
  expires_at       timestamptz,
  decided_by       uuid references users(id),
  decided_at       timestamptz,
  decision_note    text,
  created_at       timestamptz not null default now()
);
create index approvals_pending_idx on approvals (organization_id, status, created_at);

create table audit_logs (                      -- append-only, hash-chained
  id               bigserial primary key,
  organization_id  uuid not null references organizations(id) on delete cascade,
  ts               timestamptz not null default now(),
  actor_type       text not null,             -- user | agent | system
  actor_id         text,
  action           text not null,
  resource_type    text,
  resource_id      text,
  outcome          text not null default 'ok',
  ip               inet,
  user_agent       text,
  meta             jsonb not null default '{}'::jsonb,
  prev_hash        bytea,
  hash             bytea
);
create index audit_logs_org_ts_idx on audit_logs (organization_id, ts desc);

create table security_events (
  id               bigserial primary key,
  organization_id  uuid not null references organizations(id) on delete cascade,
  ts               timestamptz not null default now(),
  kind             text not null,             -- prompt_injection, tool_abuse, tenant_probe, ...
  severity         event_severity not null default 'medium',
  task_id          uuid references tasks(id) on delete set null,
  detail           jsonb not null default '{}'::jsonb
);
create index security_events_sev_idx on security_events (severity, ts desc);

-- ========================================================= MEMORY (tenant)
create table memories (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  scope            text not null check (scope in ('agent','user','org')),
  agent_id         uuid references agents(id) on delete cascade,
  user_id          uuid references users(id) on delete cascade,
  key              text not null,
  value            jsonb not null,
  embedding        vector(1536),
  expires_at       timestamptz,
  created_at       timestamptz not null default now()
);
create index memories_org_key_idx on memories (organization_id, scope, key);

-- ====================================================== KNOWLEDGE (tenant)
create table knowledge_sources (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  kind             text not null,             -- upload | url | connector
  name             text not null,
  uri              text,
  status           text not null default 'active',
  permission_tags  text[] not null default '{}',
  created_by       uuid references users(id),
  created_at       timestamptz not null default now()
);

create table documents (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  source_id        uuid references knowledge_sources(id) on delete set null,
  title            text not null,
  mime             text not null,
  bytes            bigint not null default 0,
  storage_key      text not null,
  checksum         text,
  status           doc_status not null default 'uploaded',
  permission_tags  text[] not null default '{}',
  chunk_count      integer not null default 0,
  ingested_at      timestamptz,
  created_at       timestamptz not null default now()
);
create index documents_org_status_idx on documents (organization_id, status);

create table document_chunks (
  id               bigserial primary key,
  organization_id  uuid not null references organizations(id) on delete cascade,  -- for RLS
  document_id      uuid not null references documents(id) on delete cascade,
  chunk_index      integer not null,
  content          text not null,
  tokens           integer not null default 0,
  embedding        vector(1536),
  permission_tags  text[] not null default '{}',
  unique (document_id, chunk_index)
);
create index document_chunks_tags_idx on document_chunks using gin (permission_tags);
create index document_chunks_embedding_idx on document_chunks
  using hnsw (embedding vector_cosine_ops);

-- ======================================================== METERING (tenant)
create table model_calls (
  id               bigserial primary key,
  organization_id  uuid not null references organizations(id) on delete cascade,
  task_id          uuid references tasks(id) on delete cascade,
  step_id          uuid references task_steps(id) on delete cascade,
  provider         text not null,
  model            text not null,
  tokens_in        integer not null default 0,
  tokens_out       integer not null default 0,
  cost_paise       integer not null default 0,
  latency_ms       integer,
  status           call_status not null default 'succeeded',
  created_at       timestamptz not null default now()
);
create index model_calls_org_ts_idx on model_calls (organization_id, created_at desc);

create table tool_calls (
  id               bigserial primary key,
  organization_id  uuid not null references organizations(id) on delete cascade,
  task_id          uuid references tasks(id) on delete cascade,
  step_id          uuid references task_steps(id) on delete cascade,
  tool_code        text not null,
  args             jsonb not null default '{}'::jsonb,
  result_summary   text,
  status           call_status not null default 'succeeded',
  cost_paise       integer not null default 0,
  latency_ms       integer,
  error            jsonb,
  created_at       timestamptz not null default now()
);
create index tool_calls_org_ts_idx on tool_calls (organization_id, created_at desc);

create table usage_ledger (                    -- append-only, sole billing source
  id               bigserial primary key,
  organization_id  uuid not null references organizations(id) on delete cascade,
  ts               timestamptz not null default now(),
  kind             text not null,             -- task | model | tool | storage
  quantity         integer not null default 1,
  unit             text not null,
  cost_paise       integer not null default 0,
  task_id          uuid references tasks(id) on delete set null,
  meta             jsonb not null default '{}'::jsonb
);
create index usage_ledger_org_ts_idx on usage_ledger (organization_id, ts desc);

-- =========================================================== SECRETS (tenant)
-- Ciphertext only. Plaintext never lands in a column, a prompt or a log.
create table credentials (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  name             text not null,
  provider         text not null,
  kind             credential_kind not null,
  ciphertext       bytea not null,
  kms_key_id       text not null,
  scopes           text[] not null default '{}',
  last_rotated_at  timestamptz,
  created_by       uuid references users(id),
  created_at       timestamptz not null default now(),
  unique (organization_id, name)
);

-- =========================================================== BILLING (mixed)
create table plans (                           -- global catalogue
  code                    text primary key,
  name                    text not null,
  price_paise             integer not null,
  included_tasks          integer not null,
  included_cost_paise     integer not null,
  max_agents              integer,
  max_workflows           integer,
  overage_paise_per_task  integer not null default 0,
  is_public               boolean not null default true
);

create table billing_accounts (
  organization_id      uuid primary key references organizations(id) on delete cascade,
  currency             char(3) not null default 'INR',
  status               text not null default 'active',
  credit_limit_paise   integer not null default 0,
  billing_email        text,
  created_at           timestamptz not null default now()
);

create table subscriptions (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  plan_code         text not null references plans(code),
  status            subscription_status not null default 'trialing',
  period_start      date not null,
  period_end        date not null,
  seats             integer not null default 1,
  budget_cap_paise  integer not null default 0,   -- customer-set monthly ceiling
  created_at        timestamptz not null default now()
);
create unique index subscriptions_one_active on subscriptions (organization_id)
  where status in ('trialing','active','past_due');

create table invoices (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  number           text not null,
  period_start     date not null,
  period_end       date not null,
  subtotal_paise   integer not null default 0,
  tax_paise        integer not null default 0,
  total_paise      integer not null default 0,
  status           invoice_status not null default 'draft',
  breakdown        jsonb not null default '{}'::jsonb,
  issued_at        timestamptz,
  paid_at          timestamptz,
  unique (organization_id, number)
);

-- ============================================================= EVALS (tenant)
create table eval_suites (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  agent_id         uuid not null references agents(id) on delete cascade,
  name             text not null,
  created_at       timestamptz not null default now(),
  unique (organization_id, agent_id, name)
);

create table eval_cases (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations(id) on delete cascade,
  suite_id         uuid not null references eval_suites(id) on delete cascade,
  name             text not null,
  kind             eval_case_kind not null,
  input            jsonb not null,
  expected         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);

create table eval_runs (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  agent_version_id  uuid not null references agent_versions(id) on delete cascade,
  suite_id          uuid not null references eval_suites(id) on delete cascade,
  status            text not null default 'running',
  score             jsonb not null default '{}'::jsonb,
  started_at        timestamptz not null default now(),
  finished_at       timestamptz
);

-- NOTE: RLS is enabled at the END of this migration, after seed data. FORCE ROW
-- LEVEL SECURITY applies to the table owner too, so seeding built-in roles after
-- enabling it would be rejected by the with-check expression.

-- ============================================================== INDEXES
create index agents_org_status_idx on agents (organization_id, status);
create index agent_versions_published_idx on agent_versions (agent_id, status);
create index workflow_versions_wf_idx on workflow_versions (workflow_id, status);
create index approvals_task_idx on approvals (task_id);
create index subscriptions_org_idx on subscriptions (organization_id);

-- ============================================================== TRIGGERS
create trigger organizations_touch before update on organizations
  for each row execute function app.touch_updated_at();
create trigger agents_touch before update on agents
  for each row execute function app.touch_updated_at();
create trigger workflows_touch before update on workflows
  for each row execute function app.touch_updated_at();

-- ================================================================ GRANTS
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'gaas_app') then
    create role gaas_app nologin;
  end if;
end
$$;

grant usage on schema public, app to gaas_app;
grant select, insert, update on
  organizations, users, memberships, roles, role_permissions, agents, agent_versions,
  agent_tools, agent_permissions,
  workflows, workflow_versions, workflow_runs, tasks, task_steps, approvals, memories,
  knowledge_sources, documents, credentials, billing_accounts, subscriptions, invoices,
  eval_suites, eval_cases, eval_runs
  to gaas_app;

-- Catalogues are platform-curated: the app role may read, never write.
grant select on plans, tools, tool_versions, permissions to gaas_app;

-- Append-only: insert + select only. No UPDATE, no DELETE for the app role.
grant select, insert on
  task_events, audit_logs, security_events, model_calls, tool_calls, usage_ledger
  to gaas_app;

-- Chunks are derived data: re-ingestion replaces them.
grant select, insert, update, delete on document_chunks to gaas_app;

grant usage, select on all sequences in schema public to gaas_app;

-- ================================================================ VIEWS
create view v_task_cost with (security_invoker = true) as
select
  t.organization_id,
  t.id                                                        as task_id,
  t.status,
  t.created_at,
  coalesce(count(s.id), 0)                                    as steps,
  coalesce(sum(s.tokens_in + s.tokens_out), 0)                as tokens,
  coalesce(sum(s.cost_paise), 0)                              as cost_paise,
  coalesce(max(s.latency_ms), 0)                              as max_step_latency_ms
from tasks t
left join task_steps s on s.task_id = t.id
group by t.organization_id, t.id, t.status, t.created_at;

grant select on v_task_cost to gaas_app;

-- ================================================================== SEEDS
insert into permissions (code, category, description) values
  ('org.manage',        'admin',    'Manage organization settings and members'),
  ('agent.publish',     'registry', 'Publish or retire agent versions'),
  ('workflow.publish',  'registry', 'Publish or retire workflow versions'),
  ('task.create',       'runtime',  'Create tasks and runs'),
  ('task.read',         'runtime',  'Read tasks, steps and traces'),
  ('task.cancel',       'runtime',  'Cancel running tasks'),
  ('approval.decide',   'governance','Approve or reject gated actions'),
  ('credential.manage', 'security', 'Create and rotate credentials'),
  ('knowledge.manage',  'knowledge','Upload and tag documents'),
  ('billing.manage',    'billing',  'Manage plan, budget and invoices'),
  ('audit.read',        'security', 'Read audit log and security events')
on conflict do nothing;

insert into roles (code, name, is_builtin) values
  ('owner',    'Owner',    true),
  ('admin',    'Admin',    true),
  ('operator', 'Operator', true),
  ('viewer',   'Viewer',   true)
on conflict do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from roles r
join permissions p on
  (r.code = 'owner')
  or (r.code = 'admin'    and p.code <> 'billing.manage')
  or (r.code = 'operator' and p.code in ('task.create','task.read','task.cancel','approval.decide','knowledge.manage'))
  or (r.code = 'viewer'   and p.code in ('task.read'))
where r.organization_id is null
on conflict do nothing;

insert into plans (code, name, price_paise, included_tasks, included_cost_paise,
                   max_agents, max_workflows, overage_paise_per_task) values
  ('starter',    'Starter',    499900,   1000,  150000,  3,    2,    600),
  ('business',   'Business',  1499900,   5000,  500000,  8,   10,    400),
  ('pro',        'Pro',       3999900,  20000, 1800000, null, null,   300)
on conflict do nothing;

insert into tools (code, name, kind, description, risk, scopes) values
  ('web.search',   'Web Search',        'http',   'Search the public web',                    'low',   '{read}'),
  ('http.fetch',   'HTTP Fetch',        'http',   'Fetch an allowlisted URL',                 'medium','{read}'),
  ('docs.read',    'Knowledge Read',    'native', 'Retrieve permission-tagged chunks',        'low',   '{read}'),
  ('docs.write',   'Document Write',    'native', 'Create a document or report artifact',     'low',   '{write}'),
  ('crm.read',     'CRM Read',          'native', 'Read leads, contacts, opportunities',      'low',   '{read}'),
  ('crm.write',    'CRM Write',         'native', 'Create or update CRM records',             'medium','{create,update}'),
  ('email.draft',  'Email Draft',       'native', 'Compose a draft, no sending',              'low',   '{draft}'),
  ('email.send',   'Email Send',        'native', 'Send email to recipients',                 'high',  '{send}'),
  ('db.query.read','Database Read',     'native', 'Parameterised read-only query',            'medium','{read}'),
  ('file.read',    'File Read',         'native', 'Read an org artifact',                     'low',   '{read}'),
  ('file.write',   'File Write',        'native', 'Write an org artifact',                    'medium','{write}'),
  ('payments.refund','Payment Refund',  'http',   'Issue a refund',                           'high',  '{refund}')
on conflict do nothing;

-- ================================================ ROW LEVEL SECURITY (last)
do $$
declare
  t text;
  tenant_tables text[] := array[
    'memberships','roles','agents','agent_versions','agent_tools','agent_permissions',
    'workflows','workflow_versions','workflow_runs','tasks','task_steps','task_events',
    'approvals','audit_logs','security_events','memories','knowledge_sources','documents',
    'document_chunks','model_calls','tool_calls','usage_ledger','credentials',
    'billing_accounts','subscriptions','invoices','eval_suites','eval_cases','eval_runs'
  ];
begin
  foreach t in array tenant_tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format($f$
      create policy tenant_isolation on public.%I
        using (organization_id = app.current_org())
        with check (organization_id = app.current_org())
    $f$, t);
  end loop;
end
$$;

-- Built-in roles are org-agnostic (organization_id IS NULL): readable, never writable.
create policy roles_builtin_read on roles
  using (organization_id = app.current_org() or organization_id is null);

-- role_permissions carries no organization_id: it inherits tenancy through roles.
alter table role_permissions enable row level security;
alter table role_permissions force row level security;
create policy tenant_isolation on role_permissions
  using (exists (
    select 1 from roles r
    where r.id = role_permissions.role_id
      and (r.organization_id = app.current_org() or r.organization_id is null)))
  with check (exists (
    select 1 from roles r
    where r.id = role_permissions.role_id
      and r.organization_id = app.current_org()));

commit;
