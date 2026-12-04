-- ============================================================================
-- 0003 — runtime leases
--
-- The worker is an RLS-scoped client: it cannot scan `tasks` across tenants to
-- find work. Claiming is therefore a SECURITY DEFINER function that returns
-- only the ids of one task, exactly like `app.session_lookup` returns one
-- session. Everything the worker does afterwards runs under app.current_org.
--
-- Lease model: a task is owned by one worker until `lease_expires_at`. The
-- owner heartbeats while a step is in flight; if the process dies, the lease
-- expires and the task is requeued with its interrupted step reset to pending.
-- ============================================================================

begin;

alter table tasks
  add column worker_id        text,
  add column lease_expires_at timestamptz,
  add column heartbeat_at     timestamptz;

-- Claim scans for queued work and for leases that have died.
create index tasks_claimable_idx on tasks (created_at)
  where status in ('queued', 'running');

-- `attempt` counts starts, not rows. 0 means "never started"; the executor
-- increments it on every claim, so a resumed step shows attempt = 2.
alter table task_steps alter column attempt set default 0;
update task_steps set attempt = 0 where status = 'pending' and attempt = 1;

-- ------------------------------------------------------------------ claim
create or replace function app.claim_task(p_worker_id text, p_lease_seconds integer)
returns table (task_id uuid, organization_id uuid)
language sql
security definer
set search_path = public, pg_temp
as $$
  with candidate as (
    select t.id
      from tasks t
     where t.status = 'queued'
        or (t.status = 'running' and (t.lease_expires_at is null or t.lease_expires_at < now()))
     order by t.created_at
     for update skip locked
     limit 1
  )
  update tasks t
     set status            = 'running',
         worker_id         = coalesce(nullif(p_worker_id, ''), 'unknown'),
         lease_expires_at  = now() + make_interval(secs => least(greatest(p_lease_seconds, 1), 3600)),
         heartbeat_at      = now(),
         started_at        = coalesce(t.started_at, now())
    from candidate c
   where t.id = c.id
  returning t.id, t.organization_id;
$$;

-- ------------------------------------------------------------------ reap
-- Requeue every task whose lease died, reset its interrupted step, and leave a
-- trace. Safe to call from every worker: `skip locked` means one winner.
create or replace function app.reap_expired_leases()
returns integer
language sql
security definer
set search_path = public, pg_temp
as $$
  with expired as (
    select t.id, t.organization_id
      from tasks t
     where t.status = 'running'
       and t.lease_expires_at is not null
       and t.lease_expires_at < now()
     for update skip locked
  ),
  reset_steps as (
    update task_steps s
       set status      = 'pending',
           started_at  = null,
           finished_at = null,
           error       = jsonb_build_object(
                           'code', 'lease_expired',
                           'message', 'worker lease expired while the step was running')
      from expired e
     where s.task_id = e.id and s.status = 'running'
     returning s.id, s.task_id, s.organization_id
  ),
  events as (
    insert into task_events (organization_id, task_id, step_id, type, payload, actor)
    select organization_id, task_id, id, 'step.lease_expired', '{}'::jsonb, 'system'
      from reset_steps
    returning 1
  ),
  requeued as (
    update tasks t
       set status           = 'queued',
           worker_id        = null,
           lease_expires_at = null,
           heartbeat_at     = null
      from expired e
     where t.id = e.id
     returning t.id
  )
  select count(*)::integer from requeued;
$$;

-- ---------------------------------------------------------------- release
-- Graceful shutdown: hand the task back immediately instead of making the next
-- worker wait for the lease to expire.
create or replace function app.release_task(p_task_id uuid, p_worker_id text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owned boolean;
begin
  select exists (
    select 1 from tasks
     where id = p_task_id and worker_id = p_worker_id and status = 'running'
  ) into owned;
  if not owned then
    return false;
  end if;

  update task_steps
     set status      = 'pending',
         started_at  = null,
         finished_at = null,
         error       = jsonb_build_object('code', 'lease_released',
                                          'message', 'worker stopped before the step finished')
   where task_id = p_task_id and status = 'running';

  insert into task_events (organization_id, task_id, type, payload, actor)
  select organization_id, id, 'task.released', jsonb_build_object('workerId', p_worker_id), 'system'
    from tasks where id = p_task_id;

  update tasks
     set status           = 'queued',
         worker_id        = null,
         lease_expires_at = null,
         heartbeat_at     = null
   where id = p_task_id;

  return true;
end
$$;

revoke all on function app.claim_task(text, integer) from public;
revoke all on function app.reap_expired_leases() from public;
revoke all on function app.release_task(uuid, text) from public;

grant execute on function app.claim_task(text, integer) to gaas_app;
grant execute on function app.reap_expired_leases() to gaas_app;
grant execute on function app.release_task(uuid, text) to gaas_app;

commit;
