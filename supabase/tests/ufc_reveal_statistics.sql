begin;
do $$
declare
  board jsonb;
  frames jsonb;
begin
  if has_function_privilege('authenticated','private.ufc_picks_edition_base(integer)','execute')
    or has_function_privilege('authenticated','private.ufc_picks_edition(integer)','execute')
    or has_function_privilege('anon','private.ufc_reveal_race(jsonb)','execute') then
    raise exception 'Private statistics exposed';
  end if;
  -- C enters last. At the second checkpoint B still gets field-second for
  -- the miss, then field-third once C has entered.
  with input as (
    select id,jsonb_agg(jsonb_build_object('rank',place,'played',place is not null,'date','2026-09-0'||n,
      'event_id','fixture-'||n,'label','Test','correct',1,'decided',2) order by n desc) events
    from (values ('a',1,1),('a',2,1),('a',3,2),('b',1,1),('b',2,null),('b',3,1),
      ('c',1,null),('c',2,null),('c',3,3)) t(id,n,place) group by id
  ) select jsonb_build_object('entries',jsonb_agg(jsonb_build_object('profile_id',id,'event_results',events)))
    into board from input;
  frames:=private.ufc_reveal_race(board);
  if jsonb_array_length(frames->0->'rows')<>2 or frames#>>'{0,rows,1,rank}' is distinct from '1'
    or (frames#>>'{1,rows,1,score}')::numeric is distinct from 96
    or (frames#>>'{2,rows,1,score}')::numeric is distinct from 95
    or frames#>>'{1,rows,1,place}' is not null then raise exception 'Bad historical checkpoints %',frames; end if;
  frames:=private.ufc_reveal_race(board||'{"scoring":"placement-drops"}');
  if (frames#>>'{2,rows,0,score}')::numeric is distinct from 100
    or frames#>>'{2,rows,1,rank}' is distinct from '2' then raise exception 'Drop replay diverged %',frames; end if;
  if private.ufc_card_title('UFC Fight Night','A vs. B') is distinct from 'UFC Fight Night · A vs. B'
    or private.ufc_card_title('UFC 999','') is distinct from 'UFC 999' then raise exception 'Lost title'; end if;
end $$;
rollback;
