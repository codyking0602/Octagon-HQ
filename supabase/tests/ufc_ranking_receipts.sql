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
