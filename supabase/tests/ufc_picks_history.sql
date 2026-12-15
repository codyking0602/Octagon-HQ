begin;
do $$
declare
  r jsonb;
  cards jsonb := '[{"points":100},{"points":90},{"points":50},{"points":50}]';
begin
  if private.ufc_finish_score(cards,1,50)<>240 or private.ufc_finish_score(cards,1,100)<>290
    or private.ufc_finish_score(cards,2,100)<>390 or private.ufc_finish_score('[]',1,100)<>100 then
    raise exception 'Incorrect drop-aware scenarios';
  end if;
  with scores as (
    select id,jsonb_agg(jsonb_build_object('played',true,'rank',place,'correct',1,'decided',2) order by n) events
    from (values ('a',1,1),('a',2,2),('a',3,2),('a',4,2),
                 ('b',1,6),('b',2,1),('b',3,3),('b',4,3)) t(id,n,place) group by id
  )
  select private.ufc_race(jsonb_build_object('entries',jsonb_agg(jsonb_build_object(
    'profile_id',id,'event_results',events)))) into r from scores;
  if r#>>'{0,profile_id}' is distinct from 'a' or r#>>'{0,movement}' is distinct from '1'
    or r#>>'{1,behind}' is distinct from '8' or r#>>'{0,scenarios,0,rival}' is distinct from '282' then
    raise exception 'Movement or title bound regression %',r;
  end if;
  if has_function_privilege('authenticated','private.ufc_picks_history(integer,jsonb)','execute') then
    raise exception 'Private history exposed';
  end if;
end $$;
rollback;
