-- 0006_lead_administration
-- Operational lead lifecycle: status, assignment, follow-up tracking, notes.
--
-- The public intake path keeps its insert-only grant on public.leads (0004).
-- Reading or changing a lead requires an elevated role that the runtime role
-- does NOT inherit: `gaas_lead_admin` is granted to `gaas_app` with NOINHERIT,
-- so the application can only use those privileges after an explicit
-- `set local role gaas_lead_admin` inside an authenticated, audited route.
-- A bug in the public intake path therefore still cannot read PII.

begin;

alter table public.leads
  add column assigned_to        uuid references public.users(id) on delete set null,
  add column follow_up_at       timestamptz,
  add column follow_up_note     text,
  add column last_contacted_at  timestamptz,
  add column updated_at         timestamptz not null default now(),
  add column updated_by         uuid references public.users(id) on delete set null;

create trigger leads_touch before update on public.leads
  for each row execute function app.touch_updated_at();

create table public.lead_notes (
  id              uuid primary key default gen_random_uuid(),
  lead_id         uuid not null references public.leads(id) on delete cascade,
  author_user_id  uuid references public.users(id) on delete set null,
  body            text not null check (char_length(body) between 1 and 4000),
  created_at      timestamptz not null default now()
);
create index lead_notes_lead_idx on public.lead_notes (lead_id, created_at desc);
create index leads_status_idx    on public.leads (status, created_at desc);
create index leads_assigned_idx  on public.leads (assigned_to, created_at desc);

-- No RLS: leads are platform-level records, like the table itself. Access is
-- controlled by grants + the authenticated route, never by a tenant predicate.
revoke all on public.lead_notes from public;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'gaas_lead_admin') then
    create role gaas_lead_admin nologin noinherit;
  end if;
end
$$;

grant usage on schema public, app to gaas_lead_admin;
grant select, update on public.leads to gaas_lead_admin;
grant select, insert on public.lead_notes to gaas_lead_admin;

-- Membership without inheritance: SET ROLE is possible, silent read access is
-- not. INHERIT FALSE is stated explicitly because GRANT defaults to INHERIT
-- TRUE regardless of the role's own NOINHERIT attribute.
grant gaas_lead_admin to gaas_app with inherit false;

insert into permissions (code, category, description) values
  ('lead.read',   'crm', 'Read website applications and their follow-up notes'),
  ('lead.manage', 'crm', 'Update lead status, assignment and follow-up, and add notes')
on conflict do nothing;

-- Owners may do everything; admins manage leads but not billing. Operators and
-- viewers get no access to applicant PII by default.
insert into role_permissions (role_id, permission_code)
select r.id, p.code
from roles r
join permissions p on p.code in ('lead.read', 'lead.manage')
where r.organization_id is null
  and r.code in ('owner', 'admin')
on conflict do nothing;

commit;
