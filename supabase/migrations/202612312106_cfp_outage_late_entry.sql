-- One-time CFP outage recovery. Preserve all existing entries; never record a late pick for a game already started.
create or replace function public.save_cfb_postseason_2026(p_contest text,p_picks jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_profile uuid:=auth.uid(); g public.cfb_postseason_games_2026%rowtype; v_team text; a text; b text; v_late boolean:=false;
begin
 if v_profile is null or not exists(select 1 from public.profiles where id=v_profile) then raise exception 'sign_in_required'; end if;
 if p_contest is null or p_contest not in ('bowl','cfp') or p_picks is null or jsonb_typeof(p_picks)<>'object' then raise exception 'invalid_picks'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_profile::text||':cfb-postseason-2026',0));
 if p_contest='cfp' then
  if clock_timestamp()>='2026-12-19T01:00:00Z' then
   if clock_timestamp()>='2026-12-19T20:30:00Z' or exists(select 1 from public.cfb_postseason_picks_2026 p join public.cfb_postseason_games_2026 x on x.id=p.game_id where p.profile_id=v_profile and x.contest='cfp') then raise exception 'bracket_locked'; end if;
   v_late:=true;
  end if;
  if (select count(*) from jsonb_object_keys(p_picks))<>11 then raise exception 'complete_bracket_required'; end if;
 elsif (select count(*) from jsonb_object_keys(p_picks))<>1 then raise exception 'one_bowl_pick_required';
 end if;
 if exists(select 1 from jsonb_object_keys(p_picks) k(id) where not exists(select 1 from public.cfb_postseason_games_2026 x where x.id=k.id and x.contest=p_contest)) then raise exception 'invalid_game'; end if;
 for g in select * from public.cfb_postseason_games_2026 where contest=p_contest and p_picks ? id order by position loop
  if p_contest='bowl' and clock_timestamp()>=g.kickoff_at then raise exception 'bowl_locked'; end if;
  v_team:=p_picks->>g.id;
  a:=coalesce(g.team_a,p_picks->>g.from_a); b:=coalesce(g.team_b,p_picks->>g.from_b);
  if jsonb_typeof(p_picks->g.id)<>'string' or v_team is null or a is null or b is null or v_team not in (a,b) then raise exception 'invalid_team'; end if;
  if v_late and (g.kickoff_at<=clock_timestamp() or g.winner is not null) then
   if g.winner is not null and v_team<>g.winner then raise exception 'late_entry_requires_actual_winner'; end if;
   continue;
  end if;
  insert into public.cfb_postseason_picks_2026(profile_id,game_id,team) values(v_profile,g.id,v_team)
  on conflict(profile_id,game_id) do update set team=excluded.team;
 end loop;
 return public.get_cfb_postseason_2026();
end; $$;
