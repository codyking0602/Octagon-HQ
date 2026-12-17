-- Additive version handoff. No dates, seals, boards, results or schedules are written.
create function private.premier_weekly_version_sport(p_version text)
returns text language sql immutable strict set search_path = '' as $fn$
  select substring(p_version from '^(ufc|football|nba)-weekly-premier-v[1-9][0-9]{0,5}$')
$fn$;
revoke all on function private.premier_weekly_version_sport(text) from public,anon,authenticated,service_role;

alter table private.premier_weekly_releases drop constraint premier_weekly_releases_check;
alter table private.premier_weekly_releases add constraint premier_weekly_releases_version_check
  check (substring(version from '^(ufc|football|nba)-weekly-premier-v[1-9][0-9]{0,5}$') is not distinct from sport);

create function private.premier_weekly_handoff_allowed(p_version text,p_sport text,p_anchor date)
returns boolean language sql stable set search_path = '' as $fn$
  with predecessor as (
    select r.version,r.anchor_monday,
      (select max(b.slot)+1 from private.premier_weekly_boards b where b.version=r.version) as slots
    from private.daily_challenge_schedule_versions s
    join private.premier_weekly_releases r using(version)
    join private.premier_weekly_seals z using(version)
    where s.sport=p_sport and r.sport=p_sport and s.version<>p_version and s.starts_on<p_anchor
    order by s.starts_on desc limit 1
  )
  select case
    when private.premier_weekly_version_sport(p_version) is distinct from p_sport then false
    when not exists (select 1 from predecessor) then p_version=(p_sport||'-weekly-premier-v1')
    else exists (
      select 1 from predecessor p
      where p_anchor=p.anchor_monday + 7*p.slots
        and substring(p_version from '-weekly-premier-v([1-9][0-9]{0,5})$')::integer
          = 1+substring(p.version from '-weekly-premier-v([1-9][0-9]{0,5})$')::integer
    )
  end
$fn$;
revoke all on function private.premier_weekly_handoff_allowed(text,text,date) from public,anon,authenticated,service_role;

create or replace function private.install_sealed_premier_weekly_schedule(p_version text,p_expected_sha text)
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
  if not private.premier_weekly_handoff_allowed(v_release.version,v_release.sport,v_release.anchor_monday) then
    raise exception 'Premier Weekly successor must open immediately after its predecessor';
  end if;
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

-- Patch only the exact already-shipped function expressions; fail closed on drift.
do $handoff$
declare
  step record; definition text;
begin
  for step in select * from (values
    ('private.enforce_certified_premier_weekly_setup()', $old$new.schedule_version not in ('ufc-weekly-premier-v1','football-weekly-premier-v1','nba-weekly-premier-v1')$old$, $new$private.premier_weekly_version_sport(new.schedule_version) is null$new$),
    ('public.publish_certified_premier_weekly_board(text,date,text,text)', $old$p_version is distinct from p_sport || '-weekly-premier-v1'$old$, $new$private.premier_weekly_version_sport(p_version) is distinct from p_sport$new$),
    ('private.premier_weekly_write_allowed(date,date,text)', $old$p_version in ('ufc-weekly-premier-v1','football-weekly-premier-v1','nba-weekly-premier-v1')$old$, $new$private.premier_weekly_version_sport(p_version) is not null$new$),
    ('private.daily_challenge_expected_game(text,date)', $old$v_schedule.version in ('ufc-weekly-premier-v1','football-weekly-premier-v1','nba-weekly-premier-v1')$old$, $new$private.premier_weekly_version_sport(v_schedule.version) is not null$new$),
    ('public.get_my_daily_challenge_streak(text)', $old$h.schedule_version<>p_sport||'-weekly-premier-v1'$old$, $new$private.premier_weekly_version_sport(h.schedule_version) is distinct from p_sport$new$),
    ('public.get_my_daily_challenge_streak(text)', $old$h.schedule_version in (p_sport||'-weekly-v1',p_sport||'-weekly-premier-v1')$old$, $new$(h.schedule_version=p_sport||'-weekly-v1' or private.premier_weekly_version_sport(h.schedule_version)=p_sport)$new$),
    ('public.get_daily_challenge_standings(text)', $old$schedule_version<>p_sport||'-weekly-premier-v1'$old$, $new$private.premier_weekly_version_sport(schedule_version) is distinct from p_sport$new$),
    ('public.get_daily_challenge_standings(text)', $old$schedule_version in (p_sport||'-weekly-v1',p_sport||'-weekly-premier-v1')$old$, $new$(schedule_version=p_sport||'-weekly-v1' or private.premier_weekly_version_sport(schedule_version)=p_sport)$new$),
    ('public.get_daily_challenge_standings(text)', $old$source.schedule_version = 'football-weekly-premier-v1'$old$, $new$private.premier_weekly_version_sport(source.schedule_version) = 'football'$new$)
  ) as changes(signature,original,replacement)
  loop
    definition:=pg_get_functiondef(step.signature::regprocedure);
    if (length(definition)-length(replace(definition,step.original,'')))/length(step.original)<>1 then
      raise exception 'Premier Weekly successor migration found a changed contract: %', step.signature;
    end if;
    execute replace(definition,step.original,step.replacement);
  end loop;
end
$handoff$;
notify pgrst,'reload schema';
