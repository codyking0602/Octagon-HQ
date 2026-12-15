begin;
do $$
declare
  r jsonb;
begin
  if has_function_privilege('anon','public.get_ufc_picks_reveal(integer)','execute')
    or has_function_privilege('authenticated','private.ufc_picks_edition(integer)','execute')
    or has_table_privilege('authenticated','private.ufc_picks_reveals','select')
    or has_table_privilege('authenticated','private.ufc_picks_reveals','update') then
    raise exception 'Unsafe reveal grants';
  end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  if public.get_ufc_picks_reveal(2099) is not null then raise exception 'Leaked preview'; end if;
  begin
    perform public.publish_ufc_picks_reveal(2099,'no-preview');
    raise exception 'Allowed publication by non-owner';
  exception when insufficient_privilege then null;
  end;
  if private.notification_push_scope('picks_recap_ready','/championship/ufc?season=2099&reveal=1','ufc-picks-season:2099','')
    is distinct from array['ufc'] or private.notification_priority_for_kind('picks_recap_ready') <> 'push_candidate'
    then raise exception 'Wrong delivery scope'; end if;
  r:=private.ufc_archive_stats('[{"results":[{"profile_id":"a","rank":1,"correct":3,"incorrect":0,"missing":1}],
    "locks":[{"profile_id":"a","won":true,"odds":null}]}]')->0;
  if r->>'perfect' is distinct from '0' or r->>'hits' is distinct from '1' or r->>'upset' is not null
    then raise exception 'Incomplete card or unsupported upset'; end if;
end $$;
rollback;
