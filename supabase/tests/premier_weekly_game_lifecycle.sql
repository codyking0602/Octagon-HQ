\set ON_ERROR_STOP on
begin;

-- Simulate the same release over multiple Central dates without changing the
-- production clock or disabling any publication, mutation, or write trigger.
create or replace function private.daily_challenge_central_day(
  p_at timestamptz default now()
) returns date language sql stable set search_path = '' as $clock$
  select case when p_at = now() then coalesce(nullif(current_setting('premier.lifecycle_day',true),'')::date,
    (p_at at time zone 'America/Chicago')::date) else (p_at at time zone 'America/Chicago')::date end;
$clock$;
select set_config('premier.lifecycle_day','2027-03-14',true);
select set_config('request.jwt.claim.role','service_role',true);

insert into auth.users (
  id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_user_meta_data
) values (
  '74000000-0000-4000-8000-000000000031','00000000-0000-0000-0000-000000000000',
  'authenticated','authenticated','premier-lifecycle@login.octagon-hq.app','',now(),now(),now(),
  '{"display_name":"Premier Lifecycle","historical_unclaimed":true}'::jsonb
);
select public.register_unclaimed_pin_profile('74000000-0000-4000-8000-000000000031','Premier Lifecycle','PL');

do $proof$
declare
  v_profile constant uuid := '74000000-0000-4000-8000-000000000031';
  v_version constant text := 'ufc-weekly-premier-v1';
  v_open constant date := '2027-03-15';
  v_cycle constant text[] := array['higher_lower','average_fan','sports_feud','bar_trivia','who_am_i','millionaire',
    'wavelength','average_fan','find_leader','sports_feud','millionaire','bar_trivia'];
  v_first_ids jsonb;
  v_second_ids jsonb;
  v_choices jsonb;
  v_first_answers jsonb;
  v_second_answers jsonb;
  v_replay_answers jsonb;
  v_frozen jsonb;
  v_submission jsonb;
  v_view jsonb;
  v_receipt jsonb;
  v_id uuid;
  v_msg text;
  v_before jsonb;
  v_streak jsonb;
  v_entry jsonb;
begin
  select jsonb_agg('fixture-a-'||i order by i),jsonb_agg('fixture-b-'||i order by i),
    jsonb_agg('higher'::text order by i),
    jsonb_agg(jsonb_build_object('question_id','fixture-a-'||i,'choice',case when i<8 then 'higher' else 'lower' end) order by i),
    jsonb_agg(jsonb_build_object('question_id','fixture-b-'||i,'choice',case when i<6 then 'higher' else 'lower' end) order by i),
    jsonb_agg(jsonb_build_object('question_id','fixture-b-'||i,'choice','higher') order by i)
  into strict v_first_ids,v_second_ids,v_choices,v_first_answers,v_second_answers,v_replay_answers
  from generate_series(0,9) i;
  v_frozen := jsonb_build_object('format_version','daily-two-game-average-v1','game_type','higher_lower',
    'rounds',jsonb_build_array(
      jsonb_build_object('scoring_version','play-official-score-v1','private_grading_evidence',
        jsonb_build_object('question_ids',v_first_ids,'correct_choices',v_choices)),
      jsonb_build_object('scoring_version','play-official-score-v1','private_grading_evidence',
        jsonb_build_object('question_ids',v_second_ids,'correct_choices',v_choices))));
  v_submission := jsonb_build_object('rounds',jsonb_build_array(
    jsonb_build_object('answers',v_first_answers),jsonb_build_object('answers',v_second_answers)));

  insert into private.premier_weekly_releases values (v_version,'ufc',v_open,repeat('d',64));
  insert into private.premier_weekly_boards (
    version,slot,league,game_type,setup_key,content_version,scoring_version,public_setup,reveal_setup,
    private_setup_evidence,private_grading_evidence
  )
  select v_version, i-1,'ufc',game_type,'premier-lifecycle-'||i,'premier-lifecycle-fixture',
    case when i=1 then 'daily-two-game-average-score-v1' else 'play-official-score-v1' end,
    case when i=1 then '{"initial_state":{"complete":false,"round_index":0}}'::jsonb else '{}'::jsonb end,
    case when i=1 then '{"after_submit_fixture":"sealed_reveal"}'::jsonb else '{}'::jsonb end,
    '{}'::jsonb, case when i=1 then v_frozen else '{}'::jsonb end
  from unnest(v_cycle) with ordinality as rows(game_type,i);
  insert into private.premier_weekly_seals(version) values(v_version);
  perform private.install_sealed_premier_weekly_schedule(v_version,repeat('d',64));
  v_receipt := public.publish_certified_premier_weekly_board('ufc',v_open,v_version,'higher_lower');
  v_id := (v_receipt->>'id')::uuid;
  if v_id is null then raise exception 'Premier lifecycle could not publish the exact board'; end if;

  begin
    perform public.save_daily_challenge_runtime_progress(v_id,v_profile,0,'{}','{}');
    raise exception 'Premier progress was accepted before Central Monday';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg not like '%writable only for the current Central-time day%' then raise; end if;
  end;

  perform set_config('premier.lifecycle_day','2027-03-15',true);
  v_view := public.get_daily_challenge_runtime_context(v_id,v_profile);
  if v_view->>'progress_revision' is distinct from '0'
    or v_view#>>'{public_state,round_index}' is distinct from '0' then
    raise exception 'Premier game start did not return the initial state: %',v_view;
  end if;
  perform public.save_daily_challenge_runtime_progress(v_id,v_profile,0,
    '{"rounds":[{"answers":[]}],"final_submission":null}',
    '{"complete":false,"round_index":1,"active_round":{"next_index":0}}');

  perform set_config('premier.lifecycle_day','2027-03-20',true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claim.sub',v_profile::text,true);
  v_view := public.get_my_daily_challenge_progress(v_id);
  if v_view->>'revision' is distinct from '1'
    or v_view#>>'{public_state,round_index}' is distinct from '1'
    or v_view ?| array['submission_state','private_setup_evidence','private_grading_evidence','reveal_setup'] then
    raise exception 'Premier Saturday resume lost state or revealed private data: %',v_view;
  end if;
  v_view := public.get_today_challenge_public();
  if v_view->>'id' is distinct from v_id::text
     or coalesce(v_view->'reveal_setup','null'::jsonb) <> 'null'::jsonb
     or v_view::text like '%sealed_reveal%'
     or v_view::text like '%correct_choices%' then
    raise exception 'Premier Saturday public projection used another board or exposed answers: %',v_view;
  end if;

  perform set_config('premier.lifecycle_day','2027-03-21',true);
  perform set_config('request.jwt.claim.role','service_role',true);
  perform public.save_daily_challenge_runtime_progress(v_id,v_profile,1,
    jsonb_build_object('rounds',v_submission->'rounds','final_submission',v_submission),
    '{"complete":true,"round_index":1}');
  perform set_config('request.jwt.claim.role','authenticated',true);
  v_receipt := public.submit_my_daily_challenge_attempt(v_id,v_submission);
  if v_receipt->>'attempt_kind' is distinct from 'official_first'
    or v_receipt->>'normalized_score' is distinct from '70'
    or v_receipt#>'{public_result,daily_series,round_scores}' is distinct from '[80,60]'::jsonb then
    raise exception 'Premier official score did not use the protected two-game averaging: %',v_receipt;
  end if;
  v_view := public.get_today_challenge_public();
  if v_view#>>'{official_attempt,normalized_score}' is distinct from '70'
    or v_view#>>'{reveal_setup,after_submit_fixture}' is distinct from 'sealed_reveal'
    or v_view::text like '%correct_choices%' then
    raise exception 'Premier reveal did not honor the completed public projection: %',v_view;
  end if;
  v_receipt := public.submit_my_daily_challenge_attempt(v_id,
    jsonb_set(v_submission,'{rounds,1,answers}',v_replay_answers));
  if v_receipt->>'attempt_kind' is distinct from 'replay'
    or v_receipt->>'official_normalized_score' is distinct from '70'
    or v_receipt->>'replay_normalized_score' is distinct from '90' then
    raise exception 'Premier replay changed the official first result: %',v_receipt;
  end if;

  perform set_config('premier.lifecycle_day','2027-03-22',true);
  begin
    perform public.submit_my_daily_challenge_attempt(v_id,v_submission);
    raise exception 'Premier official write was accepted after Sunday';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg not like '%accepted only for the current Central-time day%' then raise; end if;
  end;
  v_view := public.get_daily_challenge_leaderboard(v_open,v_version);
  if (select count(*) from jsonb_array_elements(v_view->'entries') e
      where (e->>'profile_id')::uuid=v_profile and e->>'normalized_score'='70') <> 1
    or v_view::text like '%correct_choices%' or v_view::text like '%submission_evidence%' then
    raise exception 'Premier historical leaderboard lost the original score or exposed grading: %',v_view;
  end if;
  v_view := public.list_my_daily_challenge_history();
  if not exists (select 1 from jsonb_array_elements(v_view) e
    where e->>'day'=v_open::text and e->>'schedule_version'=v_version and e->>'normalized_score'='70') then
    raise exception 'Premier historical player record lost the official score: %',v_view;
  end if;
  -- Roll the same official result through one active grace week and then
  -- a missed closed week. Both views must agree without regrading the attempt.
  v_before := public.get_my_daily_challenge_streak('ufc');
  select e into strict v_entry
    from jsonb_array_elements(public.get_daily_challenge_standings('ufc')->'entries') e
    where e->>'profile_id'=v_profile::text;
  if v_before->>'current_streak' is distinct from '1'
     or v_before->>'best_streak' is distinct from '1'
     or v_entry->>'current_streak' is distinct from '1'
     or v_entry->>'best_streak' is distinct from '1'
     or v_entry->>'all_time_played' is distinct from '1' then
    raise exception 'Premier streak lost an official score during the active grace week: %, %', v_before,v_entry;
  end if;
  perform set_config('premier.lifecycle_day','2027-03-29',true);
  v_streak := public.get_my_daily_challenge_streak('ufc');
  select e into strict v_entry
    from jsonb_array_elements(public.get_daily_challenge_standings('ufc')->'entries') e
    where e->>'profile_id'=v_profile::text;
  if v_streak->>'current_streak' is distinct from '0'
     or v_streak->>'best_streak' is distinct from '1'
     or v_entry->>'current_streak' is distinct from '0'
     or v_entry->>'best_streak' is distinct from '1'
     or v_entry->>'all_time_played' is distinct from '1'
     or v_entry->>'best_score' is distinct from '70' then
    raise exception 'Premier missed week changed a best streak or immutable official score: %, %', v_streak,v_entry;
  end if;
end
$proof$;
rollback;
