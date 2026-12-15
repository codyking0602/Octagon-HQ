-- Append-only season receipts. The authenticated sport RPC remains the only
-- board reader. No archive data is copied into the next year's field.
create table private.ufc_picks_finals (
  season integer primary key,
  finalized_at timestamptz not null default now(),
  board jsonb not null,
  archive jsonb not null,
  rules jsonb not null
);
alter table private.ufc_picks_finals enable row level security;
revoke all on private.ufc_picks_finals from public, anon, authenticated, service_role;

create function private.ufc_placement(p_rank integer) returns integer
language sql immutable set search_path = '' as $$
  select case when p_rank is null then 50
    when p_rank between 1 and 10 then (array[100,90,82,76,71,67,64,61,59,57])[p_rank]
    else greatest(51,67-p_rank) end
$$;

-- Keep event ties and the score/accuracy inputs from the existing RPC.
-- Also supports replay up to a cutoff without rereading or mutating picks.
create function private.ufc_score_board(p_board jsonb, p_skip_latest integer default 0)
returns jsonb language sql immutable set search_path = '' as $$
  with cards as (
    select member, card, (card->>'played')::boolean played,
      private.ufc_placement(case when (card->>'played')::boolean then (card->>'rank')::integer end) points
    from jsonb_array_elements(p_board->'entries') member
    cross join lateral jsonb_array_elements(member->'event_results') with ordinality t(card,n)
    where n > p_skip_latest
  ), marked as (
    select *, row_number() over(partition by member->>'profile_id'
      order by points,card->>'date',card->>'event_id') <=
      least(2,count(*) over(partition by member->>'profile_id')-1) dropped
    from cards
  ), totals as (
    select member - 'event_results' base, sum(points) filter(where not dropped) score,
      count(*) filter(where played) entered,
      count(*) filter(where played and (card->>'rank')::int=1) wins,
      count(*) filter(where played and (card->>'rank')::int<=3) podiums,
      sum((card->>'correct')::numeric) / nullif(sum((card->>'decided')::numeric),0) accuracy,
      jsonb_agg(card || jsonb_build_object('points',points,'dropped',dropped,
        'rank',case when played then card->'rank' end)
        order by card->>'date' desc,card->>'event_id' desc) results
    from marked group by member - 'event_results'
    having bool_or(played)
  ), ranked as (
    select *, rank() over(order by score desc,wins desc,podiums desc,accuracy desc nulls last) place
    from totals
  )
  select coalesce(jsonb_agg(base || jsonb_build_object(
    'rank',place,'picks_rank',place,'rating',score,'picks_rating',score,'picks_played',entered,
    'wins',wins,'podiums',podiums,'accuracy',accuracy,'event_results',results)
    order by place,base->>'display_name',base->>'profile_id'),'[]') from ranked
$$;

create function private.ufc_viewer_board(p_board jsonb, p_viewer uuid)
returns jsonb language sql immutable set search_path = '' as $$
  select p_board || jsonb_build_object('entries',coalesce(jsonb_agg(item order by n),'[]'),
    'field_size',count(*),'own',(jsonb_agg(item) filter(where item->>'profile_id'=p_viewer::text))->0)
  from (
    select e || jsonb_build_object('is_current_user',e->>'profile_id'=p_viewer::text) item,n
    from jsonb_array_elements(p_board->'entries') with ordinality t(e,n)
  ) entries
$$;
revoke all on function private.ufc_placement(integer),private.ufc_score_board(jsonb,integer),
  private.ufc_viewer_board(jsonb,uuid) from public,anon,authenticated;

-- Extend the existing calculation in place, retaining the 2026 and Football
-- paths, anti-test cohort, event score, bonus and competition rank verbatim.
do $migration$
declare
  src text := pg_get_functiondef('public.get_sport_championship(text,integer)'::regprocedure);
begin
  if strpos(src,'  v_pick_sport :=')=0 or strpos(src,'  return v_result;')=0
    or strpos(src,'''raw_score'',ps.scored_points')=0 then
    raise exception 'Unexpected Championship projection';
  end if;
  src := replace(src,'  v_pick_sport :=',$body$
  if p_sport='ufc' then
    select board into v_result from private.ufc_picks_finals where season=p_season;
    if found then return private.ufc_viewer_board(v_result,v_viewer); end if;
  end if;
  v_pick_sport :=$body$);
  src := replace(src,$old$'raw_score',ps.scored_points
            ) as item$old$,$body$'raw_score',ps.scored_points
            ) || case when p_sport='ufc' then jsonb_build_object(
              'event_id',ev.event_id,'correct',coalesce(ps.correct,0),
              'decided',(select count(*) from public.profile_event_picks p
                join public.pick_bouts b using(event_id,bout_id)
                where p.profile_id=standing.profile_id and p.event_id=ev.event_id
                and b.included_in_picks and b.result_status in ('red_win','blue_win'))
            ) else '{}'::jsonb end as item$body$);
  -- A void-only entry cannot earn placement points in the new seasons.
  if strpos(src,'join field member on member.profile_id = pick.profile_id')=0 then
    raise exception 'Unexpected Picks entrants';
  end if;
  src := replace(src,'join field member on member.profile_id = pick.profile_id',$body$join field member on member.profile_id = pick.profile_id
    where p_sport <> 'ufc' or p_season < 2027 or exists (
      select 1 from public.pick_bouts b where b.event_id=pick.event_id and b.bout_id=pick.bout_id
        and b.included_in_picks and b.result_status in ('red_win','blue_win')
    )$body$);
  src := replace(src,'  return v_result;',$body$
  if p_sport='ufc' and p_season>=2027 then
    return private.ufc_viewer_board(v_result || jsonb_build_object(
      'entries',private.ufc_score_board(v_result),'scoring','placement-drops'),v_viewer);
  end if;
  return v_result;$body$);
  if strpos(src,'''decided'',')=0 then raise exception 'Missing event breakdown'; end if;
  execute src;
end
$migration$;

-- Private, deliberate closeout only. Capture group results without embedding
-- anyone's personal history or request identity. Preserve the source records.
create function private.finalize_ufc_picks(p_year integer) returns void
language plpgsql set search_path = '' as $$
declare
  final_board jsonb;
  cards jsonb;
  prior_sub text := current_setting('request.jwt.claim.sub',true);
begin
  lock table public.pick_events in share mode;
  if exists(select from public.pick_events where season=p_year and sport='mma' and status<>'complete')
    or not exists(select from public.pick_events where season=p_year and sport='mma') then
    raise exception 'Season missing or incomplete';
  end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  final_board := public.get_sport_championship('ufc',p_year);
  select jsonb_agg(jsonb_build_object('event_id',ev->'event_id','name',ev->'name',
    'date',ev->'starts_at','results',ev->'group_results','locks',(
      select coalesce(jsonb_agg(jsonb_build_object('profile_id',l.profile_id,
        'won',l.fighter_slug=b.winner_fighter_slug,'odds',l.frozen_american_odds,
        'fighter',case when l.fighter_slug=b.red_fighter_slug then b.red_fighter_name else b.blue_fighter_name end)), '[]')
      from public.profile_event_underdog_locks l join public.pick_bouts b using(event_id,bout_id)
      where l.event_id=ev->>'event_id' and b.included_in_picks and b.result_status in ('red_win','blue_win')
    )) order by ev->>'starts_at')
  into cards from jsonb_array_elements(private.get_my_pick_history_core(p_year,'mma')->'events') ev;
  perform set_config('request.jwt.claim.sub',coalesce(prior_sub,''),true);
  if jsonb_array_length(final_board->'entries')=0 or cards is null then raise exception 'Empty season'; end if;
  insert into private.ufc_picks_finals(season,board,archive,rules)
  values(p_year,final_board || '{"final":true}',cards,jsonb_build_object(
    'start',case when p_year=2026 then date '2026-09-07' else make_date(p_year,1,1) end,
    'event','4 per correct plus frozen underdog bonus, then correct count, competition ranks',
    'bonus',pg_get_functiondef('public.pick_underdog_bonus(integer)'::regprocedure),
    'placement',case when p_year=2026 then pg_get_functiondef('private.sport_championship_placement_points(integer)'::regprocedure)
      else pg_get_functiondef('private.ufc_placement(integer)'::regprocedure) end,
    'calculation',case when p_year=2026 then 'Field last on miss, mean to 2 decimals'
      else pg_get_functiondef('private.ufc_score_board(jsonb,integer)'::regprocedure) end));
end $$;
revoke all on function private.finalize_ufc_picks(integer) from public,anon,authenticated,service_role;

do $$
begin
  -- Empty resets have no production season to seal.
  if exists(select from public.pick_events where sport='mma' and season=2026 and status='complete') then
    perform private.finalize_ufc_picks(2026);
    if not exists(select from private.ufc_picks_finals where season=2026
      and jsonb_array_length(archive)=21 and board#>>'{event_counts,picks}'='12'
      and (select md5(string_agg(round((e->>'rating')::numeric,2)::text,',' order by (e->>'rank')::int))
        from jsonb_array_elements(board->'entries') e)
        ='e57bb933a56c98a49b64fd692312300c') then
      raise exception '2026 UFC results changed since audit';
    end if;
  end if;
end $$;
notify pgrst,'reload schema';

-- A small event/year index lets old links resolve without guessing a year
-- from an opaque event ID or loading every member's lifetime bout history.
do $$
declare
  src text := pg_get_functiondef('public.get_my_pick_history(integer,text)'::regprocedure);
  anchor text := 'v_history := private.get_my_pick_history_core(p_season,p_sport);';
begin
  if strpos(src,anchor)=0 then raise exception 'Unexpected Picks history owner'; end if;
  execute replace(src,anchor,anchor || $body$
  if p_sport='mma' and auth.uid() is not null then
    v_history := v_history || jsonb_build_object('event_years',(
      select coalesce(jsonb_object_agg(event_id,season),'{}') from public.pick_events
      where sport='mma' and status='complete'
    ));
  end if;$body$);
end $$;
