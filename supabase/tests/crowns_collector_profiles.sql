-- Fresh-database proof: no fixture records persist.
begin;
do $proof$
declare owner_id uuid:=gen_random_uuid(); member_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
 subject_id bigint; test_card bigint; test_variant bigint; wish_id uuid; subject_req uuid; assigned_copy bigint; denied boolean;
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

 if has_table_privilege('anon','public.crowns_shared_cards','SELECT') or has_table_privilege('anon','public.crowns_shared_collectors','SELECT') then raise exception 'Anonymous exhibition access';end if;
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 execute 'set local role authenticated';
 assigned_copy:=public.crowns_confirm_collection_card(member_id,test_card,test_variant,1);
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 insert into public.crowns_rushmore(profile_id,slot,copy_id) values(member_id,3,assigned_copy);
 insert into public.crowns_requests(profile_id,kind,subject_name,note) values(member_id,'subject','QA private suggestion','Private note') returning id into subject_req;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if exists(select 1 from public.crowns_shared_cards where profile_id=member_id) or exists(select 1 from public.crowns_shared_collectors where profile_id=member_id) then raise exception 'Default private collection leaked';end if;
 denied:=false;
 begin insert into public.crowns_collector_visibility(profile_id,shared) values(member_id,true);
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Other member could publish collection';end if;
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 insert into public.crowns_collector_visibility(profile_id,shared) values(member_id,true);
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if not exists(select 1 from public.crowns_shared_collectors where profile_id=member_id and card_count=1 and rushmore_count=1) then raise exception 'Collector summary missing';end if;
 if not exists(select 1 from public.crowns_shared_cards where profile_id=member_id and card_id=test_card and variant_id=test_variant and serial_number=1 and rushmore_slot=3) then raise exception 'Shared edition or slot incorrect';end if;
 if exists(select 1 from public.crowns_collection_cards where profile_id=member_id) or exists(select 1 from public.crowns_collection_ownership where profile_id=member_id) or exists(select 1 from public.crowns_rushmore where profile_id=member_id) or exists(select 1 from public.crowns_requests where id=subject_req) then raise exception 'Sharing exposed private records';end if;
 update public.crowns_collector_visibility set shared=false where profile_id=member_id;
 if not exists(select 1 from public.crowns_shared_collectors where profile_id=member_id) then raise exception 'Other member changed visibility';end if;
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 update public.crowns_collector_visibility set shared=false where profile_id=member_id;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if exists(select 1 from public.crowns_shared_collectors where profile_id=member_id) or exists(select 1 from public.crowns_shared_cards where profile_id=member_id) then raise exception 'Revoked sharing remained readable';end if;
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 update public.crowns_collector_visibility set shared=true where profile_id=member_id;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 delete from public.crowns_collection_ownership where copy_id=assigned_copy;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if not exists(select 1 from public.crowns_shared_collectors where profile_id=member_id and card_count=0 and rushmore_count=0) or exists(select 1 from public.crowns_shared_cards where profile_id=member_id) then raise exception 'Revoked ownership did not clear public display';end if;
 execute 'reset role';
 update public.crowns_release set public_enabled=false where singleton;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 execute 'set local role authenticated';
 if exists(select 1 from public.crowns_shared_collectors where profile_id=member_id) then raise exception 'Closed catalog leaked collector exhibition';end if;
 execute 'reset role';
end $proof$;
rollback;
