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
end;
$proof$;
rollback;
