-- Keep the original results, including historical testing evidence, intact.
-- Use the Championship cohort exclusion in both annual and career projections.
create function private.ufc_member_stats(cards jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(m order by m->>'name',m->>'id'),'[]')
  from jsonb_array_elements(private.ufc_archive_stats(cards)) m
  where not private.football_weekly_auction_is_reserved_test_profile((m->>'id')::uuid)
$$;
do $$
declare
  src text:=pg_get_functiondef('private.ufc_picks_edition(integer)'::regprocedure);
begin
  if strpos(src,'private.ufc_archive_stats(f.archive)')=0 then raise exception 'Unexpected edition'; end if;
  execute replace(src,'private.ufc_archive_stats(f.archive)','private.ufc_member_stats(f.archive)');
end $$;

-- Reuse sealed group results. Only open years need live history and lock rows.
create function private.ufc_picks_history(p_year integer, p_events jsonb) returns jsonb
language sql stable set search_path = '' as $$
  with open_years as (
    select distinct season from public.pick_events e
    where e.sport='mma' and e.status='complete'
      and not exists(select from private.ufc_picks_finals f where f.season=e.season)
  ), cards as (
    select c from private.ufc_picks_finals f, lateral jsonb_array_elements(f.archive) c
    union all
    select jsonb_build_object('event_id',e->'event_id','results',e->'group_results',
      'locks',(select coalesce(jsonb_agg(jsonb_build_object('profile_id',l.profile_id,
        'won',l.fighter_slug=b.winner_fighter_slug)),'[]')
        from public.profile_event_underdog_locks l join public.pick_bouts b using(event_id,bout_id)
        where l.event_id=e->>'event_id' and b.included_in_picks and b.result_status in ('red_win','blue_win')))
    from open_years y, lateral jsonb_array_elements(case when y.season=p_year then p_events
      else private.get_my_pick_history_core(y.season,'mma')->'events' end) e
  ), medals as (
    select f.season,(e->>'profile_id')::uuid id,e->>'display_name' name,
      (e->>'rank')::int place,(e->>'rating')::numeric score
    from private.ufc_picks_finals f, lateral jsonb_array_elements(f.board->'entries') e
    where (e->>'rank')::int<=3
  ), members as (
    select m - 'name' - 'upset' || jsonb_build_object('name',coalesce(p.display_name,m->>'name'),
      'titles',array(select season from medals where id=(m->>'id')::uuid and place=1 order by season desc)) item
    from jsonb_array_elements(private.ufc_member_stats((select jsonb_agg(c) from cards))) m
    left join public.profiles p on p.id=(m->>'id')::uuid
  )
  select jsonb_build_object(
    'podiums',coalesce((select jsonb_agg(to_jsonb(m) order by m.season desc,m.place,m.name) from medals m),'[]'),
    'members',coalesce((select jsonb_agg(item order by jsonb_array_length(item->'titles') desc,
      (item->>'wins')::int desc,(item->>'podiums')::int desc,item->>'name') from members),'[]'))
$$;

-- Conditional title bounds only. No calendar listing implies Picks coverage.
create function private.ufc_finish_score(cards jsonb, remaining integer, future_points integer)
returns integer language sql immutable set search_path = '' as $$
  select coalesce(sum(points),0)::int from (
    select points from (
      select (c->>'points')::int points from jsonb_array_elements(cards) c
      union all select future_points from generate_series(1,remaining)
    ) all_scores order by points offset least(2,greatest(0,jsonb_array_length(cards)+remaining-1))
  ) counted
$$;

create function private.ufc_race(p_board jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with current_field as (
    select e, (e->>'rating')::int score, (e->>'rank')::int place, e->>'profile_id' id
    from jsonb_array_elements(private.ufc_score_board(p_board)) e
  ), previous as (
    select e->>'profile_id' id,(e->>'rank')::int place
    from jsonb_array_elements(private.ufc_score_board(p_board,1)) e
  ), limits as (
    select id,n,private.ufc_finish_score(e->'event_results',n,100) ceiling
    from current_field cross join generate_series(1,3) n
  )
  select coalesce(jsonb_agg(c.e || jsonb_build_object(
    'movement',p.place-c.place,'behind',(select max(score) from current_field)-c.score,
    'scenarios',case when c.place=1 and jsonb_array_length(c.e->'event_results')>=3 then (
      select jsonb_agg(jsonb_build_object('remaining',k,
        'floor',private.ufc_finish_score(c.e->'event_results',k,50),
        'rival',greatest((select max(ceiling) from limits where n=k and id<>c.id),
          -- A new entrant may still join, with 50 for each earlier absence.
          (jsonb_array_length(c.e->'event_results')-2)*50+k*100)) order by k)
      from generate_series(1,3) k
    ) else '[]'::jsonb end
  ) order by c.place,c.e->>'display_name',c.id),'[]')
  from current_field c left join previous p using(id)
$$;
revoke all on function private.ufc_member_stats(jsonb),private.ufc_picks_history(integer,jsonb),
  private.ufc_finish_score(jsonb,integer,integer),private.ufc_race(jsonb) from public,anon,authenticated;

-- Keep the existing PicksProvider and Championship query owners.
do $$
declare
  history text:=pg_get_functiondef('public.get_my_pick_history(integer,text)'::regprocedure);
  board text:=pg_get_functiondef('public.get_sport_championship(text,integer)'::regprocedure);
  anchor text:='v_history := v_history || jsonb_build_object(''event_years'',';
begin
  if strpos(history,anchor)=0 or strpos(board,'private.ufc_score_board(v_result)')=0 then
    raise exception 'Unexpected Picks projection';
  end if;
  execute replace(history,anchor,$body$
    v_history := v_history || jsonb_build_object('league',
      private.ufc_picks_history(p_season,v_history->'events'),'event_years',$body$);
  execute replace(board,'private.ufc_score_board(v_result)','private.ufc_race(v_result)');
end $$;
notify pgrst,'reload schema';
