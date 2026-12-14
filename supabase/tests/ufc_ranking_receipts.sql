begin;
select set_config('request.jwt.claim.role','service_role',true);
do $$
declare
  baseline jsonb := (select ranks from private.skcs_published_order);
  swapped jsonb := baseline || '{"damian-pinas":7,"bilal-hasan":4}';
  cards jsonb := '{"event/ufc-335":"UFC 335 results"}';
begin
  if has_function_privilege('authenticated','public.sync_ufc_ranking_notices(text,jsonb,jsonb)','execute')
    then raise exception 'member writer'; end if;
  if public.sync_ufc_ranking_notices(repeat('a',40),baseline,cards) <> 0 then raise exception 'initial receipt'; end if;
  if public.sync_ufc_ranking_notices(repeat('a',40),baseline,cards) <> 0 then raise exception 'replay'; end if;
  if public.sync_ufc_ranking_notices(repeat('b',40),baseline,cards) <> 0 then raise exception 'unrelated release'; end if;
  if public.sync_ufc_ranking_notices(repeat('c',40),swapped,cards) <> 0 then raise exception 'swap'; end if;
  if public.sync_ufc_ranking_notices(repeat('d',40),swapped,cards) <> 0 then raise exception 'duplicate swap'; end if;
  if (select count(*) from private.ufc_ranking_publications where receipt like 'fighter-watchlist:%') <> 0
    then raise exception 'unexpected SKCS publication'; end if;
end $$;
rollback;

begin;
do $$
declare
  member uuid := gen_random_uuid();
  baseline jsonb := (select ranks from private.skcs_published_order);
  fixture jsonb := jsonb_build_array(jsonb_build_object('sha',repeat('a',40),'edition','proof',
    'event','UFC proof','fighters','[{"slug":"fighter","rank":1,"board":"women"}]'::jsonb,
    'changes','[{"slug":"fighter"}]'::jsonb));
begin
  if has_function_privilege('authenticated','public.publish_ufc_ranking_update(text,jsonb,jsonb,text,jsonb)','execute')
    or has_function_privilege('anon','public.record_ufc_reveal(text,text)','execute')
    or has_table_privilege('authenticated','private.ufc_reveal_views','select') then raise exception 'unsafe privileges'; end if;
  perform set_config('request.jwt.claim.role','service_role',true);
  perform public.publish_ufc_ranking_update(repeat('a',40),baseline,'{}',null,fixture);
  perform public.publish_ufc_ranking_update(repeat('a',40),baseline,'{}',null,fixture);
  perform public.publish_ufc_ranking_update(repeat('b',40),baseline,'{}',repeat('a',40),'[]');
  if jsonb_array_length(public.ufc_ranking_history()) <> 1
    or public.last_ufc_ranking_snapshot()->>'sha' <> repeat('a',40) then raise exception 'snapshot replay'; end if;
  insert into auth.users(id,email) values(member,member::text||'@ranking.example');
  insert into public.profiles(id,display_name,normalized_name,initials) values(member,'Ranking QA','RANKING QA','RQ');
  if public.sync_ufc_ranking_notices(repeat('c',40),baseline,
    '{"event/proof":{"title":"New No. 1","summary":"Proof recap","edition":"proof"}}') <> 0
    then raise exception 'unexpected automatic notice'; end if;
  if exists(select 1 from private.notification_groups where recipient_profile_id=member and kind='ranking_refresh_available')
    then raise exception 'automatic notice leaked'; end if;
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claim.sub',member::text,true);
  execute 'set local role authenticated';
  if public.record_ufc_reveal('unknown','start') then raise exception 'unknown edition'; end if;
  if not public.record_ufc_reveal('proof','start') then raise exception 'start'; end if;
  if public.record_ufc_reveal('proof','start') then raise exception 'duplicate'; end if;
  if not public.record_ufc_reveal('proof','skipped') then raise exception 'skip'; end if;
  if not public.record_ufc_reveal('proof','completed') then raise exception 'replay'; end if;
  if public.record_ufc_reveal('proof','skipped') then raise exception 'downgrade'; end if;
end $$;
rollback;

begin;
select set_config('request.jwt.claim.role','service_role',true);
do $$
declare
  member uuid:=gen_random_uuid();
  board jsonb:='[{"slug":"fighter","rank":1,"board":"women","ovr":90,"rawScore":40,"events":[]}]'::jsonb;
  fixture jsonb;
  ranks jsonb:=(select ranks from private.skcs_published_order);
  draft jsonb;
  stale jsonb;
  receipt jsonb;
  old_group uuid;
  push jsonb;
begin
  fixture:=jsonb_build_array(jsonb_build_object('sha',repeat('e',40),'edition','ufc-335','event','UFC 335',
    'fighters',board,'changes','[{"slug":"fighter","rank":1,"board":"women","previous":null,"movement":0,"ovr":90}]'::jsonb));
  if has_function_privilege('anon','public.publish_ufc_reveal(text)','execute') or has_table_privilege('authenticated','private.ufc_reveal_broadcasts','select') then raise exception 'unsafe permissions'; end if;
  perform public.publish_ufc_ranking_update(repeat('e',40),ranks,'{"event/ufc-335":"Proof"}',null,fixture);
  if (select count(*) from private.ufc_reveal_broadcasts)<>0 then raise exception 'automatic broadcast'; end if;
  insert into auth.users(id,email) values(member,member::text||'@ranking.example');
  insert into public.profiles(id,display_name,normalized_name,initials) values(member,'Ranking QA','RANKING QA','RQ');
  perform private.publish_notification_to_profile(member,'ranking-refresh:event/ufc-335','ranking-refresh:event/ufc-335','ranking_refresh_available','Original','Original recap','/?rankings-reveal=ufc-335','WATCH REVEAL',now()-interval '1 day');
  select id into strict old_group from private.notification_groups where recipient_profile_id=member and aggregation_key='ranking-refresh:event/ufc-335';
  update private.notification_groups set read_at=now() where id=old_group;
  insert into private.ufc_reveal_views(member,edition,outcome,finished_at) values(member,'ufc-335','completed',now());
  stale:=public.preview_ufc_reveal();
  perform public.sync_ufc_ranking_notices(repeat('f',40),ranks||'{"damian-pinas":7,"bilal-hasan":4}','{}');
  begin perform public.publish_ufc_reveal(stale->>'token'); raise exception 'stale preview allowed'; exception when others then if sqlerrm<>'preview changed; refresh before publishing' then raise; end if; end;
  perform public.sync_ufc_ranking_notices(repeat('9',40), ranks, '{}');
  draft:=public.preview_ufc_reveal();
  if draft->'edition'->>'id'<>'ufc-335-v2' or jsonb_array_length(draft->'edition'->'skcs')<>2 then raise exception 'incorrect inaugural draft'; end if;
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claim.sub',member::text,true);
  begin perform public.publish_ufc_reveal(draft->>'token'); raise exception 'nonowner allowed'; exception when others then if sqlerrm<>'owner required' then raise; end if; end;
  perform set_config('request.jwt.claim.role','service_role',true);
  receipt:=public.publish_ufc_reveal(draft->>'token');
  if receipt->>'id'<>'ufc-335-v2' or receipt->>'created'<>'true' then raise exception 'publication failed'; end if;
  if (public.publish_ufc_reveal(draft->>'token')->>'created')<>'false' then raise exception 'duplicate release'; end if;
  if (select count(*) from private.notification_groups where id=old_group and read_at is null and priority='push_candidate' and route='/?rankings-reveal=ufc-335-v2' and title='The Rankings Reveal' and summary='UFC 335 · All-Time Rankings & SKCS')<>1 then raise exception 'notification not refreshed'; end if;
  if private.notification_push_scope('rankings_reveal_published','/?rankings-reveal=ufc-335-v2','ranking-refresh:event/ufc-335','UFC 335')<>array['ufc'] then raise exception 'wrong sport'; end if;
  insert into private.notification_push_sports(profile_id,ufc,football,mlb,nba) values(member,true,false,false,false)
    on conflict(profile_id) do update set ufc=true;
  push:=private.notification_push_selection(member,'rankings_reveal_published','/?rankings-reveal=ufc-335-v2','ranking-refresh:event/ufc-335','UFC 335');
  if not (push->>'allowed')::boolean then raise exception 'opt-in failed'; end if;
  update private.notification_push_sports set ufc=false where profile_id=member;
  push:=private.notification_push_selection(member,'rankings_reveal_published','/?rankings-reveal=ufc-335-v2','ranking-refresh:event/ufc-335','UFC 335');
  if (push->>'allowed')::boolean then raise exception 'mute ignored'; end if;
  if public.preview_ufc_reveal() is not null then raise exception 'duplicate draft'; end if;
  perform set_config('request.jwt.claim.role','authenticated',true);
  if not public.record_ufc_reveal('ufc-335-v2','start') then raise exception 'new edition already seen'; end if;
  if public.record_ufc_reveal('ufc-335-v2','start') then raise exception 'duplicate view'; end if;
  if not public.record_ufc_reveal('ufc-335-v2','completed') then raise exception 'completion'; end if;
  if (select count(*) from private.ufc_reveal_views where edition in ('ufc-335','ufc-335-v2') and private.ufc_reveal_views.member=current_setting('request.jwt.claim.sub')::uuid)<2 then raise exception 'old viewing record lost'; end if;
end $$;
rollback;
