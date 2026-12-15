-- Permit only an explicit owner-signed, pre-release NFL GOTW replacement.
-- The existing draft preparation and media arming RPCs still perform validation.
-- The intermediate reset and re-arm are in a single database transaction.
create or replace function public.guard_armed_football_editorial()
returns trigger language plpgsql set search_path to '' as $function$
declare v_sport text;
begin
  foreach v_sport in array array['cfb','nfl'] loop
    if old.production->v_sport->>'ready_at' is not null then
      if v_sport='nfl'
        and current_user='postgres' and auth.role()='service_role'
        and now() < ((old.week_of::timestamp + interval '6 hours') at time zone 'America/Chicago')
        and old.production->'nfl'->>'published_at' is null
        and old.production->'nfl'->'gotw_correction' is null
        and new.status='draft'
        and new.nfl_spotlight is not distinct from old.nfl_spotlight
        and new.nfl_game_of_week is not distinct from old.nfl_game_of_week
        and new.choices->'nfl'->'previous_choice' = old.choices->'nfl'
        and new.choices->'nfl'->'player' = old.choices->'nfl'->'player'
        and new.choices->'nfl'->'game' is distinct from old.choices->'nfl'->'game'
        and new.proposals->'nfl'->'players' = old.proposals->'nfl'->'players'
        and new.production->'nfl' = jsonb_build_object('gotw_correction_reset',
          new.choices->'nfl'->>'source_sha')
        and coalesce(new.choices->'nfl'->>'source_sha','') ~ '^[0-9a-f]{40}$'
        and new.choices->'nfl'->>'selected_by_github_id'='284170760'
        and new.choices->'nfl'->>'selected_via'='github-oidc-owner'
      then
        -- Only the private correction RPC constructs this atomic transition.
        -- Ordinary preparation and direct client updates cannot satisfy it.
        continue;
      end if;
      if (case when v_sport='cfb' then new.cfb_spotlight else new.nfl_spotlight end)
           is distinct from (case when v_sport='cfb' then old.cfb_spotlight else old.nfl_spotlight end)
        or (case when v_sport='cfb' then new.cfb_game_of_week else new.nfl_game_of_week end)
           is distinct from (case when v_sport='cfb' then old.cfb_game_of_week else old.nfl_game_of_week end)
        or new.choices->v_sport is distinct from old.choices->v_sport
        or new.proposals->v_sport is distinct from old.proposals->v_sport
        or ((new.production->v_sport) - 'published_at') is distinct from
           ((old.production->v_sport) - 'published_at') then
        raise exception 'Armed Football editorial % is immutable',v_sport;
      end if;
    end if;
  end loop;
  return new;
end;
$function$;

create or replace function public.correct_armed_nfl_gotw(
  p_week_of date, p_candidates jsonb, p_player_id text, p_game_id text,
  p_spotlight jsonb, p_game jsonb, p_editorial jsonb,
  p_actor_id text, p_source_sha text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_row public.football_weekly_content_packages;
  v_previous jsonb;
  v_prod jsonb;
  v_marker jsonb;
  v_game jsonb;
  v_games jsonb;
  v_old_id text;
  v_choice jsonb;
  v_prepared jsonb;
  v_kickoff timestamptz;
begin
  if auth.role() is distinct from 'service_role' or p_actor_id is distinct from '284170760'
    or coalesce(p_source_sha,'') !~ '^[0-9a-f]{40}$'
    or p_week_of is null or extract(isodow from p_week_of) <> 2
    or p_week_of < date '2026-12-15'
    or now() >= ((p_week_of+7)::timestamp at time zone 'America/Chicago') then
    raise exception 'Verified GitHub owner correction required for current NFL editorial';
  end if;
  v_marker := p_editorial->'gotw_correction';
  if jsonb_typeof(v_marker) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(v_marker)) <> 2
    or not (v_marker ? 'previous_game_id' and v_marker ? 'reason')
    or coalesce(v_marker->>'previous_game_id','') !~ '^[a-z0-9][a-z0-9-]{0,79}$'
    or length(trim(coalesce(v_marker->>'reason',''))) < 20 then
    raise exception 'Explicit expected prior matchup and correction reason required';
  end if;
  select * into v_row from public.football_weekly_content_packages
    where week_of=p_week_of for update;
  if not found then raise exception 'Canonical NFL package missing'; end if;
  v_previous := v_row.choices->'nfl';
  v_prod := v_row.production->'nfl';
  v_old_id := v_previous->'game'->>'id';
  if v_prod->'gotw_correction' is not null then
    -- Recovery of the exact already-corrected manifest is read-only.
    if v_prod->'gotw_correction' = v_marker
      and v_row.proposals->'nfl' = p_candidates
      and v_previous->'player'->>'id'=p_player_id and v_old_id=p_game_id
      and v_row.nfl_spotlight = p_spotlight and v_row.nfl_game_of_week = p_game
      and v_prod->'source_urls'=p_editorial->'source_urls'
      and v_prod->'breakdown'=p_editorial->'breakdown' then
      return to_jsonb(v_row);
    end if;
    raise exception 'Existing NFL correction is immutable';
  end if;
  if now() >= ((p_week_of::timestamp + interval '6 hours') at time zone 'America/Chicago')
    or v_row.status not in ('draft','ready') or v_prod->>'ready_at' is null
    or v_prod->>'published_at' is not null
    or v_old_id is distinct from v_marker->>'previous_game_id'
    or p_game_id is null or p_game_id=v_old_id
    or p_player_id is distinct from v_previous->'player'->>'id'
    or p_spotlight is distinct from v_row.nfl_spotlight then
    raise exception 'Correction must replace only the expected armed pre-release NFL matchup';
  end if;
  if jsonb_typeof(p_candidates) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_candidates)) <> 2
    or p_candidates->'players' is distinct from v_row.proposals->'nfl'->'players'
    or jsonb_typeof(p_candidates->'games') is distinct from 'array'
    or jsonb_array_length(p_candidates->'games') <> 5
    or (select count(distinct value->>'id') from jsonb_array_elements(p_candidates->'games')) <> 5
    or coalesce(p_game_id,'') !~ '^[a-z0-9][a-z0-9-]{0,79}$'
    or exists(select 1 from jsonb_array_elements(v_row.proposals->'nfl'->'games') where value->>'id'=p_game_id) then
    raise exception 'Correction must retain the five players and replace one matchup';
  end if;
  select value into v_game from jsonb_array_elements(p_candidates->'games') where value->>'id'=p_game_id;
  if v_game is null or jsonb_typeof(v_game) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(v_game)) <> 5
    or coalesce(trim(v_game->>'away_team'),'')='' or coalesce(trim(v_game->>'home_team'),'')=''
    or v_game->>'away_team'=v_game->>'home_team'
    or coalesce(v_game->>'summary','') !~ 'https://[^[:space:]]+'
    or coalesce(v_game->>'kickoff_at','') !~ '(Z|[+-][0-9]{2}:[0-9]{2})$' then
    raise exception 'Replacement matchup identity, source and offset-aware kickoff required';
  end if;
  v_kickoff := (v_game->>'kickoff_at')::timestamptz;
  if v_kickoff < (p_week_of::timestamp at time zone 'America/Chicago')
    or v_kickoff >= ((p_week_of+7)::timestamp at time zone 'America/Chicago')
    or v_kickoff <= now() then raise exception 'Replacement matchup must be upcoming in the editorial week'; end if;
  select jsonb_agg(case when value->>'id'=v_old_id then v_game else value end order by ordinality)
    into v_games from jsonb_array_elements(v_row.proposals->'nfl'->'games') with ordinality;
  if v_games is distinct from p_candidates->'games' then
    raise exception 'Only the previous selected matchup may be replaced; other candidates are immutable';
  end if;
  if jsonb_typeof(p_game) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_game)) <> 5
    or p_game->>'away_team' is distinct from v_game->>'away_team'
    or p_game->>'home_team' is distinct from v_game->>'home_team'
    or (p_game->>'kickoff_at')::timestamptz is distinct from v_kickoff
    or coalesce(p_game->>'away_record','') !~ '^[0-9]{1,2}-[0-9]{1,2}(-[0-9]{1,2})?$'
    or coalesce(p_game->>'home_record','') !~ '^[0-9]{1,2}-[0-9]{1,2}(-[0-9]{1,2})?$'
    or jsonb_typeof(p_editorial->'source_urls') is distinct from 'array'
    or (select count(distinct value) from jsonb_array_elements(p_editorial->'source_urls')) < 2 then
    raise exception 'Verified replacement matchup records and sources required';
  end if;
  -- Preserve the original signed receipt, prepared game, and editorial in the audit.
  v_choice := v_previous || jsonb_build_object('game',v_game,
    'selected_at',now(),'source_sha',p_source_sha,'selected_via','github-oidc-owner',
    'selected_by_github_id',p_actor_id,'previous_choice',v_previous,
    'previous_game_of_week',v_row.nfl_game_of_week,
    'previous_game_editorial',v_prod,
    'correction_reason',v_marker->>'reason');
  update public.football_weekly_content_packages
    set proposals=jsonb_set(proposals,array['nfl'],p_candidates),
        choices=jsonb_set(choices,array['nfl'],v_choice),
        production=jsonb_set(production,array['nfl'],jsonb_build_object('gotw_correction_reset',p_source_sha)),
        status='draft',ready_at=null,updated_at=now()
    where week_of=p_week_of;
  -- Any failure rolls back the entire reset, preserving the previous approved game.
  v_prepared := public.prepare_football_weekly_editorial(p_week_of,'nfl',p_spotlight,p_game,p_editorial);
  if v_prepared->'production'->'nfl'->>'prepared_at' is null then
    raise exception 'Corrected preparation readback failed';
  end if;
  -- The Spotlight is byte-for-byte unchanged. Reuse its existing verified media
  -- receipt through the same arming RPC, never invent readiness or alter release time.
  return public.arm_football_weekly_editorial(p_week_of,'nfl',v_prod->'media_verification');
end;
$function$;
revoke all on function public.correct_armed_nfl_gotw(date,jsonb,text,text,jsonb,jsonb,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.correct_armed_nfl_gotw(date,jsonb,text,text,jsonb,jsonb,jsonb,text,text) to service_role;
