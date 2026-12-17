-- The game-only standings and recap follow the exact Premier board opening.
-- Older rows retain their Tuesday-era week and the separate overall Football
-- championship (Picks and GM) keeps its established Tuesday period.
create function private.premier_football_previous_recap(p_today date,p_sport text)
returns date language sql stable security definer set search_path='' as $fn$
  select case when p_sport='football' and cur.day is not null then
    coalesce(private.premier_weekly_calendar_day(cur.day-1,p_sport),
             private.daily_challenge_week_start(private.daily_challenge_active_day(cur.day-1,p_sport),p_sport))
  end
  from (select private.premier_weekly_calendar_day(p_today,p_sport) as day) cur
$fn$;
revoke all on function private.premier_football_previous_recap(date,text) from public,anon,authenticated,service_role;

do $patch$
declare s text; old text; replacement text;
begin
  s:=pg_get_functiondef('public.get_daily_challenge_standings(text)'::regprocedure);
  old:='  v_week_end date := v_week_start + 6;';
  replacement:='  v_week_end date := coalesce(v_premier, v_week_start) + 6;';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Premier Football standings week end changed';
  end if;
  s:=replace(s,old,replacement);
  old:='  with history as (';
  replacement:='  v_week_start := coalesce(v_premier,v_week_start);'||chr(10)||chr(10)||old;
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Premier Football standings projection contract changed';
  end if;
  s:=replace(s,old,replacement);
  old:='      source.central_day - case when p_sport = ''football'' then ((extract(isodow from source.central_day)::integer + 5) % 7) else (extract(isodow from source.central_day)::integer - 1) end as week_start';
  replacement:='      case when p_sport = ''football'' and source.schedule_version = ''football-weekly-premier-v1'''||chr(10)||
    '        then source.central_day else source.central_day - case when p_sport = ''football'' then ((extract(isodow from source.central_day)::integer + 5) % 7) else (extract(isodow from source.central_day)::integer - 1) end end as week_start';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Premier Football standings historical grouping contract changed';
  end if;
  execute replace(s,old,replacement);

  s:=pg_get_functiondef('public.get_my_daily_challenge_weekly_recap(text)'::regprocedure);
  old:='  v_current_week_start := private.daily_challenge_week_start(v_today, p_sport);'||chr(10)||
    '  v_week_start := v_current_week_start - 7;'||chr(10)||'  v_week_end := v_week_start + 6;';
  replacement:=$read$
  v_current_week_start := coalesce(
    case when p_sport='football' then private.premier_weekly_calendar_day(v_today,p_sport) end,
    private.daily_challenge_week_start(v_today,p_sport));
  v_week_start := coalesce(private.premier_football_previous_recap(v_today,p_sport),v_current_week_start-7);
  v_week_end := least(v_week_start+6,v_current_week_start-1);$read$;
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Premier Football recap boundary contract changed';
  end if;
  execute replace(s,old,ltrim(replacement,chr(10)));

  s:=pg_get_functiondef('public.acknowledge_my_daily_challenge_weekly_recap(text,date)'::regprocedure);
  old:='  v_expected_week_start := private.daily_challenge_week_start(v_today, p_sport) - 7;';
  replacement:='  v_expected_week_start := coalesce(private.premier_football_previous_recap(v_today,p_sport),'||chr(10)||
    '    private.daily_challenge_week_start(v_today,p_sport)-7);';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Premier Football recap acknowledgment boundary changed';
  end if;
  s:=replace(s,old,replacement);
  old:='      and history.central_day between p_week_start and p_week_start + 6';
  replacement:='      and history.central_day between p_week_start and least(p_week_start+6,'||chr(10)||
    '        coalesce(case when p_sport=''football'' then private.premier_weekly_calendar_day(v_today,p_sport)-1 end,p_week_start+6))';
  if (length(s)-length(replace(s,old,'')))/length(old)<>1 then
    raise exception 'Premier Football recap acknowledgment history changed';
  end if;
  execute replace(s,old,replacement);
end
$patch$;
notify pgrst,'reload schema';
