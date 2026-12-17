begin;
do $proof$
declare
  v_payload constant jsonb := '{"fixture":true}';
  v_cycle constant text[] := array['millionaire','average_fan','sports_feud','bar_trivia','who_am_i','millionaire',
    'wavelength','average_fan','find_leader','sports_feud','higher_lower','bar_trivia'];
  v_idx int;
  v_msg text;
begin
  if has_table_privilege('anon','private.premier_weekly_boards','SELECT')
     or has_table_privilege('authenticated','private.premier_weekly_boards','SELECT')
     or has_function_privilege('authenticated','private.premier_weekly_board_for_day(text,date)','EXECUTE')
     or has_function_privilege('authenticated','public.publish_certified_premier_weekly_board(text,date,text,text)','EXECUTE')
     or has_table_privilege('service_role','private.premier_weekly_boards','UPDATE') then
    raise exception 'Premier Weekly evidence grants are too broad';
  end if;
  insert into private.premier_weekly_releases values
    ('ufc-weekly-premier-v1','ufc','2027-01-04',repeat('a',64)),
    ('football-weekly-premier-v1','football','2027-01-04',repeat('b',64)),
    ('nba-weekly-premier-v1','nba','2027-01-04',repeat('c',64));
  begin
    insert into private.premier_weekly_seals(version) values ('ufc-weekly-premier-v1');
    raise exception 'The empty release was incorrectly sealed';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Premier Weekly slate is incomplete' then raise; end if;
  end;
  for v_idx in 0..11 loop
    insert into private.premier_weekly_boards values ('ufc-weekly-premier-v1',v_idx,'ufc',
      v_cycle[v_idx+1],format('test-ufc-%s',v_idx),'test-content','test-score',v_payload,'{}','{}','{}');
    insert into private.premier_weekly_boards values ('nba-weekly-premier-v1',v_idx,'nba',
      v_cycle[v_idx+1],format('test-nba-%s',v_idx),'test-content','test-score',v_payload,'{}','{}','{}');
  end loop;
  for v_idx in 0..23 loop
    insert into private.premier_weekly_boards values ('football-weekly-premier-v1',v_idx,
      case when v_idx < 12 then 'nfl' else 'cfb' end,
      v_cycle[v_idx%12+1],format('test-football-%s',v_idx),'test-content','test-score',v_payload,'{}','{}','{}');
  end loop;
  if exists (select 1 from private.premier_weekly_board_for_day('ufc-weekly-premier-v1','2027-01-04')) then
    raise exception 'Unsealed slate was readable';
  end if;
  insert into private.premier_weekly_seals(version) values
    ('ufc-weekly-premier-v1'),('football-weekly-premier-v1'),('nba-weekly-premier-v1');
  if (select game_type from private.premier_weekly_board_for_day('ufc-weekly-premier-v1','2027-01-04'))
       is distinct from 'millionaire'
     or (select league from private.premier_weekly_board_for_day('football-weekly-premier-v1','2027-03-29'))
       is distinct from 'cfb'
     or exists (select 1 from private.premier_weekly_board_for_day('ufc-weekly-premier-v1','2027-01-05'))
     or exists (select 1 from private.premier_weekly_board_for_day('ufc-weekly-premier-v1','2027-03-29')) then
    raise exception 'Premier Weekly board availability is incorrect';
  end if;
  perform set_config('request.jwt.claim.role','service_role',true);
  begin
    perform public.publish_certified_premier_weekly_board('ufc',current_date,'ufc-weekly-premier-v1','millionaire');
    raise exception 'A sealed release published without canonical activation';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Premier Weekly descriptor is not the canonical active or next opening' then raise; end if;
  end;
  begin
    insert into private.premier_weekly_boards values
      ('ufc-weekly-premier-v1',12,'ufc','millionaire','test-forbidden','test','test','{}','{}','{}','{}');
    raise exception 'The sealed release allowed an extra board';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Premier Weekly release is sealed' then raise; end if;
  end;
  begin
    update private.premier_weekly_boards set public_setup='{}'
      where version='ufc-weekly-premier-v1' and slot=0;
    raise exception 'Frozen evidence accepted an update';
  exception when object_not_in_prerequisite_state then null;
  end;
end;
$proof$;
rollback;
