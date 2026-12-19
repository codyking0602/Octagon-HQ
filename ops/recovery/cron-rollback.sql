-- Only for a verified restore and the approved prune cohort. Never update a surviving row.
begin;
set local timezone='UTC';
set local datestyle='ISO, YMD';
set local lock_timeout='2s';
insert into cron.job_run_details
select d.* from pg_temp.recovered d join pg_temp.pruned_runs using(runid) join pg_temp.restored_cron_receipt r using(runid)
where d.status='succeeded' and d.end_time < current_setting('hq.archive_cutoff')::timestamptz
  and r.row_sha256=encode(sha256(convert_to(to_jsonb(d)::text,'UTF8')),'hex')
on conflict (runid) do nothing;
commit;
