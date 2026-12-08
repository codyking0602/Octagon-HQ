-- CFB no-game weeks: explicit empty game shortlist, owner-selected null game, null breakdown.
-- Preserve existing permissions, independent sport release and media gate.
CREATE OR REPLACE FUNCTION public.ingest_football_weekly_editorial_handoff(p_week_of date, p_sport text, p_candidates jsonb, p_player_id text, p_game_id text, p_actor_id text, p_source_sha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_package public.football_weekly_content_packages;
  v_kind text;
  v_array jsonb;
  v_item jsonb;
  v_player jsonb;
  v_game jsonb;
  v_choice jsonb;
  v_current jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Private editorial integration authorization required';
  end if;
  if p_week_of is null or extract(isodow from p_week_of) <> 2
     or p_sport not in ('cfb','nfl')
     or coalesce(p_source_sha,'') !~ '^[0-9a-f]{40}$'
     or coalesce(p_actor_id,'') !~ '^[0-9]{1,20}$' then
    raise exception 'Invalid signed editorial provenance, sport or Tuesday week';
  end if;
  if (p_player_id is null and p_game_id is not null) or
     (p_player_id is not null and p_game_id is null and not (p_sport='cfb' and p_week_of >= date '2026-12-08')) then
    raise exception 'Player and game choices must be supplied together';
  end if;
  if p_player_id is not null and p_actor_id <> '284170760' then
    raise exception 'A verified GitHub owner action is required to select';
  end if;
  if now() >= ((p_week_of + 7)::timestamp at time zone 'America/Chicago') then
    raise exception 'Football editorial week has closed';
  end if;
  if p_candidates is not null then
    if jsonb_typeof(p_candidates) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(p_candidates)) <> 2
       or not (p_candidates ? 'players' and p_candidates ? 'games') then
      raise exception 'Exactly two candidate arrays required';
    end if;
    foreach v_kind in array array['players','games'] loop
      v_array := p_candidates->v_kind;
      if jsonb_typeof(v_array) is distinct from 'array'
         or (jsonb_array_length(v_array) <> 5 and not (p_sport='cfb' and p_week_of >= date '2026-12-08' and v_kind='games' and jsonb_array_length(v_array)=0))
         or (select count(distinct value->>'id') from jsonb_array_elements(v_array)) <> jsonb_array_length(v_array) then
        raise exception 'Exactly five distinct Football % candidates required',v_kind;
      end if;
      for v_item in select value from jsonb_array_elements(v_array) loop
        if jsonb_typeof(v_item) is distinct from 'object'
           or coalesce(v_item->>'id','') !~ '^[a-z0-9][a-z0-9-]{0,79}$'
           or coalesce(trim(v_item->>'summary'),'') = '' then
          raise exception 'Invalid Football % candidate',v_kind;
        end if;
        if v_kind = 'players' then
          if coalesce(trim(v_item->>'name'),'') = ''
             or coalesce(trim(v_item->>'team'),'') = ''
             or coalesce(trim(v_item->>'position'),'') = '' then
            raise exception 'Incomplete Spotlight identity';
          end if;
        else
          if coalesce(trim(v_item->>'home_team'),'') = ''
             or coalesce(trim(v_item->>'away_team'),'') = ''
             or v_item->>'home_team' = v_item->>'away_team'
             or coalesce(trim(v_item->>'kickoff_at'),'') = '' then
            raise exception 'Incomplete matchup identity';
          end if;
          perform (v_item->>'kickoff_at')::timestamptz;
        end if;
      end loop;
    end loop;
  end if;

  -- Once armed, matching signed manifest replays are read-only. An edit or
  -- stale previously approved choice still fails closed; no mutation is possible.
  select * into v_package from public.football_weekly_content_packages
    where week_of = p_week_of for update;
  if found and v_package.production->p_sport->>'ready_at' is not null then
    if p_candidates is distinct from v_package.proposals->p_sport
      or p_player_id is distinct from v_package.choices->p_sport->'player'->>'id'
      or p_game_id is distinct from v_package.choices->p_sport->'game'->>'id'
      or p_actor_id <> '284170760' then
      raise exception 'Armed Football selection is immutable; only exact owner-signed replay permitted';
    end if;
    return to_jsonb(v_package) || jsonb_build_object(
      'release_at', v_package.week_of::timestamp at time zone 'America/Chicago');
  end if;

  insert into public.football_weekly_content_packages(week_of)
    values (p_week_of) on conflict (week_of) do nothing;
  select * into v_package from public.football_weekly_content_packages
    where week_of = p_week_of for update;
  if v_package.status not in ('draft','ready') then raise exception 'Football editorial package is locked'; end if;
  v_current := v_package.proposals->p_sport;
  if p_candidates is not null then
    if v_current is not null and v_current <> p_candidates then
      raise exception 'Existing Football shortlist differs: refusing destructive overwrite';
    end if;
    if v_current is null then
      update public.football_weekly_content_packages
      set proposals=proposals || jsonb_build_object(p_sport,p_candidates), updated_at=now()
      where week_of=p_week_of;
      v_current := p_candidates;
    end if;
  end if;
  if p_player_id is not null then
    if v_current is null then raise exception 'Cannot approve absent shortlist'; end if;
    select value into v_player from jsonb_array_elements(v_current->'players')
      where value->>'id'=p_player_id;
    select value into v_game from jsonb_array_elements(v_current->'games')
      where value->>'id'=p_game_id;
    if v_player is null or (v_game is null and not (p_sport='cfb' and p_week_of >= date '2026-12-08' and p_game_id is null and jsonb_array_length(v_current->'games')=0)) then
      raise exception 'Owner selection must match exact staged candidate IDs';
    end if;
    v_choice := v_package.choices->p_sport;
    if v_choice is not null then
      if v_choice->'player'->>'id' is distinct from p_player_id
         or v_choice->'game'->>'id' is distinct from p_game_id then
        raise exception 'Existing owner selection is immutable';
      end if;
    else
      update public.football_weekly_content_packages
      set choices=choices || jsonb_build_object(p_sport,
        jsonb_build_object('player',v_player,'game',v_game,
          'selected_at',now(),'selected_via','github-oidc-owner',
          'selected_by_github_id',p_actor_id,'source_sha',p_source_sha)),
          updated_at=now()
      where week_of=p_week_of;
    end if;
  end if;
  select * into v_package from public.football_weekly_content_packages where week_of=p_week_of;
  return to_jsonb(v_package) || jsonb_build_object(
    'release_at',v_package.week_of::timestamp at time zone 'America/Chicago');
end;
$function$;

CREATE OR REPLACE FUNCTION public.prepare_football_weekly_editorial(p_week_of date, p_sport text, p_spotlight jsonb, p_game jsonb, p_editorial jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_package public.football_weekly_content_packages;
  v_choice jsonb;
  v_stat jsonb;
  v_thing jsonb;
  v_section jsonb;
  v_player jsonb;
  v_key text;
  v_asset_prefix text;
  v_spotlight_only boolean;
begin
  if auth.role() is distinct from 'service_role'
     and (auth.uid() is null or not public.is_pick_control_owner(auth.uid())) then
    raise exception 'Football editorial owner access required';
  end if;
  if p_week_of is null or extract(isodow from p_week_of) <> 2 then
    raise exception 'Football weekly package must start Tuesday in America/Chicago';
  end if;
  if p_sport not in ('cfb','nfl') then raise exception 'Unsupported Football editorial sport'; end if;

  select * into v_package from public.football_weekly_content_packages
    where week_of = p_week_of for update;
  if not found or v_package.status <> 'draft' then
    raise exception 'Football weekly package is not an editable draft';
  end if;
  v_choice := v_package.choices->p_sport;
  if v_choice is null then raise exception 'Owner must select a player and matchup before production'; end if;
  v_spotlight_only := p_sport='cfb' and p_week_of >= date '2026-12-08' and v_choice->'game' = 'null'::jsonb and jsonb_array_length(v_package.proposals->p_sport->'games')=0;
  if jsonb_typeof(p_spotlight) is distinct from 'object'
     or (case when v_spotlight_only then p_game is not null else jsonb_typeof(p_game) is distinct from 'object' end)
     or jsonb_typeof(p_editorial) is distinct from 'object' then
    raise exception 'Football preparation requires spotlight, game and editorial objects';
  end if;

  -- Guard against incorrect player/team after selection. Four meaningful labeled stats required.
  if p_spotlight->>'name' is distinct from v_choice->'player'->>'name'
    or p_spotlight->>'team' is distinct from v_choice->'player'->>'team'
    or p_spotlight->>'position' is distinct from v_choice->'player'->>'position'
    or coalesce(trim(p_spotlight->>'result'),'') = ''
    or coalesce(trim(p_spotlight->>'measurements'),'') = ''
    or coalesce(p_spotlight->>'team_color','') !~ '^#[0-9a-fA-F]{6}$'
    or coalesce(p_spotlight->>'highlight_url','') !~ '^https://(www[.])?(youtube[.]com|youtu[.]be)/'
    or p_spotlight->>'photo_kind' not in ('action','portrait','manual')
    or coalesce(p_spotlight->>'photo_source','') not like 'https://%'
    or jsonb_typeof(p_spotlight->'stats') is distinct from 'array' then
    raise exception 'Featured Spotlight is incomplete or not the approved player';
  end if;
  if jsonb_array_length(p_spotlight->'stats') <> 4 then
    raise exception 'Featured Spotlight must have four verified labeled stats';
  end if;
  for v_stat in select value from jsonb_array_elements(p_spotlight->'stats') loop
    if jsonb_typeof(v_stat) <> 'object'
      or coalesce(trim(v_stat->>'value'),'') = ''
      or coalesce(trim(v_stat->>'label'),'') = '' then
      raise exception 'Featured Spotlight contains blank stats';
    end if;
  end loop;
  if (select count(distinct upper(trim(value->>'label')))
      from jsonb_array_elements(p_spotlight->'stats')) <> 4 then
    raise exception 'Featured Spotlight requires distinct stat categories';
  end if;

  v_asset_prefix := '/assets/football/weekly/' || p_week_of::text || '/' || p_sport || '/';
  if p_spotlight->>'photo_asset_path' is distinct from v_asset_prefix || 'spotlight.webp' then
    raise exception 'Spotlight must reference the canonical verified weekly image asset';
  end if;

  if v_spotlight_only then
    if p_editorial->'breakdown' is distinct from 'null'::jsonb
       or jsonb_typeof(p_editorial->'source_urls') is distinct from 'array'
       or (select count(distinct value) from jsonb_array_elements(p_editorial->'source_urls')) < 2
       or exists (select 1 from jsonb_array_elements(p_editorial->'source_urls') s where jsonb_typeof(s.value) <> 'string' or (s.value#>>'{}') not like 'https://%') then
      raise exception 'Spotlight-only requires verified sources and no GOTW breakdown';
    end if;
  else
  -- Match the EXACT selected contest, not a similarly named opponent/date.
  if p_game->>'home_team' is distinct from v_choice->'game'->>'home_team'
    or p_game->>'away_team' is distinct from v_choice->'game'->>'away_team'
    or (p_game->>'kickoff_at')::timestamptz
      is distinct from (v_choice->'game'->>'kickoff_at')::timestamptz then
    raise exception 'Selected GOTW teams or kickoff do not match';
  end if;
  -- Owner-supplied headers use a separate versioned asset path, not this
  -- automated editorial preparation. Never generate a replacement header.
  if p_week_of >= date '2026-10-27' and
      (p_game ? 'header_asset_path' or p_game ? 'header_photo_sources'
       or p_game ? 'header_storage_path') then
    raise exception 'New GOTW header is supplied exclusively by the owner';
  end if;

  -- Keep old publisher-source checks for historical weeks; new weeks accept no generated headers.
  if p_week_of < date '2026-10-27' then
    if p_game->>'header_asset_path' is distinct from v_asset_prefix || 'game-header.webp'
      or jsonb_typeof(p_game->'header_photo_sources') is distinct from 'array'
      or jsonb_array_length(p_game->'header_photo_sources') <> 1 then
      raise exception 'Legacy matchup artwork is invalid';
    end if;
    for v_stat in select value from jsonb_array_elements(p_game->'header_photo_sources') loop
      if jsonb_typeof(v_stat) <> 'string'
        or (v_stat#>>'{}') !~ '^https://(www[.])?seatgeekimages[.]com/matchup/[^?#]+[.](jpg|jpeg|png|webp)([?][^#]*)?$' then
        raise exception 'Legacy matchup publisher is unapproved';
      end if;
    end loop;
  end if;

  if p_week_of >= date '2026-10-27' then
    v_section := p_editorial->'breakdown';
  if jsonb_typeof(v_section) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(v_section)) <> 3
    or not (v_section ? 'setup' and v_section ? 'things' and v_section ? 'bottom_line')
    or jsonb_typeof(v_section->'setup') is distinct from 'array'
    or jsonb_typeof(v_section->'things') is distinct from 'array'
    or jsonb_typeof(v_section->'bottom_line') is distinct from 'string'
    or jsonb_array_length(v_section->'setup') <> 1
    or jsonb_array_length(v_section->'things') <> 3
    or length(trim(v_section->>'bottom_line')) < 40 then
    raise exception 'GOTW requires Setup, 3 Things That Matter, and Bottom Line';
  end if;
  for v_thing in select value from jsonb_array_elements(v_section->'setup') loop
    if jsonb_typeof(v_thing) <> 'string' or length(trim(v_thing#>>'{}')) < 40 then
      raise exception 'GOTW Setup missing researched copy';
    end if;
  end loop;
  for v_thing in select value from jsonb_array_elements(v_section->'things') loop
    if jsonb_typeof(v_thing) is distinct from 'object'
      or (select count(*) from jsonb_object_keys(v_thing)) <> 2
      or coalesce(trim(v_thing->>'title'),'') = ''
      or length(trim(coalesce(v_thing->>'body',''))) < 35 then
      raise exception 'GOTW Thing That Matters is incomplete';
    end if;
  end loop;
  if jsonb_typeof(p_editorial->'source_urls') is distinct from 'array'
    or jsonb_array_length(p_editorial->'source_urls') < 2 then
    raise exception 'Verified GOTW sources required';
  end if;
  for v_thing in select value from jsonb_array_elements(p_editorial->'source_urls') loop
    if jsonb_typeof(v_thing) <> 'string' or (v_thing#>>'{}') not like 'https://%' then
      raise exception 'Unverified GOTW source URL';
    end if;
  end loop;
  else
  v_section := p_editorial->'breakdown';
  if jsonb_typeof(v_section) is distinct from 'object'
    or jsonb_typeof(v_section->'setup') is distinct from 'array'
    or jsonb_typeof(v_section->'things') is distinct from 'array'
    or jsonb_typeof(v_section->'paths_to_win') is distinct from 'array'
    or jsonb_typeof(v_section->'players_to_watch') is distinct from 'array'
    or jsonb_typeof(v_section->'unit_edges') is distinct from 'array'
    or jsonb_typeof(p_editorial->'source_urls') is distinct from 'array' then
    raise exception 'Full HQ matchup editorial is required';
  end if;
  if jsonb_array_length(v_section->'setup') <> 2
    or jsonb_array_length(v_section->'things') <> 3
    or jsonb_array_length(v_section->'paths_to_win') <> 2
    or jsonb_array_length(v_section->'players_to_watch') <> 2
    or jsonb_array_length(v_section->'unit_edges') <> 2
    or jsonb_array_length(p_editorial->'source_urls') < 2 then
    raise exception 'Editorial must include 2 setup, 3 battles, 2 win paths, 6 players, 2 edges, 2 sources';
  end if;
  for v_thing in select value from jsonb_array_elements(v_section->'setup') loop
    if jsonb_typeof(v_thing) <> 'string' or length(trim(v_thing#>>'{}')) < 40 then
      raise exception 'Matchup setup paragraph incomplete';
    end if;
  end loop;
  for v_thing in select value from jsonb_array_elements(v_section->'things') loop
    if coalesce(trim(v_thing->>'title'),'') = ''
      or length(trim(coalesce(v_thing->>'body',''))) < 35
      or coalesce(trim(v_thing->>'edge'),'') = '' then
      raise exception 'Missing deciding-matchup title, explanation or edge';
    end if;
  end loop;
  for v_thing in select value from jsonb_array_elements(v_section->'paths_to_win') loop
    if coalesce(trim(v_thing->>'team'),'') = ''
      or length(trim(coalesce(v_thing->>'body',''))) < 35 then
      raise exception 'Missing team win path';
    end if;
  end loop;
  for v_thing in select value from jsonb_array_elements(v_section->'players_to_watch') loop
    if coalesce(trim(v_thing->>'team'),'') = ''
      or jsonb_typeof(v_thing->'players') is distinct from 'array' then
      raise exception 'Missing team players';
    end if;
    if jsonb_array_length(v_thing->'players') <> 3 then
      raise exception 'Each team must have exactly three featured players';
    end if;
    for v_player in select value from jsonb_array_elements(v_thing->'players') loop
      if coalesce(trim(v_player->>'name'),'') = ''
        or coalesce(trim(v_player->>'position'),'') = ''
        or coalesce(trim(v_player->>'body'),'') = '' then
        raise exception 'Incomplete matchup player identity or role';
      end if;
    end loop;
  end loop;
  for v_thing in select value from jsonb_array_elements(v_section->'unit_edges') loop
    if coalesce(trim(v_thing->>'title'),'') = ''
      or coalesce(trim(v_thing->>'edge'),'') = ''
      or length(trim(coalesce(v_thing->>'body',''))) < 35 then
      raise exception 'Missing unit-vs-unit HQ edge';
    end if;
  end loop;
  for v_thing in select value from jsonb_array_elements(p_editorial->'source_urls') loop
    if jsonb_typeof(v_thing) <> 'string' or (v_thing#>>'{}') not like 'https://%' then
      raise exception 'Verified editorial sources need secure URLs';
    end if;
  end loop;

  end if;

  end if; -- full matchup validation

  -- Production references stay drafts; later Phase 4 separately verifies live URLs
  -- and atomically transitions the whole completed package at the intended midnight.
  update public.football_weekly_content_packages p
  set cfb_spotlight = case when p_sport='cfb' then p_spotlight else p.cfb_spotlight end,
      nfl_spotlight = case when p_sport='nfl' then p_spotlight else p.nfl_spotlight end,
      cfb_game_of_week = case when p_sport='cfb' then p_game else p.cfb_game_of_week end,
      nfl_game_of_week = case when p_sport='nfl' then p_game else p.nfl_game_of_week end,
      production = p.production || jsonb_build_object(p_sport,
        p_editorial || jsonb_build_object('prepared_at',now(), 'player_id',v_choice->'player'->>'id',
        'game_id',v_choice->'game'->>'id')),
      updated_at = now()
  where p.week_of=p_week_of and p.status='draft'
  returning p.* into v_package;
  if not found then raise exception 'Editorial package was modified during preparation'; end if;
  return to_jsonb(v_package) || jsonb_build_object(
    'release_at',v_package.week_of::timestamp at time zone 'America/Chicago');
end;
$function$;

CREATE OR REPLACE FUNCTION public.arm_football_weekly_editorial(p_week_of date, p_sport text, p_verified_assets jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_package public.football_weekly_content_packages;
  v_spotlight jsonb;
  v_game jsonb;
  v_editorial jsonb;
  v_receipt jsonb;
  v_prefix text;
  v_other text;
  v_ready timestamptz;
  v_spotlight_only boolean;
begin
  -- Verify the deployed Spotlight portrait independently. The owner-supplied
  -- GOTW header is optional and may arrive after the content is published.
  if auth.role() is distinct from 'service_role'
     and (auth.uid() is null or not public.is_pick_control_owner(auth.uid())) then
    raise exception 'Football editorial owner access required';
  end if;
  if p_week_of is null or extract(isodow from p_week_of) <> 2
    or p_sport not in ('cfb','nfl') then
    raise exception 'Invalid Tuesday editorial week or sport';
  end if;

  select * into v_package from public.football_weekly_content_packages p
    where p.week_of=p_week_of for update;
  if not found or v_package.status not in ('draft','ready')
     or now() >= ((v_package.week_of + 7)::timestamp at time zone 'America/Chicago') then
    raise exception 'Football package must be armed during its editorial week';
  end if;
  if v_package.production->p_sport->>'ready_at' is not null then
    raise exception 'Sport already armed for this Football week';
  end if;

  v_spotlight := case when p_sport='cfb' then v_package.cfb_spotlight else v_package.nfl_spotlight end;
  v_game := case when p_sport='cfb' then v_package.cfb_game_of_week else v_package.nfl_game_of_week end;
  v_editorial := v_package.production->p_sport;
  v_receipt := v_package.choices->p_sport;
  v_prefix := '/assets/football/weekly/' || p_week_of::text || '/' || p_sport || '/';
  v_other := case when p_sport='cfb' then 'nfl' else 'cfb' end;

  v_spotlight_only := p_sport='cfb' and p_week_of >= date '2026-12-08' and v_receipt->'game' = 'null'::jsonb and jsonb_array_length(v_package.proposals->p_sport->'games')=0;
  if v_receipt is null or v_spotlight is null or v_editorial is null
     or (case when v_spotlight_only then v_game is not null or v_editorial->'breakdown' is distinct from 'null'::jsonb else v_game is null or jsonb_typeof(v_editorial->'breakdown') is distinct from 'object' end)
     or v_spotlight->>'name' is distinct from v_receipt->'player'->>'name'
     or v_spotlight->>'team' is distinct from v_receipt->'player'->>'team'
     or v_spotlight->>'position' is distinct from v_receipt->'player'->>'position'
     or v_game->>'home_team' is distinct from v_receipt->'game'->>'home_team'
     or v_game->>'away_team' is distinct from v_receipt->'game'->>'away_team'
     or (v_game->>'kickoff_at')::timestamptz
          is distinct from (v_receipt->'game'->>'kickoff_at')::timestamptz
     or v_editorial->>'player_id' is distinct from v_receipt->'player'->>'id'
     or v_editorial->>'game_id' is distinct from v_receipt->'game'->>'id'
     or v_spotlight->>'photo_asset_path' is distinct from v_prefix || 'spotlight.webp'
     or jsonb_typeof(v_spotlight->'stats') is distinct from 'array'
     or jsonb_array_length(v_spotlight->'stats') <> 4
     or jsonb_typeof(v_editorial->'source_urls') is distinct from 'array'
     or jsonb_array_length(v_editorial->'source_urls') < 2 then
    raise exception 'Selected Football content is incomplete or mismatched';
  end if;

  if p_verified_assets is null or jsonb_typeof(p_verified_assets) <> 'object'
     or p_verified_assets->>'spotlight_url'
          is distinct from 'https://octagon.hq-app.workers.dev' || v_prefix || 'spotlight.webp'
     or coalesce(p_verified_assets->>'deployed_sha','') !~ '^[0-9a-f]{40}$' then
    raise exception 'Exact deployed Football image URLs and commit SHA are required';
  end if;
  -- Older published packages retain their original verified SeatGeek art contract.
  -- The owner-only/no-substitute rule is exclusive to October 27 and later.
  if p_week_of < date '2026-10-27' and
    (v_game->>'header_asset_path' is distinct from v_prefix || 'game-header.webp'
      or p_verified_assets->>'header_url' is distinct from
        'https://octagon.hq-app.workers.dev' || v_prefix || 'game-header.webp') then
    raise exception 'Legacy header verification is required for historical packages';
  end if;
  -- Verify only the Spotlight image for new weeks; the user's header is optional.
  v_ready := now();
  update public.football_weekly_content_packages p
  set production = jsonb_set(p.production, array[p_sport],
        v_editorial || jsonb_build_object('ready_at',v_ready,
          'armed_by',auth.uid(),'media_verification',p_verified_assets), true),
      status = case when p.production->v_other->>'ready_at' is not null then 'ready' else 'draft' end,
      approved_at = coalesce(p.approved_at,v_ready),
      ready_at = case when p.production->v_other->>'ready_at' is not null then v_ready else p.ready_at end,
      updated_at = v_ready
  where p.week_of=p_week_of returning p.* into v_package;

  return to_jsonb(v_package) || jsonb_build_object(
    'release_at',(v_package.week_of::timestamp + interval '6 hours') at time zone 'America/Chicago');
end;
$function$;

CREATE OR REPLACE FUNCTION public.live_football_weekly_editorial_at(p_as_of timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select jsonb_build_object(
  'cfb', (
    select jsonb_build_object(
      'week_of',p.week_of,
      'release_at',(p.week_of::timestamp + interval '6 hours') at time zone 'America/Chicago',
      'spotlight',p.cfb_spotlight,
      'game',p.cfb_game_of_week,
      'breakdown',p.production->'cfb'->'breakdown')
    from public.football_weekly_content_packages p
    where p.production->'cfb'->>'ready_at' is not null
      and (p.production->'cfb'->>'ready_at')::timestamptz <= p_as_of
      and p.cfb_spotlight is not null and (p.cfb_game_of_week is not null or
        (p.week_of >= date '2026-12-08' and p.choices->'cfb'->'game' = 'null'::jsonb
         and p.production->'cfb'->'breakdown' = 'null'::jsonb
         and p.production->'cfb'->'game_id' = 'null'::jsonb))
      and ((p.week_of::timestamp + interval '6 hours') at time zone 'America/Chicago') <= p_as_of
    order by p.week_of desc limit 1
  ),
  'nfl', (
    select jsonb_build_object(
      'week_of',p.week_of,
      'release_at',(p.week_of::timestamp + interval '6 hours') at time zone 'America/Chicago',
      'spotlight',p.nfl_spotlight,
      'game',p.nfl_game_of_week,
      'breakdown',p.production->'nfl'->'breakdown')
    from public.football_weekly_content_packages p
    where p.production->'nfl'->>'ready_at' is not null
      and (p.production->'nfl'->>'ready_at')::timestamptz <= p_as_of
      and p.nfl_spotlight is not null and p.nfl_game_of_week is not null
      and ((p.week_of::timestamp + interval '6 hours') at time zone 'America/Chicago') <= p_as_of
    order by p.week_of desc limit 1
  )
);
$function$;

CREATE OR REPLACE FUNCTION public.stage_football_weekly_editorial_candidates(p_week_of date, p_sport text, p_candidates jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_item jsonb;
  v_saved public.football_weekly_content_packages;
  v_kind text;
  v_arr jsonb;
begin
  if auth.uid() is null or not public.is_pick_control_owner(auth.uid()) then
    raise exception 'Football editorial owner access required';
  end if;
  if p_week_of is null or extract(isodow from p_week_of) <> 2 then
    raise exception 'Football editorial week must begin Tuesday in America/Chicago';
  end if;
  if p_sport not in ('cfb','nfl') then raise exception 'Unsupported editorial sport'; end if;
  if p_candidates is null or jsonb_typeof(p_candidates) <> 'object'
    or (select count(*) from jsonb_object_keys(p_candidates)) <> 2
    or not p_candidates ? 'players' or not p_candidates ? 'games' then
    raise exception 'Editorial candidates require players and games only';
  end if;

  for v_kind in select unnest(array['players','games']) loop
    v_arr := p_candidates->v_kind;
    if jsonb_typeof(v_arr) is distinct from 'array' or (jsonb_array_length(v_arr) <> 5 and not (p_sport='cfb' and p_week_of >= date '2026-12-08' and v_kind='games' and jsonb_array_length(v_arr)=0)) then
      raise exception 'Football editorial % shortlist must contain five candidates',v_kind;
    end if;
    if (select count(distinct candidate->>'id') from jsonb_array_elements(v_arr) candidate) <> jsonb_array_length(v_arr) then
      raise exception 'Football editorial % candidate IDs must be unique',v_kind;
    end if;
    for v_item in select value from jsonb_array_elements(v_arr) loop
      if jsonb_typeof(v_item) <> 'object'
        or coalesce(v_item->>'id','') !~ '^[a-z0-9][a-z0-9-]{0,79}$'
        or coalesce(trim(v_item->>'summary'),'') = '' then
        raise exception 'Invalid Football editorial % candidate',v_kind;
      end if;
      if v_kind = 'players' then
        if coalesce(trim(v_item->>'name'),'') = ''
          or coalesce(trim(v_item->>'team'),'') = ''
          or coalesce(trim(v_item->>'position'),'') = '' then
          raise exception 'Player shortlist candidate requires name, team and position';
        end if;
      else
        if coalesce(trim(v_item->>'home_team'),'') = ''
          or coalesce(trim(v_item->>'away_team'),'') = ''
          or v_item->>'home_team' = v_item->>'away_team'
          or coalesce(trim(v_item->>'kickoff_at'),'') = '' then
          raise exception 'Game shortlist requires distinct opponents and kickoff';
        end if;
        perform (v_item->>'kickoff_at')::timestamptz;
      end if;
    end loop;
  end loop;

  insert into public.football_weekly_content_packages (week_of)
    values (p_week_of) on conflict (week_of) do nothing;
  update public.football_weekly_content_packages p
    set proposals = p.proposals || jsonb_build_object(p_sport,p_candidates),
        updated_at = now()
  where p.week_of = p_week_of
    and p.status = 'draft'
    and not (p.choices ? p_sport)
  returning p.* into v_saved;
  if not found then raise exception 'Football shortlist is locked after a choice or publication'; end if;

  return to_jsonb(v_saved) || jsonb_build_object(
    'release_at', v_saved.week_of::timestamp at time zone 'America/Chicago'
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.select_football_weekly_editorial_choices(p_week_of date, p_sport text, p_player_id text, p_game_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_package public.football_weekly_content_packages;
  v_player jsonb;
  v_game jsonb;
  v_receipt jsonb;
begin
  if auth.uid() is null or not public.is_pick_control_owner(auth.uid()) then
    raise exception 'Football editorial owner access required';
  end if;
  if p_week_of is null or extract(isodow from p_week_of) <> 2 then
    raise exception 'Football editorial week must begin Tuesday in America/Chicago';
  end if;
  if p_sport not in ('cfb','nfl') then raise exception 'Unsupported editorial sport'; end if;

  select * into v_package
  from public.football_weekly_content_packages p
  where p.week_of = p_week_of for update;
  if not found or v_package.status <> 'draft' then
    raise exception 'Football editorial package is not an editable draft';
  end if;
  if v_package.proposals->p_sport is null then
    raise exception 'No researched Football candidates staged for this sport';
  end if;

  select value into v_player
  from jsonb_array_elements(v_package.proposals->p_sport->'players')
  where value->>'id' = p_player_id;
  select value into v_game
  from jsonb_array_elements(v_package.proposals->p_sport->'games')
  where value->>'id' = p_game_id;
  if v_player is null or (v_game is null and not (p_sport='cfb' and p_week_of >= date '2026-12-08' and p_game_id is null and jsonb_array_length(v_package.proposals->p_sport->'games')=0)) then
    raise exception 'The selected Football player or game is not in the current shortlist';
  end if;

  v_receipt := jsonb_build_object(
    'player',v_player,'game',v_game,
    'selected_at',now(),'selected_by',auth.uid()
  );
  update public.football_weekly_content_packages p
  set choices = v_package.choices || jsonb_build_object(p_sport,v_receipt),
      updated_at = now()
  where p.week_of = p_week_of
  returning p.* into v_package;

  return to_jsonb(v_package) || jsonb_build_object(
    'release_at', v_package.week_of::timestamp at time zone 'America/Chicago'
  );
end;
$function$;

notify pgrst, 'reload schema';
