begin;
-- Hold Sunday for staging, then step the transaction to Monday and Sunday.
-- Other timestamps retain the real Chicago conversion for the DST checks.
create or replace function private.daily_challenge_central_day(
  p_at timestamptz default now()
) returns date language sql stable set search_path = '' as $clock$
  select case when p_at = now() then coalesce(nullif(current_setting('premier.fixture_day',true),'')::date,
    (p_at at time zone 'America/Chicago')::date) else (p_at at time zone 'America/Chicago')::date end;
$clock$;
select set_config('premier.fixture_day','2027-01-03',true);

do $proof$
declare
  v_payload constant jsonb := '{"fixture":true}';
  v_cycle constant text[] := array['millionaire','average_fan','sports_feud','bar_trivia','who_am_i','millionaire',
    'wavelength','average_fan','find_leader','sports_feud','higher_lower','bar_trivia'];
  v_idx int;
  v_msg text;
  v_receipt jsonb;
  v_second_receipt jsonb;
  v_legacy_day date;
  v_legacy_version text;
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
      v_cycle[v_idx+1],format('test-ufc-%s',v_idx),'test-content','play-official-score-v1',v_payload,'{}','{}','{}');
    insert into private.premier_weekly_boards values ('nba-weekly-premier-v1',v_idx,'nba',
      v_cycle[v_idx+1],format('test-nba-%s',v_idx),'test-content','test-score',v_payload,'{}','{}','{}');
  end loop;
  for v_idx in 0..23 loop
    insert into private.premier_weekly_boards values ('football-weekly-premier-v1',v_idx,
      case when v_idx < 12 then 'nfl' else 'cfb' end,
      v_cycle[v_idx%12+1],format('test-football-%s',v_idx),'test-content','play-official-score-v1',v_payload,'{}','{}','{}');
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
    perform public.publish_certified_premier_weekly_board('ufc','2027-01-04','ufc-weekly-premier-v1','millionaire');
    raise exception 'A sealed release published without canonical activation';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Premier Weekly descriptor is not the canonical active or next opening' then raise; end if;
  end;
  -- Fresh database migrations can date-stamp historic schedule rows at
  -- replay time. Compare against the exact pre-install state instead of
  -- assuming that every environment has the deployed legacy schedule.
  v_legacy_day := private.daily_challenge_active_day('2027-01-03','ufc');
  v_legacy_version := private.daily_challenge_schedule_for_day('2027-01-03','ufc');
  perform private.install_sealed_premier_weekly_schedule('ufc-weekly-premier-v1',repeat('a',64));
  if v_legacy_version is null or v_legacy_version = 'ufc-weekly-premier-v1'
     or private.daily_challenge_active_day('2027-01-03','ufc') is distinct from v_legacy_day
     or private.daily_challenge_schedule_for_day('2027-01-03','ufc') is distinct from v_legacy_version
     or private.daily_challenge_active_day('2027-01-10','ufc') <> date '2027-01-04'
     or private.daily_challenge_expected_game('ufc-weekly-premier-v1','2027-01-11') <> 'average_fan'
     or private.premier_weekly_write_allowed('2027-01-03','2027-01-04','ufc-weekly-premier-v1') is distinct from false
     or private.premier_weekly_write_allowed('2027-01-10','2027-01-04','ufc-weekly-premier-v1') is distinct from true
     or private.premier_weekly_write_allowed('2027-01-11','2027-01-04','ufc-weekly-premier-v1') is distinct from false
     or private.premier_weekly_write_allowed('2027-01-10','2027-01-04','ufc-weekly-v1') is not null
     or private.daily_challenge_central_day(timestamptz '2027-03-15 04:59:59+00') <> date '2027-03-14'
     or private.daily_challenge_central_day(timestamptz '2027-03-15 05:00:00+00') <> date '2027-03-15' then
    raise exception 'Premier Weekly changeover or real write boundary is incorrect: %', jsonb_build_object(
      'legacy_sunday', private.daily_challenge_active_day('2027-01-03','ufc'), 'legacy_day_before_install',v_legacy_day, 'legacy_version_before_install',v_legacy_version,
      'premier_sunday', private.daily_challenge_active_day('2027-01-10','ufc'),
      'next_game', private.daily_challenge_expected_game('ufc-weekly-premier-v1','2027-01-11'),
      'before_open', private.premier_weekly_write_allowed('2027-01-03','2027-01-04','ufc-weekly-premier-v1'),
      'during_week', private.premier_weekly_write_allowed('2027-01-10','2027-01-04','ufc-weekly-premier-v1'),
      'after_close', private.premier_weekly_write_allowed('2027-01-11','2027-01-04','ufc-weekly-premier-v1'),
      'legacy_override', private.premier_weekly_write_allowed('2027-01-10','2027-01-04','ufc-weekly-v1'),
      'clock_before', private.daily_challenge_central_day(timestamptz '2027-03-15 04:59:59+00'),
      'clock_after', private.daily_challenge_central_day(timestamptz '2027-03-15 05:00:00+00'),
      'schedule_before', private.daily_challenge_schedule_for_day('2027-01-03','ufc'),
      'schedule_during', private.daily_challenge_schedule_for_day('2027-01-10','ufc')
    );
  end if;
  begin
    perform public.publish_daily_challenge_setup('2027-01-04','ufc-weekly-premier-v1','millionaire',
      'test-ufc-0','test-content','play-official-score-v1',v_payload,'{}','{}','{"tampered":true}',null);
    raise exception 'Tampered setup entered the official publisher';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'Premier Weekly publication differs from the sealed board' then raise; end if;
  end;
  v_receipt := public.publish_certified_premier_weekly_board('ufc','2027-01-04','ufc-weekly-premier-v1','millionaire');
  perform set_config('premier.fixture_day','2027-01-04',true);
  v_second_receipt := public.publish_certified_premier_weekly_board('ufc','2027-01-04','ufc-weekly-premier-v1','millionaire');
  if v_receipt->>'id' is null or v_receipt is distinct from v_second_receipt
     or v_receipt->>'schedule_version' <> 'ufc-weekly-premier-v1' or v_receipt ? 'private_grading_evidence' then
    raise exception 'Premier Weekly production identity or receipt projection is incorrect';
  end if;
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

-- Reuse the Football slate sealed by the storage proof above. Roll all
-- synthetic scores and acknowledgments back without replacing existing boards.
do $football_periods$
declare
  v_profile constant uuid := '74000000-0000-4000-8000-000000000049';
  v_version constant text := 'football-weekly-premier-v1';
  v_legacy_day date;
  v_legacy_bin date;
  v_legacy_version text;
  v_legacy_game text;
  v_legacy_id uuid;
  v_setup_id uuid;
  v_board_id uuid;
  v_day date;
  v_result jsonb;
  v_entry jsonb;
begin
  insert into auth.users(id,instance_id,aud,role,email,encrypted_password,
    email_confirmed_at,created_at,updated_at,raw_user_meta_data) values
    (v_profile,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
     'premier-football-periods@login.octagon-hq.app','',now(),now(),now(),
     '{"display_name":"Premier Football Periods","historical_unclaimed":true}'::jsonb);
  perform public.register_unclaimed_pin_profile(v_profile,'Premier Football Periods','PF');
  perform set_config('premier.fixture_day','2027-01-03',true);
  perform set_config('request.jwt.claim.role','service_role',true);
  v_legacy_day := private.daily_challenge_active_day('2027-01-03','football');
  v_legacy_bin := private.daily_challenge_week_start(v_legacy_day,'football');
  v_legacy_version := private.daily_challenge_schedule_for_day(v_legacy_day,'football');
  select id into v_legacy_id from private.daily_challenges
  where central_day=v_legacy_day and schedule_version=v_legacy_version;
  if v_legacy_id is null then
    v_legacy_game := private.daily_challenge_expected_game(v_legacy_version,v_legacy_day);
    insert into private.daily_challenge_setups(game_type,setup_key,content_version,scoring_version,
      public_setup,reveal_setup,private_setup_evidence,private_grading_evidence)
    values (v_legacy_game,'premier-football-legacy-period-fixture','period-fixture','play-official-score-v1','{}','{}','{}','{}')
    returning id into v_setup_id;
    insert into private.daily_challenges(central_day,schedule_version,game_type,setup_id,content_version,scoring_version,fallback_reason)
    values(v_legacy_day,v_legacy_version,v_legacy_game,v_setup_id,'period-fixture','play-official-score-v1',null)
    returning id into v_legacy_id;
  end if;

  perform private.install_sealed_premier_weekly_schedule(v_version,repeat('b',64));
  v_board_id := (public.publish_certified_premier_weekly_board('football','2027-01-04',v_version,'millionaire')->>'id')::uuid;
  insert into private.daily_challenge_attempts(daily_challenge_id,profile_id,attempt_kind,native_score,
    normalized_score,completed_at,content_version,scoring_version,public_result,submission_evidence,grading_evidence_snapshot)
  select d.id,v_profile,'official_first',
    case when d.id=v_board_id then 80 else 60 end,
    case when d.id=v_board_id then 80 else 60 end,
    d.central_day::timestamp at time zone 'America/Chicago',d.content_version,d.scoring_version,'{}','{}','{}'
  from private.daily_challenges d where d.id in (v_legacy_id,v_board_id);

  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claim.sub',v_profile::text,true);
  foreach v_day in array array[date '2027-01-04',date '2027-01-05',date '2027-01-10'] loop
    perform set_config('premier.fixture_day',v_day::text,true);
    v_result := public.get_daily_challenge_standings('football');
    select e into strict v_entry from jsonb_array_elements(v_result->'entries') e where e->>'profile_id'=v_profile::text;
    if v_result->>'current_week_start' is distinct from '2027-01-04'
       or v_result->>'current_week_end' is distinct from '2027-01-10'
       or v_entry->>'weekly_played' is distinct from '1'
       or (v_entry->>'weekly_average_score')::numeric is distinct from 80
       or v_entry->>'all_time_played' is distinct from '2'
       or (v_entry->>'all_time_average_score')::numeric is distinct from 70 then
      raise exception 'Football Monday board was misattributed on %: %',v_day,v_entry;
    end if;
  end loop;

  v_result := public.get_my_daily_challenge_weekly_recap('football');
  if v_result->>'week_start' is distinct from v_legacy_bin::text
     or v_result->>'week_end' is distinct from least(v_legacy_bin+6,date '2027-01-03')::text
     or not exists (select 1 from jsonb_array_elements(v_result->'entries') e
       where e->>'profile_id'=v_profile::text and (e->>'average_score')::numeric=60 and e->>'played'='1') then
    raise exception 'Premier leaked into the final legacy recap: %',v_result;
  end if;
  if not public.acknowledge_my_daily_challenge_weekly_recap('football',v_legacy_bin)
     or public.get_my_daily_challenge_weekly_recap('football') is not null then
    raise exception 'Final legacy recap acknowledgment mismatch';
  end if;

  perform set_config('premier.fixture_day','2027-01-11',true);
  v_result := public.get_my_daily_challenge_weekly_recap('football');
  if v_result->>'week_start' is distinct from '2027-01-04'
     or v_result->>'week_end' is distinct from '2027-01-10'
     or not exists (select 1 from jsonb_array_elements(v_result->'entries') e
       where e->>'profile_id'=v_profile::text and (e->>'average_score')::numeric=80 and e->>'played'='1') then
    raise exception 'Football Premier recap did not match the cleared week: %',v_result;
  end if;
  if not public.acknowledge_my_daily_challenge_weekly_recap('football','2027-01-04')
     or public.get_my_daily_challenge_weekly_recap('football') is not null then
    raise exception 'Football Premier recap acknowledgment mismatch';
  end if;
  v_result := public.get_daily_challenge_standings('football');
  select e into strict v_entry from jsonb_array_elements(v_result->'entries') e where e->>'profile_id'=v_profile::text;
  if v_result->>'current_week_start' is distinct from '2027-01-11'
     or v_entry->>'weekly_played' is distinct from '0'
     or v_entry->>'all_time_played' is distinct from '2' then
    raise exception 'Football next Monday inherited a closed official score: %',v_entry;
  end if;
end
$football_periods$;

-- Verify the real Football publisher and projections at the 24-slot handoff.
do $successor$
declare
  v_profile constant uuid := '74000000-0000-4000-8000-000000000049';
  v_first constant text := 'football-weekly-premier-v1';
  v_next constant text := 'football-weekly-premier-v2';
  v_last_board uuid; v_next_board uuid; v_receipt jsonb; v_entry jsonb;
begin
  insert into private.premier_weekly_releases values
    (v_next,'football','2027-06-21',repeat('d',64));
  insert into private.premier_weekly_boards
  select v_next,slot,league,game_type,setup_key||'-successor-fixture',
    content_version,scoring_version,public_setup,reveal_setup,private_setup_evidence,private_grading_evidence
  from private.premier_weekly_boards where version=v_first;
  insert into private.premier_weekly_seals(version) values (v_next);

  perform set_config('request.jwt.claim.role','service_role',true);
  perform set_config('premier.fixture_day','2027-06-20',true);
  if has_function_privilege('anon','public.activate_authorized_premier_successor(text,text,text)','execute')
     or has_function_privilege('authenticated','public.activate_authorized_premier_successor(text,text,text)','execute')
     or not has_function_privilege('service_role','public.activate_authorized_premier_successor(text,text,text)','execute')
     or has_table_privilege('service_role','private.premier_weekly_authorizations','SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('anon','private.premier_weekly_authorizations','SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('authenticated','private.premier_weekly_authorizations','SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'Invalid Weekly handoff privileges';
  end if;
  if public.activate_authorized_premier_successor(v_next,repeat('d',64),repeat('e',64)) then
    raise exception 'Accepted unapproved successor';
  end if;
  insert into private.premier_weekly_authorizations
    (version,certification_sha256,approval_sha256,opens_on,ends_on)
    values (v_next,repeat('d',64),repeat('e',64),'2027-06-21','2027-12-05');
  perform set_config('request.jwt.claim.role','authenticated',true);
  begin
    perform public.activate_authorized_premier_successor(v_next,repeat('d',64),repeat('e',64));
    raise exception 'Accepted member';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.role','service_role',true);
  if public.activate_authorized_premier_successor(v_next,repeat('b',64),repeat('e',64))
    or public.activate_authorized_premier_successor(v_next,repeat('d',64),repeat('f',64))
    or exists(select from private.daily_challenge_schedule_versions where version=v_next) then
    raise exception 'Accepted mismatched approval';
  end if;
  -- Each assertion needs its own SQL statement. A count in the invoking
  -- expression reads a snapshot from before the volatile installer ran.
  if public.activate_authorized_premier_successor(v_next,repeat('d',64),repeat('e',64)) is distinct from true then
    raise exception 'Approved successor did not activate';
  end if;
  if (select count(*) from private.daily_challenge_schedule_versions where version=v_next)<>1 then
    raise exception 'Missing initial Weekly schedule';
  end if;
  if public.activate_authorized_premier_successor(v_next,repeat('d',64),repeat('e',64)) is distinct from true then
    raise exception 'Repeated authorization did not return the matching schedule';
  end if;
  if (select count(*) from private.daily_challenge_schedule_versions where version=v_next)<>1 then
    raise exception 'Duplicated Weekly schedule';
  end if;
  v_last_board := (public.publish_certified_premier_weekly_board('football','2027-06-14',v_first,'bar_trivia')->>'id')::uuid;
  v_next_board := (public.publish_certified_premier_weekly_board('football','2027-06-21',v_next,'millionaire')->>'id')::uuid;
  if v_last_board is null or v_next_board is null or v_last_board=v_next_board
     or private.premier_weekly_write_allowed('2027-06-20','2027-06-14',v_first) is distinct from true
     or private.premier_weekly_write_allowed('2027-06-20','2027-06-21',v_next) is distinct from false
     or private.premier_weekly_write_allowed('2027-06-21','2027-06-14',v_first) is distinct from false
     or private.premier_weekly_write_allowed('2027-06-21','2027-06-21',v_next) is distinct from true then
    raise exception 'Canonical Weekly publisher handoff failed';
  end if;

  insert into private.daily_challenge_attempts(daily_challenge_id,profile_id,attempt_kind,native_score,
    normalized_score,completed_at,content_version,scoring_version,public_result,submission_evidence,grading_evidence_snapshot)
  select d.id,v_profile,'official_first',
    case when d.id=v_last_board then 75 else 85 end,
    case when d.id=v_last_board then 75 else 85 end,
    d.central_day::timestamp at time zone 'America/Chicago',d.content_version,d.scoring_version,'{}','{}','{}'
  from private.daily_challenges d where d.id in (v_last_board,v_next_board);

  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claim.sub',v_profile::text,true);
  perform set_config('premier.fixture_day','2027-06-21',true);
  v_receipt := public.get_daily_challenge_standings('football');
  select entry into strict v_entry from jsonb_array_elements(v_receipt->'entries') entry where entry->>'profile_id'=v_profile::text;
  if v_receipt->>'current_week_start' is distinct from '2027-06-21'
    or v_entry->>'weekly_played' is distinct from '1'
    or (v_entry->>'weekly_average_score')::numeric is distinct from 85
    or v_entry->>'all_time_played' is distinct from '4'
    or public.get_my_daily_challenge_streak('football')->>'current_streak' is distinct from '2' then
    raise exception 'Weekly successor altered prior standings or continuity: %',v_entry;
  end if;
  v_receipt := public.get_my_daily_challenge_weekly_recap('football');
  if v_receipt->>'week_start' is distinct from '2027-06-14'
    or not exists (select 1 from jsonb_array_elements(v_receipt->'entries') entry
       where entry->>'profile_id'=v_profile::text and (entry->>'average_score')::numeric=75) then
    raise exception 'Weekly successor did not preserve prior closed recap: %',v_receipt;
  end if;
end
$successor$;

rollback;
