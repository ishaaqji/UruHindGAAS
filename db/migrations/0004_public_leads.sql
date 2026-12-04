-- 0004_public_leads
-- Website applications (contact, creator, business, professional, student,
-- partner) are platform-level records: they arrive before any organisation
-- exists, so they are deliberately NOT tenant-scoped and carry no RLS policy.
--
-- Least privilege is enforced with grants instead: the runtime role may only
-- INSERT. It cannot read, update or delete leads; retrieval is owner-only.
--
-- `dedupe_hash` + `dedupe_bucket` make a repeated identical submission a
-- no-op for the same day, which stops accidental double-clicks and trivial
-- form spam without blocking a genuine later application.

begin;

create table public.leads (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  type            text not null
                  check (type in ('contact','join','creator','business','professional','student','partner')),
  status          text not null default 'new'
                  check (status in ('new','reviewing','contacted','qualified','closed','spam')),
  language_code   text,
  language_name   text,
  subdomain       text,
  membership_type text,
  name            text not null,
  email           text not null,
  phone           text,
  location        text,
  contact_person  text,
  website_url     text,
  message         text,
  details         jsonb not null default '{}'::jsonb,
  consent         boolean not null default false,
  source_ip       inet,
  user_agent      text,
  dedupe_hash     text not null,
  dedupe_bucket   date not null default current_date,
  constraint leads_dedupe_unique unique (dedupe_hash, dedupe_bucket)
);

create index leads_created_at_idx on public.leads (created_at desc);
create index leads_email_idx on public.leads (lower(email));
create index leads_language_idx on public.leads (language_code, created_at desc);

revoke all on public.leads from public;
revoke all on public.leads from gaas_app;
grant insert on public.leads to gaas_app;

commit;
