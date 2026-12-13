-- Run only on a freshly migrated database. All fixtures roll back.
begin;
do $proof$
declare owner_id uuid:=gen_random_uuid(); member_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
 subject_id bigint; test_card bigint; test_variant bigint; wish_id uuid; subject_req uuid; assigned_copy bigint; denied boolean; extra_cards bigint[];
begin
 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_user_meta_data)
 select id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',id::text||'@crowns-fixture.example','',now(),now(),now(),'{}'::jsonb
 from unnest(array[owner_id,member_id,other_id]) id;
 insert into public.profiles(id,display_name,normalized_name,initials) values
 (owner_id,'Crowns QA Owner','CROWNS QA OWNER','CO'),(member_id,'Crowns QA Collector','CROWNS QA COLLECTOR','CC'),(other_id,'Crowns QA Other','CROWNS QA OTHER','OT');
 insert into public.crowns_owners(profile_id) values(owner_id);
 update public.crowns_release set public_enabled=true where singleton;
 insert into public.crowns_subjects(name) values('Crowns QA Subject') returning id into subject_id;
 insert into public.crowns_cards(subject_id,series_slug,release_year,subject_number,title,status,front_path,back_path)
 values(subject_id,'classic-base',2026,999999,'Crowns QA Card','finished','qa/front.png','qa/back.png') returning id into test_card;
 insert into public.crowns_variants(card_id,name,serial_limit,signature_one_of_one,status,front_path,back_path)
 values(test_card,'QA 1/1',1,true,'finished','qa/vfront.png','qa/vback.png') returning id into test_variant;
 if has_table_privilege('anon','public.crowns_requests','SELECT') or has_function_privilege('anon','public.crowns_fulfill_request(uuid,integer)','EXECUTE') then raise exception 'Anonymous access';end if;
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 execute 'set local role authenticated';
 insert into public.crowns_requests(profile_id,kind,card_id,variant_id) values(member_id,'wishlist',test_card,test_variant) returning id into wish_id;
 insert into public.crowns_requests(profile_id,kind,subject_name,note) values(member_id,'subject','QA new subject','Optional idea') returning id into subject_req;
 denied:=false;
 begin insert into public.crowns_requests(profile_id,kind,card_id,variant_id) values(member_id,'wishlist',test_card,test_variant);
 exception when unique_violation then denied:=true;end;
 if not denied then raise exception 'Duplicate pending wish accepted';end if;
 denied:=false;
 begin perform public.crowns_fulfill_request(wish_id,1);
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Member can fulfill own request';end if;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if exists(select 1 from public.crowns_requests where id in(wish_id,subject_req)) then raise exception 'Private requests leaked';end if;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 if (select count(*) from public.crowns_requests where id in(wish_id,subject_req))<>2 then raise exception 'Owner cannot see requests';end if;
 assigned_copy:=public.crowns_fulfill_request(wish_id,1);
 if not exists(select 1 from public.crowns_collection_cards where copy_id=assigned_copy and profile_id=member_id and variant_id=test_variant and serial_number=1) then raise exception 'Exact edition not assigned';end if;
 update public.crowns_requests set status='reviewed' where id=subject_req;
 if not exists(select 1 from public.crowns_requests where id=wish_id and status='fulfilled' and fulfilled_copy_id=assigned_copy) then raise exception 'Wishlist not resolved';end if;
 execute 'reset role';
 if (select count(*) from private.notification_groups where recipient_profile_id=owner_id and kind='crowns_request_received' and priority='in_app' and read_at is null and aggregation_key in('crowns-request:'||wish_id,'crowns-request:'||subject_req))<>2 then raise exception 'Missing private unread owner alerts';end if;
 if exists(select 1 from private.notification_groups where recipient_profile_id in(member_id,other_id) and aggregation_key in('crowns-request:'||wish_id,'crowns-request:'||subject_req)) then raise exception 'Request alerts leaked';end if;
 -- Cross the former combined daily cap with both kinds of distinct requests.
 with fixtures as (
  insert into public.crowns_cards(subject_id,series_slug,release_year,subject_number,title,status,front_path,back_path)
  select subject_id,'classic-base',2026,990000+n,'Crowns QA Additional '||n,'finished','qa/front.png','qa/back.png' from generate_series(1,13) n returning id
 ) select array_agg(id) into extra_cards from fixtures;
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 execute 'set local role authenticated';
 insert into public.crowns_requests(profile_id,kind,subject_name)
 select member_id,'subject','QA additional subject '||n from generate_series(1,13) n;
 insert into public.crowns_requests(profile_id,kind,card_id)
 select member_id,'wishlist',id from unnest(extra_cards) id;
 if (select count(*) from public.crowns_requests where profile_id=member_id and kind='wishlist')<>14 then raise exception 'Unlimited wishlist regression';end if;
 if (select count(*) from public.crowns_requests where profile_id=member_id and kind='subject')<>14 then raise exception 'Unlimited subject regression';end if;
 denied:=false;
 begin insert into public.crowns_requests(profile_id,kind,subject_name) values(member_id,'subject','QA additional subject 1');
 exception when unique_violation then denied:=true;end;
 if not denied then raise exception 'Duplicate pending subject accepted';end if;
 execute 'reset role';
end $proof$;
rollback;
