begin;
do $$
declare
  r jsonb;
  p jsonb;
begin
  if has_function_privilege('authenticated','private.finalize_ufc_picks(integer)','EXECUTE')
    or has_table_privilege('anon','private.ufc_picks_finals','SELECT')
    or has_table_privilege('authenticated','private.ufc_picks_finals','INSERT') then
    raise exception 'Season receipt exposed';
  end if;
  if (select array_agg(private.ufc_placement(i) order by i) from generate_series(1,11) i)
    <>array[100,90,82,76,71,67,64,61,59,57,56] or private.ufc_placement(null)<>50
    or exists(select from generate_series(2,1000) i where private.ufc_placement(i)<=50
      or private.ufc_placement(i)>private.ufc_placement(i-1)) then raise exception 'Curve regression'; end if;
  select jsonb_build_object('entries',jsonb_agg(jsonb_build_object('profile_id',id,
    'event_results',jsonb_build_array(
      jsonb_build_object('played',true,'rank',1,'correct',correct,'decided',5),
      '{"played":false,"rank":4}'::jsonb,
      '{"played":true,"rank":2,"correct":2,"decided":5}'::jsonb,
      '{"played":true,"rank":3,"correct":2,"decided":5}'::jsonb
    )))) into p from (values ('a',4),('b',4),('c',3)) t(id,correct);
  r := private.ufc_score_board(p);
  if r#>>'{0,rating}' is distinct from '190' or r#>>'{1,rank}' is distinct from '1'
    or r#>>'{2,rank}' is distinct from '3' or r#>>'{0,podiums}' is distinct from '3'
    or (select count(*) from jsonb_array_elements(r#>'{0,event_results}') e where e->>'dropped'='true')<>2
    or private.ufc_score_board(p,3)#>>'{0,rating}' is distinct from '82'
    or private.ufc_score_board(p,4)<>'[]'::jsonb then raise exception 'Drop, accuracy or shared title regression'; end if;
end $$;
rollback;
