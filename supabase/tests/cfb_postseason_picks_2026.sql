\set ON_ERROR_STOP on
begin;
select set_config('request.jwt.claim.role','service_role',true);
do $proof$
declare a uuid:=extensions.gen_random_uuid(); b uuid:=extensions.gen_random_uuid(); snapshot jsonb; blocked boolean:=false;
begin
 if (select count(*) from public.cfb_postseason_games_2026 where contest='bowl')<>36 or
    (select count(*) from public.cfb_postseason_games_2026 where contest='cfp')<>11 then raise exception 'Incomplete schedule'; end if;
 if (select sum(points) from public.cfb_postseason_games_2026 where contest='cfp')<>28 then raise exception 'Incorrect bracket scoring'; end if;
 if has_table_privilege('authenticated','public.cfb_postseason_picks_2026','SELECT') or
    has_table_privilege('authenticated','public.cfb_postseason_picks_2026','UPDATE') or
    has_function_privilege('anon','public.save_cfb_postseason_2026(text,jsonb)','EXECUTE') then raise exception 'Invalid access'; end if;
 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_user_meta_data)
 values(a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','cfb-proof-a@octagon-hq.app','',now(),now(),now(),'{}'),
 (b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','cfb-proof-b@octagon-hq.app','',now(),now(),now(),'{}');
 perform public.register_unclaimed_pin_profile(a,'CFB Proof A','CA');
 perform public.register_unclaimed_pin_profile(b,'CFB Proof B','CB');
 update public.cfb_postseason_games_2026 set kickoff_at=clock_timestamp()+interval '1 day' where id='b1';
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claim.sub',a::text,true);
 snapshot:=public.save_cfb_postseason_2026('bowl','{"b1":"Kennesaw State Owls"}');
 if snapshot->'picks'<>'{"b1":"Kennesaw State Owls"}'::jsonb then raise exception 'Saved pick did not round-trip'; end if;
 if not exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text and x->>'contest'='bowl' and x->>'completed'='1' and x->'revealed_picks'='{}'::jsonb and x->>'points'='0' and x->>'settled'='0') then raise exception 'Pre-lock bowl progress missing or choice revealed'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 snapshot:=public.get_cfb_postseason_2026();
 if snapshot->'picks'<>'{}'::jsonb then raise exception 'Private picks leaked'; end if;
 if not exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text and x->>'contest'='bowl' and x->>'completed'='1' and x->'revealed_picks'='{}'::jsonb) then raise exception 'Other member cannot see safe pre-lock progress'; end if;
 begin
  perform public.save_cfb_postseason_2026('bowl','{"b1":"Georgia Bulldogs"}');
 exception when others then blocked:=true;
 end;
 if not blocked then raise exception 'Invalid team accepted'; end if;
 blocked:=false;
 begin
  perform public.save_cfb_postseason_2026('cfp','{"r1":"Texas Longhorns"}');
 exception when others then blocked:=true;
 end;
 if not blocked then raise exception 'Incomplete bracket accepted'; end if;
 update public.cfb_postseason_games_2026 set kickoff_at=clock_timestamp()-interval '1 day',winner='Kennesaw State Owls',source_event_id='espn:proof',winner_score=31,loser_score=0 where id='b1';
 perform set_config('request.jwt.claim.sub',a::text,true);
 blocked:=false;
 begin
  perform public.save_cfb_postseason_2026('bowl','{"b1":"Tulsa Golden Hurricane"}');
 exception when others then blocked:=true;
 end;
 if not blocked then raise exception 'Post-kickoff pick accepted'; end if;
 if not exists(select 1 from jsonb_array_elements(public.get_cfb_postseason_2026()->'games') x where x->>'id'='b1' and x->>'winner_score'='31' and x->>'loser_score'='0') then raise exception 'Verified score missing from authorized snapshot'; end if;
 begin
  update public.cfb_postseason_games_2026 set loser_score=null where id='b1';
  raise exception 'Incomplete final score accepted';
 exception when check_violation then null;
 end;
 if not exists(select 1 from jsonb_array_elements(public.get_cfb_postseason_2026()->'standings') x where x->>'profile_id'=a::text and x->>'points'='1') then raise exception 'Settlement not scored'; end if;
 -- Another member sees only server-locked bowl picks, not upcoming picks.
 update public.cfb_postseason_games_2026 set kickoff_at=clock_timestamp()+interval '1 day' where id='b2';
 perform public.save_cfb_postseason_2026('bowl','{"b2":"North Texas Mean Green"}');
 insert into public.cfb_postseason_picks_2026(profile_id,game_id,team) values(a,'r1','Texas Longhorns');
 perform set_config('request.jwt.claim.sub',b::text,true);
 snapshot:=public.get_cfb_postseason_2026();
 if snapshot->'picks'<>'{}'::jsonb then raise exception 'Viewer private picks contaminated'; end if;
 if not exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text and x->>'contest'='bowl' and x->>'completed'='2' and x->'revealed_picks'='{"b1":"Kennesaw State Owls"}'::jsonb) then raise exception 'Bowl reveal leaked future picks or omitted locked picks'; end if;
 if now()<'2026-12-19T01:00:00Z' then
  if not exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text and x->>'contest'='cfp' and x->>'completed'='1' and x->'revealed_picks'='{}'::jsonb and x->>'points'='0' and x->>'settled'='0') then raise exception 'CFP progress missing or predictions revealed before bracket lock'; end if;
 else
  if not exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text and x->>'contest'='cfp' and x->'revealed_picks'->>'r1'='Texas Longhorns') then raise exception 'CFP predictions missing after bracket lock'; end if;
 end if;
end;
$proof$;

-- Verify role restrictions and idempotency without dispatching real messages.
do $feed_proof$
declare a uuid:=extensions.gen_random_uuid(); notice_count integer;
begin
 if has_function_privilege('anon','public.claim_cfb_postseason_feed_2026()','EXECUTE')
 or has_function_privilege('authenticated','public.dispatch_cfb_postseason_notifications_2026(timestamptz)','EXECUTE')
 or has_table_privilege('authenticated','public.cfb_postseason_feed_2026','UPDATE') then raise exception 'Feed is not service-only'; end if;
 perform set_config('request.jwt.claim.role','service_role',true);
 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_user_meta_data)
 values(a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','cfb-feed-proof@login.octagon-hq.app','',now(),now(),now(),'{}');
 perform public.register_unclaimed_pin_profile(a,'CFB Feed Proof','FP');
 insert into private.profile_pin_credentials(profile_id,internal_email,pin_hash,failed_attempts,pin_updated_at) values(a,'cfb-feed-proof@login.octagon-hq.app','test-hash',0,now());
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-08T14:00:00Z');
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-08T14:05:00Z');
 select count(*) into notice_count from private.notification_events where recipient_profile_id=a and source_key='cfb-postseason-2026:launch';
 if notice_count<>1 then raise exception 'Postseason notification was not idempotent'; end if;
 if not exists(select 1 from private.notification_groups where recipient_profile_id=a and route='/football/picks?competition=bowl') then raise exception 'Postseason launch deep link missing'; end if;
 if private.notification_push_scope('football_picks_open','/football/picks?competition=bowl','','')<>array['football']::text[] then raise exception 'Incorrect push scope'; end if;
end;
$feed_proof$;

do $preview_proof$
begin
 if has_function_privilege('anon','public.claim_cfb_postseason_preview_2026()','EXECUTE')
 or has_function_privilege('authenticated','public.claim_cfb_postseason_preview_2026()','EXECUTE') then
 raise exception 'Preview claim must remain service-only'; end if;
 if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='cfb_postseason_feed_2026' and column_name='preview_checked_at') then raise exception 'Independent preview throttle missing'; end if;
end;
$preview_proof$;

-- Exercise the actual producer against the complete canonical schedule.
do $notification_proof$
declare
 a uuid:=extensions.gen_random_uuid(); b uuid:=extensions.gen_random_uuid();
 game record; start_key text; game_count integer; notification_body text;
begin
 perform set_config('request.jwt.claim.role','service_role',true);
 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_user_meta_data)
 values(a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','cfb-notice-a@login.octagon-hq.app','',now(),now(),now(),'{}'),
 (b,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','cfb-notice-b@login.octagon-hq.app','',now(),now(),now(),'{}');
 perform public.register_unclaimed_pin_profile(a,'CFB Notice A','NA');
 perform public.register_unclaimed_pin_profile(b,'CFB Notice B','NB');
 insert into private.profile_pin_credentials(profile_id,internal_email,pin_hash,failed_attempts,pin_updated_at)
 values(a,'cfb-notice-a@login.octagon-hq.app','test-hash',0,now()),(b,'cfb-notice-b@login.octagon-hq.app','test-hash',0,now());
 -- A saved complete bracket suppresses reminders; an empty one receives both.
 for game in select g.* from public.cfb_postseason_games_2026 g where g.contest='cfp' order by g.position loop
  insert into public.cfb_postseason_picks_2026(profile_id,game_id,team)
  values(a,game.id,coalesce(game.team_a,(select p.team from public.cfb_postseason_picks_2026 p where p.profile_id=a and p.game_id=game.from_a)));
 end loop;
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-18T00:59:00Z');
 if exists(select 1 from private.notification_events where recipient_profile_id=b and source_key='cfb-postseason-2026:cfp-lock-24h') then raise exception 'Early bracket reminder'; end if;
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-18T01:00:00Z');
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-18T01:05:00Z');
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-18T21:00:00Z');
 if (select count(*) from private.notification_events where recipient_profile_id=b and source_key in ('cfb-postseason-2026:cfp-lock-24h','cfb-postseason-2026:cfp-lock'))<>2 then raise exception 'Missing or duplicated bracket reminder'; end if;
 if exists(select 1 from private.notification_events where recipient_profile_id=a and source_key in ('cfb-postseason-2026:cfp-lock-24h','cfb-postseason-2026:cfp-lock')) then raise exception 'Completed bracket received reminder'; end if;
 if exists(select 1 from private.notification_events where recipient_profile_id=b and source_key='cfb-postseason-2026:cfp-revealed') then raise exception 'Early bracket reveal notification'; end if;

 -- A populated bowl day suppresses reminder for A; B receives exactly one.
 insert into public.cfb_postseason_picks_2026(profile_id,game_id,team)
 select a,g.id,g.team_a from public.cfb_postseason_games_2026 g
 where g.contest='bowl' and (g.kickoff_at at time zone 'America/Chicago')::date='2026-12-29';
 select min(g.kickoff_at) into game from public.cfb_postseason_games_2026 g where g.contest='bowl' and (g.kickoff_at at time zone 'America/Chicago')::date='2026-12-29';
 perform public.dispatch_cfb_postseason_notifications_2026(game.min-interval '4 hours');
 perform public.dispatch_cfb_postseason_notifications_2026(game.min-interval '3 hours 55 minutes');
 if (select count(*) from private.notification_events where recipient_profile_id=b and source_key='cfb-postseason-2026:bowl-day:2026-12-29')<>1 then raise exception 'Missing or duplicate bowl-day reminder'; end if;
 if exists(select 1 from private.notification_events where recipient_profile_id=a and source_key='cfb-postseason-2026:bowl-day:2026-12-29') then raise exception 'Completed bowl day received reminder'; end if;

 -- All eleven CFP kickoffs and the Pop-Tarts Bowl: no early alert, one at one hour.
 for game in select g.* from public.cfb_postseason_games_2026 g where g.contest='cfp' or g.label='Pop-Tarts Bowl' order by g.kickoff_at loop
  start_key:='cfb-postseason-2026:game-start:'||game.id;
  perform public.dispatch_cfb_postseason_notifications_2026(game.kickoff_at-interval '61 minutes');
  if exists(select 1 from private.notification_events where recipient_profile_id=b and source_key=start_key) then raise exception 'Early kickoff alert for %',game.id; end if;
  perform public.dispatch_cfb_postseason_notifications_2026(game.kickoff_at-interval '1 hour');
  perform public.dispatch_cfb_postseason_notifications_2026(game.kickoff_at-interval '55 minutes');
  if (select count(*) from private.notification_events where recipient_profile_id=b and source_key=start_key)<>1 then raise exception 'Missing or duplicate kickoff alert for %',game.id; end if;
  if not exists(select 1 from private.notification_groups g where g.recipient_profile_id=b and g.aggregation_key=start_key and g.kind='football_gotw_starting' and g.route='/football/picks?competition='||game.contest) then raise exception 'Incorrect kickoff route for %',game.id; end if;
 end loop;
 select count(*) into game_count from private.notification_events where recipient_profile_id=b and source_key like 'cfb-postseason-2026:game-start:%';
 if game_count<>12 then raise exception 'Incorrect marquee kickoff count: %',game_count; end if;
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-19T01:00:00Z');
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-19T01:05:00Z');
 if (select count(*) from private.notification_events where recipient_profile_id=b and source_key='cfb-postseason-2026:cfp-revealed')<>1 then raise exception 'Missing or duplicate bracket reveal'; end if;

 -- Results must wait for every game in the round, and are personalized to entrants.
 update public.cfb_postseason_games_2026 g set winner=g.team_a,source_event_id='notice-proof:'||g.id where g.contest='cfp' and g.points=1 and g.id<>'r4';
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-20T05:00:00Z');
 if exists(select 1 from private.notification_events where recipient_profile_id=a and source_key='cfb-postseason-2026:recap:cfp:1') then raise exception 'Incomplete round recap'; end if;
 update public.cfb_postseason_games_2026 g set winner=g.team_a,source_event_id='notice-proof:'||g.id where g.id='r4';
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-20T05:05:00Z');
 perform public.dispatch_cfb_postseason_notifications_2026('2026-12-20T05:10:00Z');
 if (select count(*) from private.notification_events where recipient_profile_id=a and source_key='cfb-postseason-2026:recap:cfp:1')<>1 then raise exception 'Missing or duplicate round recap'; end if;
 select summary into notification_body from private.notification_groups where recipient_profile_id=a and aggregation_key='cfb-postseason-2026:recap:cfp:1';
 if notification_body not like '%4 of 4 winners. 4 points%' then raise exception 'Incorrect personal round results: %',notification_body; end if;
 if exists(select 1 from private.notification_events where recipient_profile_id=b and source_key like 'cfb-postseason-2026:recap:%') then raise exception 'Nonentrant received recap'; end if;
 -- Complete each subsequent round using the submitted valid bracket.
 update public.cfb_postseason_games_2026 g set winner=p.team,source_event_id='notice-proof:'||g.id
 from public.cfb_postseason_picks_2026 p where p.profile_id=a and g.id=p.game_id and g.contest='cfp' and g.points>1;
 perform public.dispatch_cfb_postseason_notifications_2026('2027-01-26T06:00:00Z');
 perform public.dispatch_cfb_postseason_notifications_2026('2027-01-26T06:05:00Z');
 if (select count(*) from private.notification_events where recipient_profile_id=a and source_key like 'cfb-postseason-2026:recap:cfp:%')<>4 then raise exception 'CFP must have exactly four result notices'; end if;
 if not exists(select 1 from private.notification_groups where recipient_profile_id=a and aggregation_key='cfb-postseason-2026:recap:cfp:8' and title='CFP Bracket · You are the champion!' and summary like '%28 total points%') then raise exception 'Incorrect final champion notification'; end if;
 update public.cfb_postseason_games_2026 g set winner=g.team_a,source_event_id='notice-bowl:'||g.id where g.contest='bowl' and g.winner is null;
 perform public.dispatch_cfb_postseason_notifications_2026('2027-01-26T06:10:00Z');
 perform public.dispatch_cfb_postseason_notifications_2026('2027-01-26T06:15:00Z');
 if (select count(*) from private.notification_events where recipient_profile_id=a and source_key='cfb-postseason-2026:recap:bowl:0')<>1 then raise exception 'Missing or duplicate Bowl Mania final recap'; end if;
 if exists(select 1 from private.notification_events where recipient_profile_id=b and source_key like 'cfb-postseason-2026:recap:%') then raise exception 'Nonentrant received final results'; end if;
end;
$notification_proof$;


-- Exercise the emergency late-entry RPC while the real recovery window is active.
-- Outside that one-time window, verify the old deadline still prevents entry.
do $late_proof$
declare a uuid:=extensions.gen_random_uuid(); g record; picks jsonb:='{}'; snap jsonb;
begin
 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_user_meta_data)
 values(a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','cfb-late-proof@octagon-hq.app','',now(),now(),now(),'{}');
 perform public.register_unclaimed_pin_profile(a,'CFB Late Proof','LP');
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claim.sub',a::text,true);
 for g in select * from public.cfb_postseason_games_2026 where contest='cfp' order by position loop
  picks:=picks||jsonb_build_object(g.id,coalesce(g.team_a,picks->>g.from_a));
 end loop;
 if clock_timestamp()>='2026-12-19T01:00:00Z' and clock_timestamp()<'2026-12-19T20:30:00Z' then
  update public.cfb_postseason_games_2026 set winner=null,source_event_id=null,winner_score=null,loser_score=null,kickoff_at=clock_timestamp()+interval '1 day' where contest='cfp';
  update public.cfb_postseason_games_2026 set winner=team_a,winner_score=28,loser_score=14,source_event_id='late-proof:r2',kickoff_at=clock_timestamp()-interval '2 hours' where id='r2';
  update public.cfb_postseason_games_2026 set kickoff_at=clock_timestamp()-interval '1 minute' where id='r3';
  snap:=public.save_cfb_postseason_2026('cfp',picks);
  if snap->'picks' ? 'r2' or snap->'picks' ? 'r3' or (select count(*) from jsonb_object_keys(snap->'picks'))<>9 then raise exception 'Late entry stored a started game or omitted eligible picks'; end if;
  if not exists(select 1 from jsonb_array_elements(snap->'standings') x where x->>'profile_id'=a::text and x->>'contest'='cfp' and x->>'points'='0' and x->>'completed'='9') then raise exception 'Late entry incorrectly received points'; end if;
  begin
   perform public.save_cfb_postseason_2026('cfp',picks);
   raise exception 'Existing late entry unexpectedly reopened';
  exception when others then
   if sqlerrm<>'bracket_locked' then raise; end if;
  end;
 elsif clock_timestamp()>='2026-12-19T20:30:00Z' then
  begin
   perform public.save_cfb_postseason_2026('cfp',picks);
   raise exception 'Expired recovery window accepted a new entry';
  exception when others then
   if sqlerrm<>'bracket_locked' then raise; end if;
  end;
 end if;
end;
$late_proof$;

rollback;
