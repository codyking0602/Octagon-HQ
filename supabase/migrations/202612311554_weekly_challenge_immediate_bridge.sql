-- Dec 3 owner-approved immediate transition: keep the published board and its
-- existing attempts through Sunday. Dec 7+ uses the already installed Monday cadence.
create or replace function private.daily_challenge_bridge_day(p_day date,p_sport text)
returns date language sql immutable set search_path='' as $$
  select case when p_day between date '2026-12-03' and date '2026-12-06' then
    case when p_sport='ufc' then date '2026-12-02'
         when p_sport in ('football','nba') then date '2026-12-03' end
  end
$$;
revoke all on function private.daily_challenge_bridge_day(date,text) from public,anon,authenticated;

-- NULL outside the bridge preserves the original authorization rules, including
-- the separate NBA owner preview. Within it only the canonical frozen board
-- may accept progress/submissions; never create a replacement attempt identity.
create or replace function private.daily_challenge_bridge_write_allowed(p_today date,p_board_day date,p_version text)
returns boolean language sql stable set search_path='' as $$
  select case when private.daily_challenge_bridge_day(p_today,s.sport) is not null then
    p_board_day=private.daily_challenge_bridge_day(p_today,s.sport)
    and p_version=private.daily_challenge_schedule_for_day(p_board_day,s.sport)
  end
  from private.daily_challenge_schedule_versions s where s.version=p_version
$$;
revoke all on function private.daily_challenge_bridge_write_allowed(date,date,text) from public,anon,authenticated;

do $patch$
declare v_sql text; v_marker text; v_sig text; v_today text; v_end text;
begin
  v_sql:=pg_get_functiondef('private.daily_challenge_active_day(date,text)'::regprocedure);
  v_marker:='BEGIN'||chr(10)||'  IF p_sport IN (''ufc'',''football'',''nba'') AND p_day >= date ''2026-12-07''';
  if position(v_marker in v_sql)=0 then raise exception 'Weekly active-day contract changed'; end if;
  execute replace(v_sql,v_marker,'BEGIN'||chr(10)||
    '  IF private.daily_challenge_bridge_day(p_day,p_sport) IS NOT NULL THEN RETURN private.daily_challenge_bridge_day(p_day,p_sport); END IF;'||chr(10)||
    '  IF p_sport IN (''ufc'',''football'',''nba'') AND p_day >= date ''2026-12-07''');
  foreach v_sig in array array['public.save_daily_challenge_runtime_progress(uuid,uuid,integer,jsonb,jsonb)','public.submit_my_daily_challenge_attempt(uuid,jsonb)'] loop
    v_sql:=pg_get_functiondef(v_sig::regprocedure);
    v_today:=case when v_sig like '%save_daily%' then 'private.daily_challenge_central_day(now())' else 'v_today' end;
    v_marker:='  if not ('||chr(10)||'    (v_daily.schedule_version in (''ufc-weekly-v1'',''football-weekly-v1'',''nba-weekly-v1'')';
    v_end:='  ) then'||chr(10)||case when v_sig like '%save_daily%' then
      '    raise exception ''official daily progress is writable only for the current Central-time day'';'
      else '    raise exception ''official daily submissions are accepted only for the current Central-time day'';' end;
    if position(v_marker in v_sql)=0 or position(v_end in v_sql)=0 then raise exception 'Official write window contract changed: %',v_sig; end if;
    if (length(v_sql)-length(replace(v_sql,v_end,'')))/length(v_end)<>1 then raise exception 'Ambiguous official write window: %',v_sig; end if;
    v_sql:=replace(v_sql,v_marker,'  if not coalesce(private.daily_challenge_bridge_write_allowed('||v_today||',v_daily.central_day,v_daily.schedule_version), ('||chr(10)||
      '    (v_daily.schedule_version in (''ufc-weekly-v1'',''football-weekly-v1'',''nba-weekly-v1'')');
    execute replace(v_sql,v_end,'  )) then'||substring(v_end from length('  ) then')+1));
  end loop;
  v_sql:=pg_get_functiondef('public.get_daily_challenge_materialization_request(timestamptz)'::regprocedure);
  v_marker:='if v_day >= date ''2026-12-07'' then v_day := private.daily_challenge_active_day(v_day,''ufc''); end if;';
  if position(v_marker in v_sql)=0 then raise exception 'Legacy materialization contract changed'; end if;
  execute replace(v_sql,v_marker,replace(v_marker,'2026-12-07','2026-12-03'));
  v_sql:=pg_get_functiondef('public.get_today_challenge_public()'::regprocedure);
  v_marker:='private.daily_challenge_central_day(now()) >= date ''2026-12-07''';
  if position(v_marker in v_sql)=0 then raise exception 'Legacy public read contract changed'; end if;
  execute replace(v_sql,v_marker,replace(v_marker,'2026-12-07','2026-12-03'));
end
$patch$;

-- Existing calendar-month GM creation remains the only source of truth.
select private.ensure_current_football_weekly_gm();
notify pgrst,'reload schema';
