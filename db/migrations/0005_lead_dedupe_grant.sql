-- 0005_lead_dedupe_grant
-- Postgres requires SELECT privilege on the columns of an ON CONFLICT target
-- to infer the unique index. Grant it on exactly those two non-PII columns so
-- the runtime role can still never read a lead's name, email, phone or message.

begin;

grant select (dedupe_hash, dedupe_bucket) on public.leads to gaas_app;

commit;
