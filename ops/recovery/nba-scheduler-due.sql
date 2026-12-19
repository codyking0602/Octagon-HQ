-- Phase 4 operator SQL: NBA branch only; preserve the existing authorization and sibling requests.
-- Activate only after exact-head rehearsal, private command backup and a controlled release.
begin;
create or replace function private.nba_scheduler_needs_edge(at_time timestamptz)
returns boolean language plpgsql stable security invoker set search_path=pg_catalog as $guard$
declare
  today date := (at_time at time zone 'America/Chicago')::date;
  probe timestamptz;
  day_at_probe date;
  request jsonb;
begin
  if at_time is null then return true; end if;
  foreach probe in array array[at_time, at_time + interval '30 minutes'] loop
    day_at_probe := (probe at time zone 'America/Chicago')::date;
    if probe <> at_time and day_at_probe = today then continue; end if;
    if day_at_probe not between date '2026-10-29' and date '2027-04-11' then continue; end if;
    request := public.get_daily_challenge_materialization_request(p_sport=>'nba', p_at=>probe);
    -- Skip only on positive proof of an existing publication. Anything ambiguous
    -- goes through the existing runtime and its error reporting.
    if jsonb_typeof(request) is distinct from 'object'
       or request->'required' is distinct from 'false'::jsonb
       or exists (select 1 from unnest(array['daily_challenge_id','expected_game','published_game','central_day','schedule_version']) k(key) where jsonb_typeof(request->k.key) is distinct from 'string')
       or nullif(request->>'daily_challenge_id','') is null
       or nullif(request->>'expected_game','') is null
       or nullif(request->>'published_game','') is null
       or nullif(request->>'central_day','') is null
       or nullif(request->>'schedule_version','') is null then return true; end if;
  end loop;
  return false;
exception when others then return true;
end $guard$;
revoke all on function private.nba_scheduler_needs_edge(timestamptz) from public, anon, authenticated;
do $install$
declare
  job cron.job%rowtype;
  marker constant text := 'between date ''2026-10-28'' and date ''2027-04-11''';
  replacement constant text := marker || ' and private.nba_scheduler_needs_edge(now())';
begin
  select * into strict job from cron.job where jobname='octagon-hq-pick-monitoring';
  if job.username<>current_user or not job.active or job.schedule<>'*/5 * * * *'
     or job.command not like '%as nba_daily_challenge_request_id%'
     or job.command not like '%as football_daily_challenge_request_id%'
     or job.command not like '%as ufc_daily_challenge_request_id%'
     or job.command not like '%as pick_monitoring_request_id%'
     or length(job.command)-length(replace(job.command,marker,''))<>length(marker)
     or job.command not like ('%' || marker || E'\n        then net.http_post(%''{"mode":"scheduled","sport":"nba"}''%end as nba_daily_challenge_request_id;%')
     then raise exception 'Review the current scheduler command before installing NBA guard'; end if;
  perform cron.alter_job(job.jobid,command=>replace(job.command,marker,replacement));
end $install$;
commit;
