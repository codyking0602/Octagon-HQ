-- Publish saved pick counts to authenticated members immediately. Never reveal unlocked choices.
-- Keep the existing cutoffs, scoring, private table grants and save path unchanged.
create or replace function public.get_cfb_postseason_2026() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_profile uuid:=auth.uid();
begin
 if v_profile is null or not exists(select 1 from public.profiles where id=v_profile) then raise exception 'sign_in_required'; end if;
 return jsonb_build_object(
 'games',(select jsonb_agg(to_jsonb(g) order by contest,position) from public.cfb_postseason_games_2026 g),
 'logos',coalesce((select jsonb_object_agg(a.team_name,a.logo_url) from public.football_team_assets a where a.league='college-football' and exists(select 1 from public.cfb_postseason_games_2026 g where public.slugify_pick_text(g.team_a)=a.team_slug or public.slugify_pick_text(g.team_b)=a.team_slug)),'{}'::jsonb),
 'picks',coalesce((select jsonb_object_agg(game_id,team) from public.cfb_postseason_picks_2026 where profile_id=v_profile),'{}'::jsonb),
 'championship_odds',(select championship_odds from public.cfb_postseason_feed_2026 where singleton),
 'server_now',now(),
 'standings',coalesce((select jsonb_agg(to_jsonb(s) order by s.contest,s.points desc,s.display_name) from (
 select g.contest,p.profile_id,m.display_name,count(*) as completed,
 sum(case when ((g.contest='bowl' and g.kickoff_at<=now()) or (g.contest='cfp' and now()>='2026-12-19T01:00:00Z')) and g.winner=p.team then g.points else 0 end) as points,
 count(*) filter(where ((g.contest='bowl' and g.kickoff_at<=now()) or (g.contest='cfp' and now()>='2026-12-19T01:00:00Z')) and g.winner is not null) as settled,
 coalesce(jsonb_object_agg(g.id,p.team order by g.position) filter(where ((g.contest='bowl' and g.kickoff_at<=now()) or (g.contest='cfp' and now()>='2026-12-19T01:00:00Z'))),'{}'::jsonb) as revealed_picks
 from public.cfb_postseason_picks_2026 p join public.cfb_postseason_games_2026 g on g.id=p.game_id
 join public.profiles m on m.id=p.profile_id
 group by g.contest,p.profile_id,m.display_name) s),'[]'::jsonb));
end; $$;

notify pgrst,'reload schema';
