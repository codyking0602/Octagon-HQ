-- Prepared release hooks. Applying them cannot change a published schedule.
-- An explicit sealed, future Monday activation is a separate operation.
create function private.premier_weekly_calendar_day(p_day date,p_sport text)
returns date language sql stable security definer set search_path = '' as $fn$
  select r.anchor_monday + ((p_day-r.anchor_monday)/7)*7
  from private.premier_weekly_releases r join private.premier_weekly_seals s using(version)
  where r.sport=p_sport and p_day>=r.anchor_monday
    and r.version=private.daily_challenge_schedule_for_day(p_day,p_sport)
$fn$;

create function private.premier_weekly_write_allowed(p_today date,p_board_day date,p_version text)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select case when p_version in ('ufc-weekly-premier-v1','football-weekly-premier-v1','nba-weekly-premier-v1')
    then coalesce(p_today>=p_board_day and p_today<p_board_day+7, false)
      and exists (
        select 1 from private.premier_weekly_releases r
        join private.premier_weekly_board_for_day(p_version,p_board_day) b using(version)
        where private.daily_challenge_schedule_for_day(p_today,r.sport)=p_version
      )
  end
$fn$;

-- Deliberately an internal operation, not an Edge route. The release owner runs
-- it only after real lifecycle and editorial checks. Existing current/previous
-- publications cannot be replaced, even if a different plan is supplied.
create function private.install_sealed_premier_weekly_schedule(p_version text,p_expected_sha text)
returns void language plpgsql security definer set search_path = '' as $fn$
declare v_release private.premier_weekly_releases; v_cycle text[]; v_today date;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Premier Weekly schedule installation requires service authorization';
  end if;
  select r.* into v_release from private.premier_weekly_releases r
  join private.premier_weekly_seals s using(version)
  where r.version=p_version and r.certification_sha256=p_expected_sha;
  if v_release.version is null then raise exception 'Premier Weekly certification does not match a sealed slate'; end if;
  v_today := private.daily_challenge_central_day(now());
  if v_release.anchor_monday <= v_today or v_release.anchor_monday < date '2026-12-07' then
    raise exception 'Premier Weekly must open on a future Central Monday';
  end if;
  perform pg_advisory_xact_lock(hashtext('premier-weekly-calendar'),hashtext(v_release.sport));
  if exists (
    select 1 from private.daily_challenges c join private.daily_challenge_schedule_versions v
      on c.schedule_version=v.version
    where v.sport=v_release.sport and c.central_day>=v_release.anchor_monday
  ) then
    raise exception 'A board is already published for the proposed Premier launch window';
  end if;
  if exists (
    select 1 from private.daily_challenge_schedule_versions v where v.sport=v_release.sport
      and v.starts_on>=v_release.anchor_monday and v.version<>v_release.version
  ) then
    raise exception 'A different schedule is already installed in the proposed Premier launch window';
  end if;
  select array_agg(game_type order by slot) into v_cycle
    from private.premier_weekly_boards where version=p_version;
  insert into private.daily_challenge_schedule_versions(version,sport,time_zone,anchor_day,starts_on,game_cycle)
  values (p_version,v_release.sport,'America/Chicago',v_release.anchor_monday,v_release.anchor_monday,v_cycle)
  on conflict (version) do nothing;
  if not exists (
    select 1 from private.daily_challenge_schedule_versions v where v.version=p_version
      and v.sport=v_release.sport and v.anchor_day=v_release.anchor_monday
      and v.starts_on=v_release.anchor_monday and v.game_cycle=v_cycle
  ) then
    raise exception 'Existing Premier Weekly schedule disagrees with the sealed slate';
  end if;
end;
$fn$;

revoke all on function private.premier_weekly_calendar_day(date,text),
  private.premier_weekly_write_allowed(date,date,text),
  private.install_sealed_premier_weekly_schedule(text,text) from public,anon,authenticated,service_role;
grant execute on function private.install_sealed_premier_weekly_schedule(text,text) to service_role;

do $patch$
declare
  v_definition text; v_signature text; v_marker text; v_replace text; v_today text;
begin
  v_definition := pg_get_functiondef('private.daily_challenge_active_day(date,text)'::regprocedure);
  v_marker := '  IF private.daily_challenge_bridge_day(p_day,p_sport) IS NOT NULL';
  if (length(v_definition)-length(replace(v_definition,v_marker,'')))/length(v_marker)<>1 then
    raise exception 'Weekly active-day contract changed';
  end if;
  v_replace := '  IF private.premier_weekly_calendar_day(p_day,p_sport) IS NOT NULL THEN RETURN private.premier_weekly_calendar_day(p_day,p_sport); END IF;'||chr(10)||v_marker;
  execute replace(v_definition,v_marker,v_replace);

  v_definition := pg_get_functiondef('private.daily_challenge_expected_game(text,date)'::regprocedure);
  v_marker := '  v_length := array_length(v_schedule.game_cycle, 1);';
  if (length(v_definition)-length(replace(v_definition,v_marker,'')))/length(v_marker)<>1 then
    raise exception 'Weekly schedule game contract changed';
  end if;
  v_replace := $branch$
  if v_schedule.version in ('ufc-weekly-premier-v1','football-weekly-premier-v1','nba-weekly-premier-v1') then
    select b.game_type into strict v_premier_game from private.premier_weekly_board_for_day(p_schedule_version,p_day) b;
    return v_premier_game;
  end if;
$branch$||v_marker;
  if position('v_index integer;' in v_definition)=0 then raise exception 'Weekly schedule declaration changed'; end if;
  v_definition := replace(v_definition,'v_index integer;','v_index integer; v_premier_game text;');
  execute replace(v_definition,v_marker,v_replace);

  foreach v_signature in array array['public.save_daily_challenge_runtime_progress(uuid,uuid,integer,jsonb,jsonb)',
    'public.submit_my_daily_challenge_attempt(uuid,jsonb)']
  loop
    v_definition := pg_get_functiondef(v_signature::regprocedure);
    v_today := case when v_signature like '%save_daily%' then 'private.daily_challenge_central_day(now())' else 'v_today' end;
    v_marker := '  if not coalesce(private.daily_challenge_bridge_write_allowed('||v_today||',v_daily.central_day,v_daily.schedule_version), (';
    if (length(v_definition)-length(replace(v_definition,v_marker,'')))/length(v_marker)<>1 then
      raise exception 'Weekly write authorization contract changed for %',v_signature;
    end if;
    v_replace := '  if not coalesce(private.premier_weekly_write_allowed('||v_today||',v_daily.central_day,v_daily.schedule_version), private.daily_challenge_bridge_write_allowed('||v_today||',v_daily.central_day,v_daily.schedule_version), (';
    execute replace(v_definition,v_marker,v_replace);
  end loop;
end
$patch$;
notify pgrst,'reload schema';
