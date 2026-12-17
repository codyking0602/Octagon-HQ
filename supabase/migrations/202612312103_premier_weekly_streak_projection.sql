-- Match personal and standings Weekly streaks without resetting any established
-- pre-Premier best or changing any stored results. A board counts by its
-- canonical Monday, not by its submission time. The active unplayed week is
-- a grace window, but a missed closed week breaks the current streak.
create function private.premier_weekly_streak(p_opening date,p_history date[])
returns table(current_streak integer,best_streak integer)
language sql immutable set search_path='' as $fn$
  with dates as (
    select distinct d from unnest(p_history) d
    where d between date '2026-12-07' and p_opening and extract(isodow from d)=1
  ), runs as (
    select max(d) as end_day,count(*)::integer as run_length
    from (
      select d,(d-date '2026-12-07')/7-row_number() over(order by d) as island
      from dates
    ) grouped
    group by island
  )
  select coalesce(max(run_length) filter (where end_day=case
           when exists(select 1 from dates where d=p_opening) then p_opening
           else p_opening-7 end),0),coalesce(max(run_length),0)
  from runs
$fn$;
revoke all on function private.premier_weekly_streak(date,date[]) from public,anon,authenticated,service_role;

-- Patch only explicit, known read-side boundaries. Neither RPC reads a
-- Member's private answers, and privileges, titles and grading are unchanged.
do $patch$
declare s text; old text; updated text;
begin
  s:=pg_get_functiondef('public.get_my_daily_challenge_streak(text)'::regprocedure);
  old:=' v_run integer := 0;';
  updated:=' v_premier date := private.premier_weekly_calendar_day(v_today,p_sport); v_weekly record;'||chr(10)||old;
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Personal streak declaration changed'; end if;
  s:=replace(s,old,updated);

  old:='   where h.profile_id=v_profile and s.sport=p_sport order by h.central_day';
  updated:='   where h.profile_id=v_profile and s.sport=p_sport' ||chr(10)||
    '   and (v_premier is null or h.schedule_version<>p_sport||''-weekly-premier-v1'') order by h.central_day';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Personal streak history contract changed'; end if;
  s:=replace(s,old,updated);

  old:=' v_active := case when p_sport in (''ufc'',''nba'')';
  updated:=$weekly$
 if v_premier is not null then
   select weekly.* into strict v_weekly
   from private.premier_weekly_streak(v_premier,array(
     select h.central_day
     from private.daily_challenge_history h
     where h.profile_id=v_profile
       and h.schedule_version in (p_sport||'-weekly-v1',p_sport||'-weekly-premier-v1')
       and h.central_day<=v_premier
   )) weekly;
   return jsonb_build_object('current_streak',v_weekly.current_streak,
                             'best_streak',greatest(v_best,v_weekly.best_streak));
 end if;
$weekly$||old;
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Personal streak active-day contract changed'; end if;
  execute replace(s,old,updated);

  s:=pg_get_functiondef('public.get_daily_challenge_standings(text)'::regprocedure);
  old:='  v_week_start date :=';
  updated:='  v_premier date := private.premier_weekly_calendar_day(v_today,p_sport);'||chr(10)||old;
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Standings streak declaration changed'; end if;
  s:=replace(s,old,updated);

  old:='      source.central_day,';
  updated:=old||chr(10)||'      source.schedule_version,';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Standings streak source shape changed'; end if;
  s:=replace(s,old,updated);

  old:='    select distinct profile_id, central_day'||chr(10)||'    from history';
  updated:=old||chr(10)||'    where v_premier is null or schedule_version<>p_sport||''-weekly-premier-v1''';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Standings legacy streak rows changed'; end if;
  s:=replace(s,old,updated);

  old:='  weekly_stats_base as (';
  updated:=$weekly$
  weekly_streaks as (
    select history.profile_id, weekly.current_streak,weekly.best_streak
    from (
      select profile_id,array_agg(distinct central_day) as opened_days
      from history
      where v_premier is not null and central_day<=v_premier
        and schedule_version in (p_sport||'-weekly-v1',p_sport||'-weekly-premier-v1')
      group by profile_id
    ) history
    cross join lateral private.premier_weekly_streak(v_premier,history.opened_days) weekly
  ),
$weekly$||old;
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Standings legacy streak block changed'; end if;
  s:=replace(s,old,updated);

  old:='      coalesce(streaks.current_streak, 0)::integer as current_streak,'||chr(10)||
       '      coalesce(streaks.best_streak, 0)::integer as best_streak,';
  updated:=$weekly$      case when v_premier is not null then coalesce(weekly_streaks.current_streak,0)
           else coalesce(streaks.current_streak,0) end::integer as current_streak,
      greatest(coalesce(streaks.best_streak,0),coalesce(weekly_streaks.best_streak,0))::integer as best_streak,$weekly$;
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Standings streak outputs changed'; end if;
  s:=replace(s,old,updated);

  old:='    left join streaks on streaks.profile_id = profile.id';
  updated:=old||chr(10)||'    left join weekly_streaks on weekly_streaks.profile_id = profile.id';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Standings streak join changed'; end if;
  s:=replace(s,old,updated);

  old:='      streaks.current_streak, streaks.best_streak,';
  updated:=old||chr(10)||'      weekly_streaks.current_streak, weekly_streaks.best_streak,';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Standings streak group changed'; end if;
  execute replace(s,old,updated);
end
$patch$;
notify pgrst,'reload schema';
