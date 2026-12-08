-- Extend the existing postseason producer. No new cron, push kind, or delivery path.
create or replace function public.dispatch_cfb_postseason_notifications_2026(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path='' as $$
declare
 member record; game record; recap record; due_day record;
 sent integer:=0; receipt jsonb; k text; title_text text; body_text text; route_text text;
 correct_count integer; total_points bigint; rank_no bigint; tied boolean;
 lock_at constant timestamptz:='2026-12-19T01:00:00Z';
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
 if p_now<'2026-12-08T14:00:00Z' or p_now>='2027-02-02T12:00:00Z' then return 0; end if;
 for member in select p.id from public.profiles p join private.profile_pin_credentials c on c.profile_id=p.id loop
  -- Preserve launch and existing final-reminder source keys across deployment.
  if p_now<'2026-12-15T22:30:00Z' then
   k:='cfb-postseason-2026:launch';
   receipt:=private.publish_notification_to_profile(member.id,k,k,'football_picks_open','College football postseason Picks are open','Pick 36 bowl winners and build your 12-team CFP bracket. Bowl games lock individually; the full CFP bracket locks Dec 18 at 7 PM Central.','/football/picks?competition=bowl','OPEN PICKS',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end if;
  if p_now<lock_at and p_now>=lock_at-interval '24 hours'
   and (select count(*) from public.cfb_postseason_picks_2026 p join public.cfb_postseason_games_2026 g on g.id=p.game_id where p.profile_id=member.id and g.contest='cfp')<11 then
   if p_now>=lock_at-interval '4 hours' then
    k:='cfb-postseason-2026:cfp-lock';
    body_text:='The complete playoff bracket locks at 7 PM Central tonight. Save all 11 predictions before kickoff.';
   else
    k:='cfb-postseason-2026:cfp-lock-24h';
    body_text:='The CFP bracket locks Dec 18 at 7 PM Central. Save all 11 predictions before the deadline.';
   end if;
   receipt:=private.publish_notification_to_profile(member.id,k,k,'picks_incomplete_near_lock','Finish your CFP bracket',body_text,'/football/picks?competition=cfp','FINISH BRACKET',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end if;
  -- One reminder per Central game day, based on the first still-open unpicked bowl.
  for due_day in
   select (g.kickoff_at at time zone 'America/Chicago')::date as game_day
   from public.cfb_postseason_games_2026 g
   where g.contest='bowl' and g.kickoff_at>p_now and g.winner is null
    and not exists(select 1 from public.cfb_postseason_picks_2026 p where p.profile_id=member.id and p.game_id=g.id)
   group by 1 having min(g.kickoff_at)<=p_now+interval '4 hours'
  loop
   k:='cfb-postseason-2026:bowl-day:'||due_day.game_day::text;
   receipt:=private.publish_notification_to_profile(member.id,k,k,'picks_incomplete_near_lock','Bowl Mania picks lock soon','At least one of your remaining bowl picks locks within four hours. Each matchup locks at its own kickoff.','/football/picks?competition=bowl','FINISH PICKS',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end loop;
  if p_now>=lock_at and p_now<lock_at+interval '24 hours' then
   k:='cfb-postseason-2026:cfp-revealed';
   receipt:=private.publish_notification_to_profile(member.id,k,k,'picks_recap_ready','CFP brackets are locked','All saved brackets are now revealed. Compare predictions and national champion picks with the group.','/football/picks?competition=cfp','VIEW BRACKETS',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end if;
  -- Alert all claimed members with the existing football start-notification preference.
  -- All 11 CFP games and the Pop-Tarts Bowl, never other bowls or games already started.
  for game in
   select g.id,g.contest,g.label,coalesce(g.team_a,a.winner) as away_team,coalesce(g.team_b,b.winner) as home_team
   from public.cfb_postseason_games_2026 g
   left join public.cfb_postseason_games_2026 a on a.id=g.from_a
   left join public.cfb_postseason_games_2026 b on b.id=g.from_b
   where (g.contest='cfp' or (g.contest='bowl' and g.label='Pop-Tarts Bowl'))
    and g.winner is null and g.kickoff_at>p_now and g.kickoff_at<=p_now+interval '1 hour'
   order by g.kickoff_at,g.id
  loop
   k:='cfb-postseason-2026:game-start:'||game.id;
   title_text:=left(case when game.contest='cfp' then 'CFP · ' else '' end||game.label||' starts soon',100);
   body_text:=case when game.away_team is not null and game.home_team is not null then game.away_team||' vs '||game.home_team||' kicks off in under one hour.' else game.label||' kicks off in under one hour.' end;
   route_text:='/football/picks?competition='||game.contest;
   receipt:=private.publish_notification_to_profile(member.id,k,k,'football_gotw_starting',title_text,left(body_text,280),route_text,'VIEW PICKS',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end loop;
  -- Recaps are only for entrants and only when every game in that round/contest is final.
  -- The national championship result doubles as the final round recap, avoiding two pushes.
  for recap in
   select g.contest,case when g.contest='bowl' then 0 else g.points end as round_points,count(*) as game_count
   from public.cfb_postseason_games_2026 g
   group by 1,2
   having bool_and(g.winner is not null and g.kickoff_at<=p_now)
   order by 1,2
  loop
   if not exists(select 1 from public.cfb_postseason_picks_2026 p join public.cfb_postseason_games_2026 g on g.id=p.game_id where p.profile_id=member.id and g.contest=recap.contest) then continue; end if;
   select count(*) filter(where p.team=g.winner) into correct_count
   from public.cfb_postseason_games_2026 g
   left join public.cfb_postseason_picks_2026 p on p.game_id=g.id and p.profile_id=member.id
   where g.contest=recap.contest and (recap.contest='bowl' or g.points=recap.round_points);
   with totals as (
    select p.profile_id,coalesce(sum(case when g.winner=p.team and g.kickoff_at<=p_now then g.points else 0 end),0) as points
    from public.cfb_postseason_picks_2026 p
    join public.cfb_postseason_games_2026 g on g.id=p.game_id
    join private.profile_pin_credentials c on c.profile_id=p.profile_id
    where g.contest=recap.contest
    group by p.profile_id
   ), ranked as (
    select t.*,rank() over(order by points desc) as place,count(*) over(partition by points) as same_score from totals t
   )
   select points,place,same_score>1 into total_points,rank_no,tied from ranked where profile_id=member.id;
   k:='cfb-postseason-2026:recap:'||recap.contest||':'||recap.round_points::text;
   title_text:=case when recap.contest='bowl' then 'Bowl Mania · Final results'
    when recap.round_points=1 then 'CFP · First round results'
    when recap.round_points=2 then 'CFP · Quarterfinal results'
    when recap.round_points=4 then 'CFP · Semifinal results'
    else 'CFP Bracket · Championship results' end;
   body_text:=format('You correctly picked %s of %s winners. %s points · %s group rank #%s.',correct_count,recap.game_count,total_points,case when tied then 'Tied' else 'Current' end,rank_no);
   if recap.contest='bowl' or recap.round_points=8 then
    body_text:=format('You correctly picked %s of %s winners. %s total points · %sfinal group rank #%s.',correct_count,recap.game_count,total_points,case when tied then 'tied ' else '' end,rank_no);
    if recap.contest='cfp' and rank_no=1 then
     title_text:=case when tied then 'CFP Bracket · Co-champion!' else 'CFP Bracket · You are the champion!' end;
    end if;
   end if;
   receipt:=private.publish_notification_to_profile(member.id,k,k,'picks_recap_ready',title_text,body_text,'/football/picks?competition='||recap.contest,'VIEW STANDINGS',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end loop;
 end loop;
 return sent;
end; $$;
revoke all on function public.dispatch_cfb_postseason_notifications_2026(timestamptz) from public,anon,authenticated;
grant execute on function public.dispatch_cfb_postseason_notifications_2026(timestamptz) to service_role;
notify pgrst,'reload schema';
