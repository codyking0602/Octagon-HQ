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
  if public.sync_ufc_ranking_notices(repeat('a',40),baseline,cards) <> 1 then raise exception 'initial receipt'; end if;
  if public.sync_ufc_ranking_notices(repeat('a',40),baseline,cards) <> 0 then raise exception 'replay'; end if;
  if public.sync_ufc_ranking_notices(repeat('b',40),baseline,cards) <> 0 then raise exception 'unrelated release'; end if;
  if public.sync_ufc_ranking_notices(repeat('c',40),swapped,cards) <> 1 then raise exception 'swap'; end if;
  if public.sync_ufc_ranking_notices(repeat('d',40),swapped,cards) <> 0 then raise exception 'duplicate swap'; end if;
  if (select count(*) from private.ufc_ranking_publications where receipt like 'fighter-watchlist:%') <> 1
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
    '{"event/proof":{"title":"New No. 1","summary":"Proof recap","edition":"proof"}}') <> 1
    then raise exception 'missing reveal notice'; end if;
  if public.sync_ufc_ranking_notices(repeat('d',40),baseline,
    '{"event/proof":{"title":"New No. 1","summary":"Proof recap","edition":"proof"}}') <> 0
    then raise exception 'duplicate reveal notice'; end if;
  if (select count(*) from private.notification_groups where recipient_profile_id=member
    and aggregation_key='ranking-refresh:event/proof' and route='/?rankings-reveal=proof'
    and title='New No. 1' and priority='in_app' and aggregate_count=1) <> 1
    then raise exception 'reveal notification delivery'; end if;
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
