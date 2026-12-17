-- Dormant storage: this migration defines no active schedules or client RPCs.
-- Approved and serialized boards are sealed independently of Weekly activation.
create table private.premier_weekly_releases (
  version text primary key,
  sport text not null check (sport in ('ufc', 'football', 'nba')),
  anchor_monday date not null check (extract(isodow from anchor_monday) = 1),
  certification_sha256 text not null check (certification_sha256 ~ '^[0-9a-f]{64}$'),
  check (version = sport || '-weekly-premier-v1')
);

create table private.premier_weekly_boards (
  version text not null references private.premier_weekly_releases(version),
  slot smallint not null check (slot between 0 and 23),
  league text not null check (league in ('ufc', 'nfl', 'cfb', 'nba')),
  game_type text not null check (game_type in ('millionaire','average_fan','sports_feud','bar_trivia','who_am_i','wavelength','find_leader','higher_lower')),
  setup_key text not null unique check (length(btrim(setup_key)) > 0),
  content_version text not null check (length(btrim(content_version)) > 0),
  scoring_version text not null check (length(btrim(scoring_version)) > 0),
  public_setup jsonb not null check (jsonb_typeof(public_setup) = 'object'),
  reveal_setup jsonb not null check (jsonb_typeof(reveal_setup) = 'object'),
  private_setup_evidence jsonb not null check (jsonb_typeof(private_setup_evidence) = 'object'),
  private_grading_evidence jsonb not null check (jsonb_typeof(private_grading_evidence) = 'object'),
  primary key (version, slot)
);

create table private.premier_weekly_seals (
  version text primary key references private.premier_weekly_releases(version),
  sealed_at timestamptz not null default now()
);

alter table private.premier_weekly_releases enable row level security;
alter table private.premier_weekly_boards enable row level security;
alter table private.premier_weekly_seals enable row level security;
revoke all on private.premier_weekly_releases, private.premier_weekly_boards, private.premier_weekly_seals
  from public, anon, authenticated, service_role;
grant select, insert on private.premier_weekly_releases, private.premier_weekly_boards, private.premier_weekly_seals to service_role;

-- Serialize board insertion and sealing on the same release lock. Boards never
-- change after writing; an incomplete or malformed plan cannot be sealed.
create function private.guard_premier_weekly_board()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare v_sport text;
begin
  select sport into strict v_sport
  from private.premier_weekly_releases where version = new.version for update;
  if exists (select 1 from private.premier_weekly_seals where version = new.version) then
    raise exception 'Premier Weekly release is sealed';
  end if;
  if (v_sport = 'football' and new.league not in ('nfl', 'cfb'))
     or (v_sport <> 'football' and (new.league <> v_sport or new.slot >= 12)) then
    raise exception 'Premier Weekly board has the wrong league or slot';
  end if;
  return new;
end;
$fn$;

create function private.guard_premier_weekly_seal()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare v_sport text; v_blocks int; v_block int; v_league text; v_game text; v_weight int;
begin
  select sport into strict v_sport
  from private.premier_weekly_releases where version = new.version for update;
  v_blocks := case when v_sport = 'football' then 2 else 1 end;
  if (select count(*) from private.premier_weekly_boards where version = new.version) <> (v_blocks * 12) then
    raise exception 'Premier Weekly slate is incomplete';
  end if;
  for v_game, v_weight in values
      ('millionaire', 2), ('average_fan', 2), ('sports_feud', 2), ('bar_trivia', 2),
      ('who_am_i', 1), ('wavelength', 1), ('find_leader', 1), ('higher_lower', 1)
  loop
    for v_block in 0..v_blocks-1 loop
      if (select count(*) from private.premier_weekly_boards
          where version = new.version and slot / 12 = v_block and game_type = v_game) <> v_weight then
        raise exception 'Premier Weekly rotation weights are invalid';
      end if;
    end loop;
    if v_sport = 'football' then
      foreach v_league in array array['nfl', 'cfb'] loop
        if (select count(*) from private.premier_weekly_boards
            where version = new.version and league = v_league and game_type = v_game) <> v_weight then
          raise exception 'Premier Weekly Football league weights are invalid';
        end if;
      end loop;
    end if;
  end loop;
  return new;
end;
$fn$;

create trigger guard_premier_weekly_board before insert on private.premier_weekly_boards
  for each row execute function private.guard_premier_weekly_board();
create trigger guard_premier_weekly_seal before insert on private.premier_weekly_seals
  for each row execute function private.guard_premier_weekly_seal();

create trigger freeze_premier_weekly_release before update or delete on private.premier_weekly_releases
  for each row execute function private.reject_daily_challenge_mutation();
create trigger freeze_premier_weekly_board before update or delete on private.premier_weekly_boards
  for each row execute function private.reject_daily_challenge_mutation();
create trigger freeze_premier_weekly_seal before update or delete on private.premier_weekly_seals
  for each row execute function private.reject_daily_challenge_mutation();

-- No legacy, nearest-date, or post-slate fallback. The existing scheduler is
-- still the canonical authority; only a later activation may call this.
create function private.premier_weekly_board_for_day(p_version text, p_day date)
returns setof private.premier_weekly_boards
language sql stable security definer set search_path = '' as $fn$
  select b.* from private.premier_weekly_releases r
  join private.premier_weekly_seals s using (version)
  join private.premier_weekly_boards b using (version)
  where r.version = p_version and r.anchor_monday + (7 * b.slot) = p_day
$fn$;

revoke all on function private.guard_premier_weekly_board(), private.guard_premier_weekly_seal(),
  private.premier_weekly_board_for_day(text,date) from public, anon, authenticated, service_role;
grant execute on function private.premier_weekly_board_for_day(text,date) to service_role;

-- The normal publisher remains the only writer. Even a different service path
-- cannot insert a Premier board with a changed setup, game, or fallback.
create function private.enforce_certified_premier_weekly_setup()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare v_board private.premier_weekly_boards; v_setup private.daily_challenge_setups;
begin
  if new.schedule_version not in ('ufc-weekly-premier-v1','football-weekly-premier-v1','nba-weekly-premier-v1') then
    return new;
  end if;
  select * into v_board from private.premier_weekly_board_for_day(new.schedule_version,new.central_day);
  select * into v_setup from private.daily_challenge_setups where id = new.setup_id;
  if v_board.version is null or new.fallback_reason is not null
     or row(new.game_type,new.content_version,new.scoring_version)
       is distinct from row(v_board.game_type,v_board.content_version,v_board.scoring_version)
     or row(v_setup.game_type,v_setup.setup_key,v_setup.content_version,v_setup.scoring_version,
            v_setup.public_setup,v_setup.reveal_setup,v_setup.private_setup_evidence,v_setup.private_grading_evidence)
       is distinct from row(v_board.game_type,v_board.setup_key,v_board.content_version,v_board.scoring_version,
            v_board.public_setup,v_board.reveal_setup,v_board.private_setup_evidence,v_board.private_grading_evidence) then
    raise exception 'Premier Weekly publication differs from the sealed board';
  end if;
  return new;
end;
$fn$;
revoke all on function private.enforce_certified_premier_weekly_setup()
  from public, anon, authenticated, service_role;
create trigger enforce_certified_premier_weekly_setup before insert on private.daily_challenges
  for each row execute function private.enforce_certified_premier_weekly_setup();

-- Sole service materialization adapter. Answer-bearing JSON stays in SQL. No
-- write, payment, publish, or activation occurs by applying this migration.
create function public.publish_certified_premier_weekly_board(p_sport text, p_day date, p_version text, p_game text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_board private.premier_weekly_boards; v_today date := private.daily_challenge_central_day(now());
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Premier Weekly materialization requires service authorization';
  end if;
  if p_sport is null or p_sport not in ('ufc','football','nba')
     or p_day is null or p_day < v_today - 6 or p_day > v_today + 1
     or p_version is distinct from p_sport || '-weekly-premier-v1'
     or private.daily_challenge_schedule_for_day(p_day,p_sport) is distinct from p_version then
    raise exception 'Premier Weekly descriptor is not the canonical active or next opening';
  end if;
  select * into v_board from private.premier_weekly_board_for_day(p_version,p_day);
  if v_board.version is null or v_board.game_type is distinct from p_game then
    raise exception 'No sealed Premier Weekly board for this descriptor';
  end if;
  return public.publish_daily_challenge_setup(p_day,p_version,v_board.game_type,v_board.setup_key,
    v_board.content_version,v_board.scoring_version,v_board.public_setup,v_board.reveal_setup,
    v_board.private_setup_evidence,v_board.private_grading_evidence,null);
end;
$fn$;
revoke all on function public.publish_certified_premier_weekly_board(text,date,text,text)
  from public, anon, authenticated;
grant execute on function public.publish_certified_premier_weekly_board(text,date,text,text) to service_role;
notify pgrst, 'reload schema';
