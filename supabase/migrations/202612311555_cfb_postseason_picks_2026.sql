-- 2026 FBS postseason special events. Separate from the weekly ATS championship.
-- Bowl schedule: CBS Sports Dec 6, 2026; CFP bracket: NCAA Dec 6, 2026.
create table public.cfb_postseason_games_2026 (
 id text primary key, contest text not null check (contest in ('bowl','cfp')),
 position integer not null, label text not null, kickoff_at timestamptz not null,
 team_a text, team_b text, from_a text references public.cfb_postseason_games_2026(id),
 from_b text references public.cfb_postseason_games_2026(id), points integer not null check(points>0),
 winner text, source_event_id text unique,
 unique(contest,position),
 check ((team_a is null) <> (from_a is null)),
 check ((team_b is null) <> (from_b is null)),
 check ((winner is null) = (source_event_id is null))
);
insert into public.cfb_postseason_games_2026(id,contest,position,label,kickoff_at,team_a,team_b,from_a,from_b,points) values
('b1','bowl','1','Salute to Veterans Bowl','2026-12-15T17:30:00-05:00','Kennesaw State Owls','Tulsa Golden Hurricane',null,null,'1'),
('b2','bowl','2','Frisco Football Classic','2026-12-15T21:00:00-05:00','North Texas Mean Green','Buffalo Bulls',null,null,'1'),
('b3','bowl','3','San Juan Bowl','2026-12-16T19:30:00-05:00','Fresno State Bulldogs','South Alabama Jaguars',null,null,'1'),
('b4','bowl','4','Boca Raton Bowl','2026-12-18T11:00:00-05:00','UConn Huskies','Florida Atlantic Owls',null,null,'1'),
('b5','bowl','5','Gasparilla Bowl','2026-12-18T14:30:00-05:00','Cincinnati Bearcats','Alabama Crimson Tide',null,null,'1'),
('b6','bowl','6','Myrtle Beach Bowl','2026-12-21T11:00:00-05:00','Appalachian State Mountaineers','Middle Tennessee Blue Raiders',null,null,'1'),
('b7','bowl','7','Famous Idaho Potato Bowl','2026-12-21T14:30:00-05:00','Western Michigan Broncos','Texas State Bobcats',null,null,'1'),
('b8','bowl','8','Puerto Rico Bowl','2026-12-22T13:30:00-05:00','Delaware Fightin'' Blue Hens','Miami (OH) RedHawks',null,null,'1'),
('b9','bowl','9','Cure Bowl','2026-12-22T17:00:00-05:00','Toledo Rockets','Georgia Southern Eagles',null,null,'1'),
('b10','bowl','10','Independence Bowl','2026-12-22T20:30:00-05:00','Arizona State Sun Devils','Washington Huskies',null,null,'1'),
('b11','bowl','11','New Orleans Bowl','2026-12-23T14:00:00-05:00','Louisiana Ragin'' Cajuns','Jacksonville State Gamecocks',null,null,'1'),
('b12','bowl','12','Armed Forces Bowl','2026-12-23T17:30:00-05:00','UTSA Roadrunners','Air Force Falcons',null,null,'1'),
('b13','bowl','13','Poinsettia Bowl','2026-12-23T19:30:00-05:00','Stanford Cardinal','Oregon State Beavers',null,null,'1'),
('b14','bowl','14','Frisco Bowl','2026-12-23T21:00:00-05:00','Liberty Flames','New Mexico Lobos',null,null,'1'),
('b15','bowl','15','New Mexico Bowl','2026-12-24T14:30:00-05:00','Wyoming Cowboys','Tulane Green Wave',null,null,'1'),
('b16','bowl','16','Hawai''i Bowl','2026-12-24T19:00:00-05:00','San Diego State Aztecs','UNLV Rebels',null,null,'1'),
('b17','bowl','17','Pinstripe Bowl','2026-12-26T12:00:00-05:00','Virginia Cavaliers','Northwestern Wildcats',null,null,'1'),
('b18','bowl','18','Fenway Bowl','2026-12-26T14:00:00-05:00','James Madison Dukes','Pittsburgh Panthers',null,null,'1'),
('b19','bowl','19','Duke''s Mayo Bowl','2026-12-26T15:30:00-05:00','Illinois Fighting Illini','North Carolina Tar Heels',null,null,'1'),
('b20','bowl','20','68 Ventures Bowl','2026-12-26T17:30:00-05:00','Marshall Thundering Herd','Central Michigan Chippewas',null,null,'1'),
('b21','bowl','21','Cactus Bowl','2026-12-26T19:30:00-05:00','Minnesota Golden Gophers','UCF Knights',null,null,'1'),
('b22','bowl','22','Military Bowl','2026-12-28T14:00:00-05:00','Army Black Knights','Virginia Tech Hokies',null,null,'1'),
('b23','bowl','23','Holiday Bowl','2026-12-28T17:00:00-05:00','Duke Blue Devils','Arizona Wildcats',null,null,'1'),
('b24','bowl','24','Birmingham Bowl','2026-12-29T14:00:00-05:00','East Carolina Pirates','South Carolina Gamecocks',null,null,'1'),
('b25','bowl','25','Pop-Tarts Bowl','2026-12-29T17:30:00-05:00','Oklahoma State Cowboys','Clemson Tigers',null,null,'1'),
('b26','bowl','26','Alamo Bowl','2026-12-29T21:00:00-05:00','Houston Cougars','Oregon Ducks',null,null,'1'),
('b27','bowl','27','Gator Bowl','2026-12-30T11:30:00-05:00','Louisville Cardinals','Auburn Tigers',null,null,'1'),
('b28','bowl','28','Music City Bowl','2026-12-30T15:00:00-05:00','Penn State Nittany Lions','Kentucky Wildcats',null,null,'1'),
('b29','bowl','29','ReliaQuest Bowl','2026-12-31T12:00:00-05:00','Florida Gators','Nebraska Cornhuskers',null,null,'1'),
('b30','bowl','30','Sun Bowl','2026-12-31T14:00:00-05:00','SMU Mustangs','UCLA Bruins',null,null,'1'),
('b31','bowl','31','Las Vegas Bowl','2026-12-31T15:45:00-05:00','USC Trojans','Ole Miss Rebels',null,null,'1'),
('b32','bowl','32','Texas Bowl','2026-12-31T19:30:00-05:00','Baylor Bears','Missouri Tigers',null,null,'1'),
('b33','bowl','33','Citrus Bowl','2027-01-02T12:00:00-05:00','Oklahoma Sooners','Wisconsin Badgers',null,null,'1'),
('b34','bowl','34','First Responder Bowl','2027-01-02T15:30:00-05:00','Memphis Tigers','Louisiana Tech Bulldogs',null,null,'1'),
('b35','bowl','35','Arizona Bowl','2027-01-02T16:30:00-05:00','Ohio Bobcats','North Dakota State Bison',null,null,'1'),
('b36','bowl','36','Liberty Bowl','2027-01-02T19:30:00-05:00','Iowa State Cyclones','LSU Tigers',null,null,'1'),
('r1','cfp','1','First round · 5 vs 12','2026-12-19T15:30:00-05:00','Texas Longhorns','Boise State Broncos',null,null,'1'),
('r2','cfp','2','First round · 8 vs 9','2026-12-18T20:00:00-05:00','BYU Cougars','Indiana Hoosiers',null,null,'1'),
('r3','cfp','3','First round · 6 vs 11','2026-12-19T12:00:00-05:00','Tennessee Volunteers','Iowa Hawkeyes',null,null,'1'),
('r4','cfp','4','First round · 7 vs 10','2026-12-19T19:30:00-05:00','Miami Hurricanes','Texas Tech Red Raiders',null,null,'1'),
('q1','cfp','5','Rose Bowl','2027-01-01T20:00:00-05:00','Wake Forest Demon Deacons',null,null,'r1','2'),
('q2','cfp','6','Peach Bowl','2027-01-01T16:00:00-05:00','Georgia Bulldogs',null,null,'r2','2'),
('q3','cfp','7','Cotton Bowl','2027-01-01T12:00:00-05:00','Notre Dame Fighting Irish',null,null,'r3','2'),
('q4','cfp','8','Fiesta Bowl','2026-12-30T19:30:00-05:00','Utah Utes',null,null,'r4','2'),
('s1','cfp','9','Orange Bowl','2027-01-14T19:30:00-05:00',null,null,'q1','q2','4'),
('s2','cfp','10','Sugar Bowl','2027-01-15T19:30:00-05:00',null,null,'q3','q4','4'),
('f','cfp','11','National Championship','2027-01-25T19:30:00-05:00',null,null,'s1','s2','8');
create table public.cfb_postseason_picks_2026 (
 profile_id uuid not null references public.profiles(id) on delete cascade,
 game_id text not null references public.cfb_postseason_games_2026(id),
 team text not null, primary key(profile_id,game_id)
);
alter table public.cfb_postseason_games_2026 enable row level security;
alter table public.cfb_postseason_picks_2026 enable row level security;
revoke all on public.cfb_postseason_games_2026,public.cfb_postseason_picks_2026 from public,anon,authenticated;
grant select,update on public.cfb_postseason_games_2026 to service_role;
create function public.get_cfb_postseason_2026() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_profile uuid:=auth.uid();
begin
 if v_profile is null or not exists(select 1 from public.profiles where id=v_profile) then raise exception 'sign_in_required'; end if;
 return jsonb_build_object(
 'games',(select jsonb_agg(to_jsonb(g) order by contest,position) from public.cfb_postseason_games_2026 g),
 'logos',coalesce((select jsonb_object_agg(a.team_name,a.logo_url) from public.football_team_assets a where a.league='college-football' and exists(select 1 from public.cfb_postseason_games_2026 g where public.slugify_pick_text(g.team_a)=a.team_slug or public.slugify_pick_text(g.team_b)=a.team_slug)),'{}'::jsonb),
 'picks',coalesce((select jsonb_object_agg(game_id,team) from public.cfb_postseason_picks_2026 where profile_id=v_profile),'{}'::jsonb),
 'server_now',now(),
 'standings',coalesce((select jsonb_agg(to_jsonb(s) order by s.contest,s.points desc,s.display_name) from (
 select g.contest,p.profile_id,m.display_name,sum(case when g.winner=p.team then g.points else 0 end) as points,
 count(*) filter(where g.winner is not null) as settled
 from public.cfb_postseason_picks_2026 p join public.cfb_postseason_games_2026 g on g.id=p.game_id
 join public.profiles m on m.id=p.profile_id
 where (g.contest='bowl' and g.kickoff_at<=now()) or (g.contest='cfp' and now()>='2026-12-19T01:00:00Z')
 group by g.contest,p.profile_id,m.display_name) s),'[]'::jsonb));
end; $$;
create function public.save_cfb_postseason_2026(p_contest text,p_picks jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_profile uuid:=auth.uid(); g public.cfb_postseason_games_2026%rowtype; v_team text; a text; b text;
begin
 if v_profile is null or not exists(select 1 from public.profiles where id=v_profile) then raise exception 'sign_in_required'; end if;
 if p_contest is null or p_contest not in ('bowl','cfp') or p_picks is null or jsonb_typeof(p_picks)<>'object' then raise exception 'invalid_picks'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_profile::text||':cfb-postseason-2026',0));
 if p_contest='cfp' then
  if clock_timestamp()>='2026-12-19T01:00:00Z' then raise exception 'bracket_locked'; end if;
  if (select count(*) from jsonb_object_keys(p_picks))<>11 then raise exception 'complete_bracket_required'; end if;
 elsif (select count(*) from jsonb_object_keys(p_picks))<>1 then raise exception 'one_bowl_pick_required';
 end if;
 if exists(select 1 from jsonb_object_keys(p_picks) k(id) where not exists(select 1 from public.cfb_postseason_games_2026 x where x.id=k.id and x.contest=p_contest)) then raise exception 'invalid_game'; end if;
 for g in select * from public.cfb_postseason_games_2026 where contest=p_contest and p_picks ? id order by position loop
  if p_contest='bowl' and clock_timestamp()>=g.kickoff_at then raise exception 'bowl_locked'; end if;
  v_team:=p_picks->>g.id;
  a:=coalesce(g.team_a,p_picks->>g.from_a); b:=coalesce(g.team_b,p_picks->>g.from_b);
  if jsonb_typeof(p_picks->g.id)<>'string' or v_team is null or a is null or b is null or v_team not in (a,b) then raise exception 'invalid_team'; end if;
  insert into public.cfb_postseason_picks_2026(profile_id,game_id,team) values(v_profile,g.id,v_team)
  on conflict(profile_id,game_id) do update set team=excluded.team;
 end loop;
 return public.get_cfb_postseason_2026();
end; $$;
revoke all on function public.get_cfb_postseason_2026(),public.save_cfb_postseason_2026(text,jsonb) from public,anon,authenticated;
grant execute on function public.get_cfb_postseason_2026(),public.save_cfb_postseason_2026(text,jsonb) to authenticated;
notify pgrst,'reload schema';
