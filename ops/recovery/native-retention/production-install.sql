\set ON_ERROR_STOP on
-- This entire file must be run with psql --single-transaction by the guarded
-- exact-main owner workflow. No pruning occurs during installation.
set local statement_timeout='25s';
set local lock_timeout='2s';
set local timezone='UTC';
set local datestyle='ISO, YMD';
set local search_path=pg_catalog;
do $guard$
declare protected_hash text; archive_root text;
begin
 if current_user<>'postgres' or current_database()<>'postgres' or pg_is_in_recovery()
 or coalesce(current_setting('cron.timezone',true),'') not in ('GMT','UTC')
 or pg_database_size(current_database())>=250000000
 or not pg_try_advisory_xact_lock(2759,3) then
   raise exception 'Unexpected production connection, quota, scheduler timezone or concurrent maintenance';
 end if;
 if to_regclass('hq_cron_2759.retention_dispositions') is not null
 or to_regprocedure('hq_cron_2759.prune_completed_history(boolean)') is not null
 or exists(select from cron.job where jobname='octagon-hq-cron-retention') then
   raise exception 'Retention already installed or partial state; inspect, never replay';
 end if;
 if (select jsonb_agg(jsonb_build_array(jobid,jobname,username,schedule,active) order by jobid) from cron.job)
 is distinct from '[[2,"octagon-hq-pick-monitoring","postgres","*/5 * * * *",true],[4,"octagon-hq-football-editorial-publish","postgres","* * * * *",true],[5,"octagon-hq-football-editorial-verify-assets","postgres","*/5 * * * *",true]]'::jsonb then
   raise exception 'Existing cron inventory changed';
 end if;
 if exists(select from cron.job_run_details where end_time is null or (status='failed' and start_time>now()-interval '24 hours'))
 or exists(select from public.pick_events where locks_at between now()-interval '5 minutes' and now()+interval '5 minutes')
 or exists(select from public.cfb_postseason_games_2026 where kickoff_at::timestamptz between now()-interval '5 minutes' and now()+interval '5 minutes')
 or exists(select from public.profile_event_picks where updated_at>now()-interval '60 seconds') then
   raise exception 'Scheduler or Picks quiet-window guard failed';
 end if;
 if (select count(*) from cron.job_run_details where runid<=151505)<>73349
 or (select count(*) from hq_cron_2759.chunks)<>1564
 or (select count(*) from hq_cron_2759.journal)<>1564
 or exists(select from hq_cron_2759.chunks c full join hq_cron_2759.journal j using(part)
   where c.part is null or j.part is null or c.ids is distinct from j.committed_ids
   or c.digest is distinct from sha256(convert_to(c.payload::text,'UTF8'))) then
   raise exception 'Archive, journal or protected cohort changed';
 end if;
 select encode(sha256(string_agg(sha256(convert_to(to_jsonb(d)::text,'UTF8')),''::bytea order by runid)),'hex')
 into protected_hash from cron.job_run_details d where runid<=151505;
 select encode(sha256(convert_to(to_jsonb(s)::text,'UTF8') ||
    (select string_agg(sha256(int4send(part)||array_send(ids)||hashes||digest),''::bytea order by part)
     from hq_cron_2759.chunks)),'hex') into strict archive_root from hq_cron_2759.snapshot s;
 if protected_hash is distinct from '84b7321aa417a726a204c49f233e12c1a5c8bc828180f51e8bb7e7c3a1ab36b0'
 or archive_root is distinct from '858aabc263b20245439471b4f87b6cc8d762700e68c19b2554b3885d390b0820' then
   raise exception 'Immutable archive or protected hash mismatch';
 end if;
end $guard$;
\ir install.sql
do $proof$
begin
 if exists(select from unnest(array['anon','authenticated','service_role','authenticator']) as r(role_name)
 where has_schema_privilege(role_name,'hq_cron_2759','USAGE')
 or has_function_privilege(role_name,'hq_cron_2759.prune_completed_history(boolean)','EXECUTE')
 or has_function_privilege(role_name,'hq_cron_2759.retention_candidates(timestamptz)','EXECUTE')
 or has_table_privilege(role_name,'hq_cron_2759.retention_dispositions','SELECT')) then
   raise exception 'Unexpected private retention access';
 end if;
end $proof$;
select hq_cron_2759.prune_completed_history(true) as bounded_dry_run_candidates;
\ir activate.sql
do $proof$
begin
 if (select count(*) from cron.job)<>4 or not exists(
 select from cron.job where jobname='octagon-hq-cron-retention' and username='postgres'
 and schedule='17 8 * * *' and active
 and command='set statement_timeout = ''15s''; set lock_timeout = ''2s''; select hq_cron_2759.prune_completed_history(false);')
 or (select count(*) from cron.job_run_details where runid<=151505)<>73349
 then raise exception 'Installation verification failed'; end if;
end $proof$;
select json_build_object('installed',true,'protected_rows',73349,'archive_parts',1564,'historical_deletions',0,'schedule_utc','17 8 * * *');
