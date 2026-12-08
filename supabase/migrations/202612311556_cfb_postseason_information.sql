-- Postseason information only. Neither winner, entry deadline nor grading is changed.
alter table public.cfb_postseason_games_2026 add column odds_snapshot jsonb,
 add column preview_snapshot jsonb;
create table public.cfb_postseason_feed_2026 (
 singleton boolean primary key default true check(singleton),
 checked_at timestamptz, championship_odds jsonb
);
insert into public.cfb_postseason_feed_2026(singleton) values(true);
alter table public.cfb_postseason_feed_2026 enable row level security;
revoke all on public.cfb_postseason_feed_2026 from public,anon,authenticated;
grant select,update on public.cfb_postseason_feed_2026 to service_role;
-- Shared football scheduler claims at most two provider refreshes per day.
create function public.claim_cfb_postseason_feed_2026() returns boolean
language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
 if now()<'2026-12-07T00:00:00Z' or now()>='2027-01-26T00:30:00Z' then return false; end if;
 update public.cfb_postseason_feed_2026 set checked_at=now()
 where singleton and (checked_at is null or checked_at<=now()-interval '12 hours');
 get diagnostics changed=row_count;
 return changed=1;
end; $$;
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
 select g.contest,p.profile_id,m.display_name,sum(case when g.winner=p.team then g.points else 0 end) as points,
 count(*) filter(where g.winner is not null) as settled
 from public.cfb_postseason_picks_2026 p join public.cfb_postseason_games_2026 g on g.id=p.game_id
 join public.profiles m on m.id=p.profile_id
 where (g.contest='bowl' and g.kickoff_at<=now()) or (g.contest='cfp' and now()>='2026-12-19T01:00:00Z')
 group by g.contest,p.profile_id,m.display_name) s),'[]'::jsonb));
end; $$;

-- Use existing Picks notification kinds, preferences, football routing and delivery.
-- One combined launch, one reminder per Central bowl day, one CFP deadline reminder.
-- Each source key is stable, including scheduler retries.
create function public.dispatch_cfb_postseason_notifications_2026(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path='' as $$
declare member record; day_key text:=(p_now at time zone 'America/Chicago')::date::text; sent integer:=0; receipt jsonb; k text;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
 if p_now<'2026-12-08T14:00:00Z' or p_now>='2027-01-26T12:00:00Z' then return 0; end if;
 for member in select p.id from public.profiles p join private.profile_pin_credentials c on c.profile_id=p.id loop
  if p_now<'2026-12-15T22:30:00Z' then
   k:='cfb-postseason-2026:launch';
   receipt:=private.publish_notification_to_profile(member.id,k,k,'football_picks_open','College football postseason Picks are open','Pick 36 bowl winners and build your 12-team CFP bracket. Bowl games lock individually; the full CFP bracket locks Dec 18 at 7 PM Central.','/football/picks?competition=bowl','OPEN PICKS',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end if;
  if p_now<'2026-12-19T01:00:00Z' and p_now>='2026-12-18T21:00:00Z'
   and (select count(*) from public.cfb_postseason_picks_2026 p join public.cfb_postseason_games_2026 g on g.id=p.game_id where p.profile_id=member.id and g.contest='cfp')<11 then
   k:='cfb-postseason-2026:cfp-lock';
   receipt:=private.publish_notification_to_profile(member.id,k,k,'picks_incomplete_near_lock','Finish your CFP bracket','The complete playoff bracket locks at 7 PM Central tonight. Save all 11 predictions before kickoff.','/football/picks?competition=cfp','FINISH BRACKET',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end if;
  if exists(select 1 from public.cfb_postseason_games_2026 g where g.contest='bowl' and g.kickoff_at>p_now and g.kickoff_at<=p_now+interval '4 hours' and (g.kickoff_at at time zone 'America/Chicago')::date=(p_now at time zone 'America/Chicago')::date and not exists(select 1 from public.cfb_postseason_picks_2026 p where p.profile_id=member.id and p.game_id=g.id)) then
   k:='cfb-postseason-2026:bowl-day:'||day_key;
   receipt:=private.publish_notification_to_profile(member.id,k,k,'picks_incomplete_near_lock','Bowl Mania picks lock soon','At least one of today’s remaining bowl picks locks within four hours. Each matchup locks at its own kickoff.','/football/picks?competition=bowl','FINISH PICKS',p_now);
   if receipt->>'created'='true' then sent:=sent+1; end if;
  end if;
 end loop;
 return sent;
end; $$;
revoke all on function public.claim_cfb_postseason_feed_2026(),public.dispatch_cfb_postseason_notifications_2026(timestamptz) from public,anon,authenticated;
grant execute on function public.claim_cfb_postseason_feed_2026(),public.dispatch_cfb_postseason_notifications_2026(timestamptz) to service_role;
notify pgrst,'reload schema';
