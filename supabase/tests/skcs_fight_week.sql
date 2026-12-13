begin;
select set_config('request.jwt.claim.role','service_role',true);
do $$
declare
  event_time timestamptz := now()+interval '40 minutes';
  item jsonb := jsonb_build_object('card','123','bout','1','slug','ty-miller','name','Ty Miller',
    'opponent','Test','eventTime',event_time,'expected',event_time,'state','scheduled');
  reminded timestamptz;
begin
  if has_function_privilege('authenticated','public.sync_skcs_week(timestamptz,jsonb)','execute') then
    raise exception 'member writer'; end if;
  if not private.skcs_skipped(event_time) then
    event_time := now()+interval '5 days';
    item := item || jsonb_build_object('eventTime',event_time);
  end if;
  perform public.sync_skcs_week(now(),jsonb_build_array(item));
  select reminded_at into reminded from private.skcs_appearances where card='123';
  if reminded is null then raise exception 'reminder missed'; end if;
  perform public.sync_skcs_week(now()+interval '1 second',jsonb_build_array(item||'{"bout":"2","opponent":"Replacement"}'));
  if not exists(select from private.skcs_appearances where card='123' and reminded_at=reminded and appearance->>'bout'='2')
    then raise exception 'replacement broke reminder continuity'; end if;
  perform public.sync_skcs_week(now()+interval '2 seconds','[]');
  if public.skcs_fight_week()<>'[]' then raise exception 'stale appearance'; end if;
  insert into public.ufc_pick_prep_packages(source_url,source_event_key,event_id,event_name,event_kind,card_scope,starts_at,payload)
    values('https://www.ufc.com/event/sample','event/sample','sample','UFC Fight Night','fight-night','main',event_time,'{"coverage":"selected"}');
  perform public.sync_skcs_week(now()+interval '3 seconds',jsonb_build_array(item));
  if public.skcs_fight_week()<>'[]' then raise exception 'selected event leaked'; end if;
end $$;
rollback;
