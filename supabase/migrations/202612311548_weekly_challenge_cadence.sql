-- Weekly Challenge opens Monday Central from Dec 7. Existing published
-- Dailies retain their original schedule and result identities.
insert into private.daily_challenge_schedule_versions(version,sport,time_zone,anchor_day,starts_on,game_cycle)
select sport || '-weekly-v1',sport,time_zone,date '2026-12-07',date '2026-12-07',game_cycle
from private.daily_challenge_schedule_versions
where version in ('ufc-daily-v22-higher-lower-oct29','football-daily-v22-higher-lower-oct27','nba-daily-regular-v3-oct30-public')
on conflict(version) do nothing;

-- Continue the existing approved content rotation one slot per week.
-- The content cursor is distinct from the real opening date and is never
-- used to authorize progress or submissions.
create or replace function private.weekly_challenge_content_day(p_sport text,p_day date)
returns date language sql immutable set search_path = '' as $$
  select case when p_sport='football' then date '2026-12-07'+((p_day-date '2026-12-07')/7)
    when p_sport='ufc' then date '2026-12-08'+((p_day-date '2026-12-07')/7)*2
    when p_sport='nba' then date '2026-12-07'+((p_day-date '2026-12-07')/7)*2 end
$$;
create or replace function private.weekly_challenge_content_version(p_sport text)
returns text language sql immutable set search_path = '' as $$
  select case p_sport when 'football' then 'football-daily-v22-higher-lower-oct27'
    when 'ufc' then 'ufc-daily-v22-higher-lower-oct29'
    when 'nba' then 'nba-daily-regular-v3-oct30-public' end
$$;
revoke all on function private.weekly_challenge_content_day(text,date) from public,anon,authenticated;
revoke all on function private.weekly_challenge_content_version(text) from public,anon,authenticated;

do $patch$
declare v_sql text; v_marker text; v_sig text; v_today text;
begin
  v_sql:=pg_get_functiondef('private.daily_challenge_active_day(date,text)'::regprocedure);
  v_marker:='BEGIN'||chr(10)||'  IF p_sport=''nba'' THEN';
  if position(v_marker in v_sql)=0 then raise exception 'Daily active-day contract changed'; end if;
  -- Cadence follows the canonical version. Explicit later versions may define a new cadence;
  -- the installed weekly version stays active unless an authorized schedule supersedes it.
  v_sql:=replace(v_sql,'IMMUTABLE','STABLE');
  execute replace(v_sql,v_marker,'BEGIN'||chr(10)||
    '  IF p_sport IN (''ufc'',''football'',''nba'') AND p_day >= date ''2026-12-07'' AND private.daily_challenge_schedule_for_day(p_day,p_sport)=p_sport||''-weekly-v1'' THEN RETURN date ''2026-12-07'' + ((p_day-date ''2026-12-07'')/7)*7; END IF;'||chr(10)||
    '  IF p_sport=''nba'' THEN');
  v_sql:=pg_get_functiondef('private.daily_challenge_schedule_for_day(date,text)'::regprocedure);
  v_marker:='  IF p_sport=''nba'' AND p_day BETWEEN';
  if position(v_marker in v_sql)=0 then raise exception 'Daily schedule contract changed'; end if;
  execute replace(v_sql,'  IF p_sport=''nba'' AND p_day BETWEEN date ''2026-10-29''',
    '  IF p_sport IN (''ufc'',''football'',''nba'') AND p_day >= date ''2026-12-07'' THEN SELECT sv.version INTO v_version FROM private.daily_challenge_schedule_versions sv WHERE sv.sport=p_sport AND sv.starts_on>=date ''2026-12-07'' AND sv.starts_on<=p_day ORDER BY sv.starts_on DESC,sv.created_at DESC,sv.version DESC LIMIT 1; RETURN coalesce(v_version,p_sport || ''-weekly-v1''); END IF;'||chr(10)||
    '  IF p_sport=''nba'' AND p_day BETWEEN date ''2026-10-29''');
  v_sql:=pg_get_functiondef('private.daily_challenge_expected_game(text,date)'::regprocedure);
  v_marker:='  v_length := array_length(v_schedule.game_cycle, 1);';
  if position(v_marker in v_sql)=0 or position('private.daily_challenge_active_day(p_day,''ufc'')' in v_sql)=0 then raise exception 'Daily game contract changed'; end if;
  v_sql:=replace(v_sql,v_marker,
    '  if v_schedule.version = v_schedule.sport || ''-weekly-v1'' then return private.daily_challenge_expected_game(private.weekly_challenge_content_version(v_schedule.sport),private.weekly_challenge_content_day(v_schedule.sport,p_day)); end if;'||chr(10)||v_marker);
  -- The legacy UFC content slot must stay independent of the new opening window.
  v_sql:=replace(v_sql,'private.daily_challenge_active_day(p_day,''ufc'')','(date ''2026-10-25'' + ((p_day-date ''2026-10-25'')/2)*2)');
  execute v_sql;
  v_sql:=pg_get_functiondef('public.get_daily_challenge_materialization_request(text,timestamptz)'::regprocedure);
  v_marker:='''schedule_version'',v_version,''expected_game'',v_game,';
  if position(v_marker in v_sql)=0 then raise exception 'Materialization descriptor contract changed'; end if;
  execute replace(v_sql,v_marker,v_marker||
    '''content_day'',case when v_version=p_sport||''-weekly-v1'' then private.weekly_challenge_content_day(p_sport,v_day) else v_day end,'||
    '''content_schedule_version'',case when v_version=p_sport||''-weekly-v1'' then private.weekly_challenge_content_version(p_sport) else v_version end,');
  -- Both write paths enforce the actual week independently of content identity.
  foreach v_sig in array array['public.save_daily_challenge_runtime_progress(uuid,uuid,integer,jsonb,jsonb)','public.submit_my_daily_challenge_attempt(uuid,jsonb)'] loop
    v_sql:=pg_get_functiondef(v_sig::regprocedure);
    v_today:=case when v_sig like '%save_daily%' then 'private.daily_challenge_central_day(now())' else 'v_today' end;
    v_marker:='    v_daily.central_day = '||v_today||chr(10);
    if position(v_marker in v_sql)=0 then raise exception 'Daily write contract changed: %',v_sig; end if;
    execute replace(v_sql,v_marker,
      '    (v_daily.schedule_version in (''ufc-weekly-v1'',''football-weekly-v1'',''nba-weekly-v1'') and v_daily.central_day <= '||v_today||' and '||v_today||' < v_daily.central_day + 7)'||chr(10)||
      '    or '||v_marker);
  end loop;
  -- Keep legacy UFC materialization aligned with the same canonical week.
  v_sql:=pg_get_functiondef('public.get_daily_challenge_materialization_request(timestamptz)'::regprocedure);
  v_marker:='v_day := private.daily_challenge_central_day(p_at);';
  if position(v_marker in v_sql)=0 then raise exception 'Legacy materialization contract changed'; end if;
  execute replace(v_sql,v_marker,v_marker||chr(10)||'  if v_day >= date ''2026-12-07'' then v_day := private.daily_challenge_active_day(v_day,''ufc''); end if;');
  -- Legacy UFC read endpoints must resolve the actual current Monday too.
  v_sql:=pg_get_functiondef('public.get_today_challenge_public()'::regprocedure);
  v_marker:='v_day date := private.daily_challenge_central_day(now());';
  if position(v_marker in v_sql)=0 then raise exception 'Legacy Daily read contract changed'; end if;
  execute replace(v_sql,v_marker,'v_day date := case when private.daily_challenge_central_day(now()) >= date ''2026-12-07'' then private.daily_challenge_active_day(private.daily_challenge_central_day(now()),''ufc'') else private.daily_challenge_central_day(now()) end;');
end
$patch$;
notify pgrst, 'reload schema';
