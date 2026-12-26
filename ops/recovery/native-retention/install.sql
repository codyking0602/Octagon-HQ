-- #2759: native retention, installed only after exact-head CI and protected merge.
-- Run atomically as the existing postgres cron owner. No historical rewrite.
do $guard$
begin
  if current_user <> 'postgres' or
     (select high_id from hq_cron_2759.snapshot) is distinct from 151505::bigint
     or (select count(*) from hq_cron_2759.chunks) <> 1564
     or (select count(*) from hq_cron_2759.journal) <> 1564
  then raise exception 'Protected archive or scheduler owner differs; stop'; end if;
end $guard$;

-- Explicit resolution evidence is never inferred from a later successful run.
-- This ledger also permanently protects any explicitly designated audit row.
create table hq_cron_2759.retention_dispositions (
  runid bigint primary key,
  disposition text not null check (disposition in ('resolved_failure','protect')),
  recorded_at timestamptz not null default clock_timestamp(),
  evidence text not null check (length(trim(evidence)) >= 8)
);
alter table hq_cron_2759.retention_dispositions enable row level security;
revoke all on hq_cron_2759.retention_dispositions from public, anon, authenticated, service_role, authenticator;

create function hq_cron_2759.retention_candidates(as_of timestamptz)
returns table(runid bigint) language sql stable security invoker
set search_path = pg_catalog
as $function$
  with latest_per_job as materialized (
    select jobid, max(runid) as latest_runid from cron.job_run_details group by jobid
  )
  select d.runid
  from cron.job_run_details d
  join latest_per_job l on l.jobid=d.jobid
  join cron.job j on j.jobid=d.jobid
  cross join hq_cron_2759.snapshot s
  left join hq_cron_2759.retention_dispositions p on p.runid=d.runid
  where s.high_id=151505
    and d.runid>s.high_id
    and j.username='postgres' and d.username='postgres'
    and j.jobname in ('octagon-hq-pick-monitoring','octagon-hq-football-editorial-publish','octagon-hq-football-editorial-verify-assets','octagon-hq-cron-retention')
    and d.start_time is not null and d.end_time is not null and d.start_time<=d.end_time
    and p.disposition is distinct from 'protect'
    and d.runid < l.latest_runid
    and ((d.status='succeeded' and p.runid is null and d.end_time<as_of-interval '168 hours')
      or (d.status='failed' and p.disposition='resolved_failure' and p.recorded_at>=d.end_time
        and p.recorded_at<as_of-interval '2160 hours' and d.end_time<as_of-interval '2160 hours'))
$function$;
revoke all on function hq_cron_2759.retention_candidates(timestamptz) from public, anon, authenticated, service_role, authenticator;

create function hq_cron_2759.prune_completed_history(dry_run boolean default true)
returns integer language plpgsql security invoker
set search_path = pg_catalog
set lock_timeout = '2s'
as $function$
declare affected integer;
begin
  if dry_run is null then raise exception 'Explicit dry-run mode required'; end if;
  if (select high_id from hq_cron_2759.snapshot) is distinct from 151505::bigint then
    raise exception 'Protected history cutoff changed';
  end if;
  if not pg_try_advisory_xact_lock(2759,3) then raise exception 'Retention already running'; end if;
  if dry_run then
    select count(*) into affected from (select runid from hq_cron_2759.retention_candidates(now()) order by runid limit 3000) c;
  else
    with eligible as materialized (
      select d.runid from cron.job_run_details d
      join hq_cron_2759.retention_candidates(now()) c on c.runid=d.runid
      order by d.runid limit 3000 for update of d skip locked
    )
    delete from cron.job_run_details d using eligible e where d.runid=e.runid;
    get diagnostics affected = row_count;
  end if;
  return affected;
end $function$;
revoke all on function hq_cron_2759.prune_completed_history(boolean) from public, anon, authenticated, service_role, authenticator;
