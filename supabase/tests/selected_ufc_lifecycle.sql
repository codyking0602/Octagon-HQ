begin;
select set_config('request.jwt.claim.role','service_role',true);
do $$
declare
  target text := 'https://www.ufc.com/event/ufc-999';
  preview jsonb := jsonb_build_object('source','UFC.com event + card','source_url',target,
    'event_id','ufc-test-999','source_event_key','event/ufc-999','warnings','[]'::jsonb,
    'starts_at',now()+interval '4 days','locks_at',now()+interval '4 days','season',2027,
    'name','UFC 999','subtitle','Test Red vs Test Blue','venue','Test','location','Test',
    'bouts','[{"bout_id":"main-test","position":1,"red_fighter_name":"Test Red","blue_fighter_name":"Test Blue","weight_class":"Lightweight","card_segment":"main","segment_sequence":1}]'::jsonb);
  d uuid;
begin
  if has_function_privilege('authenticated','public.release_selected_ufc(jsonb,jsonb,timestamptz,timestamptz)','execute')
    or has_function_privilege('authenticated','public.stage_pick_event_draft(jsonb,text)','execute')
    or has_function_privilege('anon','public.next_selected_ufc()','execute') then raise exception 'unsafe grants'; end if;
  update public.pick_events set status='complete',completed_at=now() where sport='mma' and status in ('upcoming','locked');
  update public.pick_event_drafts set starts_at=now()-interval '4 days', locks_at=now()-interval '5 days' where state='staged' and sport='mma';
  insert into public.ufc_pick_prep_packages(source_event_key,source_url,event_id,event_name,event_kind,card_scope,starts_at,payload)
    values('event/ufc-999',target,'ufc-test-999','UFC 999: Test Red vs Test Blue','numbered','main-prelims',now()+interval '4 days','{}');
  begin
    perform public.stage_pick_event_draft(preview,target);
    raise exception 'unselected event staged';
  exception when raise_exception then
    if sqlerrm <> 'selected UFC staging conflict' then raise; end if;
  end;
  update public.ufc_pick_prep_packages set payload='{"coverage":"selected"}' where source_url=target;
  if public.next_selected_ufc()->>'sourceUrl' is distinct from target then raise exception 'missing coverage'; end if;
  d := public.stage_pick_event_draft(preview,target);
  if d is null or public.release_selected_ufc(preview,'{}',now(),now()) is not null
    or exists(select from public.pick_events where event_id='ufc-test-999') then raise exception 'unsafe release'; end if;
end $$;
rollback;
