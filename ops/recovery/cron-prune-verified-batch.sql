-- Operator-only stage after encrypted archive restore, cutoff verification and destructive approval.
-- In this session populate pg_temp.restored_cron_receipt(runid bigint primary key, row_sha256 text)
-- from the independent restore. The cutoff is a fixed UTC instant, never a moving retention window.
begin;
set local timezone='UTC';
set local datestyle='ISO, YMD';
set local lock_timeout='2s';
set local statement_timeout='15s';
create temp table if not exists pruned_runs(runid bigint primary key);
-- Health consumers use highest runid per job; protect that record even if old.
with latest_per_job as materialized (
  select max(runid) as runid from cron.job_run_details group by jobid
), eligible as (
  select d.runid from cron.job_run_details d
  join pg_temp.restored_cron_receipt r using(runid)
  where d.status='succeeded' and d.end_time < current_setting('hq.archive_cutoff')::timestamptz
    and d.end_time < now() - interval '30 days'
    and not exists (select 1 from latest_per_job l where l.runid=d.runid)
    and r.row_sha256=encode(sha256(convert_to(to_jsonb(d)::text,'UTF8')),'hex')
  order by d.runid limit 500 for update of d skip locked
), removed as (
  delete from cron.job_run_details d using eligible e where d.runid=e.runid returning d.runid
),
logged as (
  insert into pg_temp.pruned_runs select runid from removed returning runid
)
select count(*) as archived_successes_removed, array_agg(runid order by runid) as rollback_ids from logged;
commit;
