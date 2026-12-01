-- Current-month comparisons only; preserve existing monthly cadence, historic records and Picks.
CREATE OR REPLACE FUNCTION public.get_my_football_weekly_gm()
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_profile uuid := auth.uid();
  v_event private.football_weekly_gm_events%rowtype;
begin
  if v_profile is null then raise exception 'sign in required'; end if;
  perform private.ensure_current_football_weekly_gm();
  select * into v_event from private.football_weekly_gm_events
  where subject_key = 'nfl-gm-championship' and opens_at <= now()
  order by week_start desc limit 1;
  if not found then raise exception 'Weekly GM is not configured'; end if;
  return jsonb_build_object(
    'week_start', v_event.week_start,
    'opens_at', v_event.opens_at,
    'closes_at', v_event.closes_at,
    'status', case when now() < v_event.opens_at then 'upcoming'
               when now() >= v_event.closes_at then 'closed' else 'active' end,
    'attempts', coalesce((
      select jsonb_object_agg(attempt.scenario, jsonb_build_object(
        'seed',attempt.seed,'state',attempt.state,
        'starting_player_id',attempt.starting_player_id,
        'completed',attempt.completed_at is not null,'score',attempt.score
      ))
      from private.football_weekly_gm_attempts attempt
      where attempt.week_start=v_event.week_start and attempt.profile_id=v_profile
    ), '{}'::jsonb),
    'leaderboard', coalesce((
      select jsonb_agg(jsonb_build_object(
        'profile_id', ranked.profile_id, 'display_name',ranked.display_name,
        'elite_score',ranked.elite_score,'young_score',ranked.young_score,
        'total_score',ranked.total_score,'completed_runs',ranked.completed_runs,
        'rank',ranked.rank
      ) order by ranked.rank,ranked.display_name)
      from (
        select rank() over (order by scores.total_score desc)::integer as rank,
          scores.profile_id,profile.display_name,scores.elite_score,scores.young_score,
          scores.total_score,scores.completed_runs
        from (
          select attempt.profile_id,
            max(attempt.score) filter (where attempt.scenario='elite') as elite_score,
            max(attempt.score) filter (where attempt.scenario='young') as young_score,
            sum(attempt.score)::numeric as total_score,
            count(*)::integer as completed_runs
          from private.football_weekly_gm_attempts attempt
          where attempt.week_start=v_event.week_start and attempt.completed_at is not null
          group by attempt.profile_id
        ) scores
        join public.profiles profile on profile.id=scores.profile_id
        where not private.football_weekly_auction_is_reserved_test_profile(scores.profile_id)
      ) ranked
    ),'[]'::jsonb)
  );
end;
$function$;


CREATE OR REPLACE FUNCTION public.get_football_weekly_gm_result(p_scenario text, p_profile_id uuid DEFAULT NULL::uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_viewer uuid := auth.uid();
  v_profile uuid := coalesce(p_profile_id,auth.uid());
  v_period date;
  v_result jsonb;
BEGIN
  if v_viewer is null then raise exception 'sign in required'; end if;
  if p_scenario is null or p_scenario not in ('elite','young') then raise exception 'invalid GM scenario'; end if;
  perform private.ensure_current_football_weekly_gm();
  select week_start into v_period from private.football_weekly_gm_events
    where subject_key='nfl-gm-championship' and opens_at <= now()
    order by week_start desc limit 1;
  if v_profile <> v_viewer and (
    private.football_weekly_auction_is_reserved_test_profile(v_profile)
    or not exists(select 1 from private.football_weekly_gm_attempts
      where week_start=v_period and profile_id=v_viewer and scenario=p_scenario and completed_at is not null)
  ) then raise exception 'Finish your own franchise to unlock results'; end if;
  select jsonb_build_object('display_name',profile.display_name,'score',attempt.score,'state',attempt.state)
    into v_result
    from private.football_weekly_gm_attempts attempt
    join public.profiles profile on profile.id=attempt.profile_id
    where attempt.week_start=v_period and attempt.profile_id=v_profile and attempt.scenario=p_scenario
      and attempt.completed_at is not null;
  if v_result is null then raise exception 'This franchise result is not complete'; end if;
  return v_result;
END;
$$;
revoke all on function public.get_my_football_weekly_gm() from public,anon;
revoke all on function public.get_football_weekly_gm_result(text,uuid) from public,anon;
grant execute on function public.get_my_football_weekly_gm() to authenticated;
grant execute on function public.get_football_weekly_gm_result(text,uuid) to authenticated;
notify pgrst,'reload schema';
