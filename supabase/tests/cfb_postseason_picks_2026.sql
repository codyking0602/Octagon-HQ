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
 if exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text) then raise exception 'Unlocked entry revealed'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.get_cfb_postseason_2026()->'picks'<>'{}'::jsonb then raise exception 'Private picks leaked'; end if;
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
 update public.cfb_postseason_games_2026 set kickoff_at=clock_timestamp()-interval '1 day',winner='Kennesaw State Owls',source_event_id='espn:proof' where id='b1';
 perform set_config('request.jwt.claim.sub',a::text,true);
 blocked:=false;
 begin
  perform public.save_cfb_postseason_2026('bowl','{"b1":"Tulsa Golden Hurricane"}');
 exception when others then blocked:=true;
 end;
 if not blocked then raise exception 'Post-kickoff pick accepted'; end if;
 if not exists(select 1 from jsonb_array_elements(public.get_cfb_postseason_2026()->'standings') x where x->>'profile_id'=a::text and x->>'points'='1') then raise exception 'Settlement not scored'; end if;
 -- Another member sees only server-locked bowl picks, not upcoming picks.
 update public.cfb_postseason_games_2026 set kickoff_at=clock_timestamp()+interval '1 day' where id='b2';
 perform public.save_cfb_postseason_2026('bowl','{"b2":"North Texas Mean Green"}');
 insert into public.cfb_postseason_picks_2026(profile_id,game_id,team) values(a,'r1','Texas Longhorns');
 perform set_config('request.jwt.claim.sub',b::text,true);
 snapshot:=public.get_cfb_postseason_2026();
 if snapshot->'picks'<>'{}'::jsonb then raise exception 'Viewer private picks contaminated'; end if;
 if not exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text and x->>'contest'='bowl' and x->'revealed_picks'='{"b1":"Kennesaw State Owls"}'::jsonb) then raise exception 'Bowl reveal leaked future picks or omitted locked picks'; end if;
 if now()<'2026-12-19T01:00:00Z' then
  if exists(select 1 from jsonb_array_elements(snapshot->'standings') x where x->>'profile_id'=a::text and x->>'contest'='cfp') then raise exception 'CFP predictions revealed before bracket lock'; end if;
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
rollback;
