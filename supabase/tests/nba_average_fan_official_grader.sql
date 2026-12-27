\set ON_ERROR_STOP on
begin;

-- NBA must settle through the canonical server grader with the same
-- proof and scoring rules as UFC/Football. Regression for 2026-11-15:
-- previously all NBA final submissions failed "terminal state is invalid".
do $test$
declare
  v_grade record;
  v_sport text;
  v_fan text;
  v_outcome text;
  v_score integer;
  v_submission jsonb := jsonb_build_object(
    'proof', 'nba-average-fan-grader-regression',
    'fan', 'shane',
    'sport', 'nba',
    'board_score', 90,
    'final_outcome', 'correct',
    'normalized_score', 100,
    'native_score', 100,
    'unsaved_miss_question_numbers', '[]'::jsonb,
    'board_question_ids', jsonb_build_array('q1','q2','q3','q4','q5','q6','q7','q8'),
    'final_question_id', 'final-1',
    'saves', 1
  );
  v_evidence jsonb := jsonb_build_object(
    'proof', 'nba-average-fan-grader-regression',
    'max_score', 100
  );
begin
  select * into strict v_grade from private.grade_daily_challenge(
    'average_fan', 'average-fan-score-v2', v_submission, v_evidence
  );
  if v_grade.native_score <> 100 or v_grade.normalized_score <> 100
    or v_grade.public_result->>'sport' <> 'nba'
    or v_grade.public_result->>'final_outcome' <> 'correct'
    or v_grade.public_result->>'saves' <> '1' then
    raise exception 'NBA Average Fan correct final did not receive 100 points';
  end if;

  select * into strict v_grade from private.grade_daily_challenge(
    'average_fan', 'average-fan-score-v2',
    v_submission || '{"final_outcome":"walk-away","native_score":90,"normalized_score":90}'::jsonb,
    v_evidence
  );
  if v_grade.normalized_score <> 90 then
    raise exception 'NBA Average Fan walk-away score was altered';
  end if;

  select * into strict v_grade from private.grade_daily_challenge(
    'average_fan', 'average-fan-score-v2',
    v_submission || '{"final_outcome":"wrong","native_score":80,"normalized_score":80}'::jsonb,
    v_evidence
  );
  if v_grade.normalized_score <> 80 then
    raise exception 'NBA Average Fan wrong final score was altered';
  end if;

  -- All selectable classmates must settle all final outcomes across all
  -- four sports. Keep the arrays in sync with averageFanEngine.ts (TS parity test).
  foreach v_sport in array array['ufc','nfl','cfb','nba'] loop
    foreach v_fan in array (case when v_sport = 'nba'
      then array['cody','shane','nnamdi','tyler','troy']
      else array['cody','shane','troy','tyler','lib'] end) loop
      foreach v_outcome in array array['correct','wrong','walk-away'] loop
        v_score := case v_outcome when 'correct' then 100 when 'wrong' then 80 else 90 end;
        select * into strict v_grade from private.grade_daily_challenge(
          'average_fan', 'average-fan-score-v2',
          v_submission || jsonb_build_object('sport',v_sport,'fan',v_fan,'final_outcome',v_outcome,'native_score',v_score,'normalized_score',v_score),
          v_evidence
        );
        if v_grade.normalized_score <> v_score or v_grade.native_score <> v_score
          or v_grade.public_result->>'fan' is distinct from v_fan
          or v_grade.public_result->>'sport' is distinct from v_sport then
          raise exception 'Average Fan classmate/outcome settlement regression: %/%/%', v_sport,v_fan,v_outcome;
        end if;
      end loop;
    end loop;
  end loop;

  begin
    perform * from private.grade_daily_challenge(
      'average_fan', 'average-fan-score-v2',
      v_submission || '{"sport":"nfl","fan":"nnamdi"}'::jsonb, v_evidence
    );
    raise exception 'Unexpectedly accepted NBA-only classmate for NFL';
  exception when others then
    if sqlerrm <> 'Average Fan terminal state is invalid' then raise; end if;
  end;

  begin
    perform * from private.grade_daily_challenge(
      'average_fan', 'average-fan-score-v2',
      v_submission || '{"sport":"mlb"}'::jsonb, v_evidence
    );
    raise exception 'Unexpectedly accepted an unsupported Average Fan sport';
  exception
    when others then
      if sqlerrm <> 'Average Fan terminal state is invalid' then
        raise;
      end if;
  end;
end
$test$;

rollback;

-- Isolated production RPC lifecycle. After saving a terminal transition,
-- reconnect before settlement, then reconnect again after losing its response.
-- The installed weekly calendars, write guards and leaderboard stay enabled.
begin;
create or replace function private.daily_challenge_central_day(p_at timestamptz default now())
returns date language sql stable set search_path = '' as $clock$
  select case when p_at=now() then current_setting('test.fan_day')::date
    else (p_at at time zone 'America/Chicago')::date end;
$clock$;

do $weekly$
declare
  sport_key text;
  league text;
  board_day date;
  board_version text;
  board_id uuid;
  member_id uuid;
  outcome text;
  fan_name text;
  score integer;
  terminal jsonb;
  ctx jsonb;
  receipt jsonb;
  board jsonb;
  member_name text;
begin
  foreach sport_key in array array['nba','football','ufc'] loop
    board_day := case sport_key when 'nba' then date '2026-12-21'
      when 'football' then date '2026-12-14' else date '2027-03-15' end;
    board_version := sport_key||'-weekly-v1';
    perform set_config('test.fan_day',board_day::text,true);
    perform set_config('request.jwt.claim.role','service_role',true);
    if sport_key='ufc' then
      -- The next UFC Average Fan falls after the legacy calendar. Exercise
      -- the sealed launch path instead of forcing a retired version.
      board_version := 'ufc-weekly-premier-v1';
      perform set_config('test.fan_day',(board_day-1)::text,true);
      insert into private.premier_weekly_releases values(board_version,'ufc',board_day,repeat('e',64));
      insert into private.premier_weekly_boards(version,slot,league,game_type,setup_key,
        content_version,scoring_version,public_setup,reveal_setup,private_setup_evidence,private_grading_evidence)
      select board_version,i-1,'ufc',game,'fan-terminal-ufc-'||i,'average-fan-daily-v2',
        case when game='average_fan' then 'average-fan-score-v2' else 'play-official-score-v1' end,
        '{"initial_state":{"complete":false}}'::jsonb,'{}'::jsonb,'{}'::jsonb,
        '{"proof":"fixture","max_score":100}'::jsonb
      from unnest(array['average_fan','higher_lower','sports_feud','bar_trivia','who_am_i','millionaire',
          'wavelength','average_fan','find_leader','sports_feud','millionaire','bar_trivia']) with ordinality as games(game,i);
      insert into private.premier_weekly_seals(version) values(board_version);
      perform private.install_sealed_premier_weekly_schedule(board_version,repeat('e',64));
      perform public.publish_certified_premier_weekly_board('ufc',board_day,board_version,'average_fan');
    else
      perform public.publish_daily_challenge_setup(board_day,board_version,'average_fan',
        'weekly-terminal-'||sport_key,'average-fan-daily-v2','average-fan-score-v2',
        '{"initial_state":{"complete":false}}','{}','{}','{"proof":"fixture","max_score":100}',null);
    end if;
    select id into strict board_id from private.daily_challenges
      where central_day=board_day and schedule_version=board_version;
    perform set_config('test.fan_day',(board_day+5)::text,true);
    foreach league in array (case when sport_key='football' then array['nfl','cfb'] else array[sport_key] end) loop
      fan_name := case when league='nba' then 'nnamdi' else 'lib' end;
      foreach outcome in array array['correct','wrong','walk-away'] loop
        member_id := gen_random_uuid();
        member_name := 'Fan '||league||' '||outcome;
        perform set_config('request.jwt.claim.role','service_role',true);
        insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_user_meta_data)
        values(member_id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
          member_id::text||'@login.octagon-hq.app','',now(),now(),now(),
          jsonb_build_object('display_name',member_name,'historical_unclaimed',true));
        perform public.register_unclaimed_pin_profile(member_id,member_name,'AF');
        perform set_config('request.jwt.claim.sub',member_id::text,true);
        score := case outcome when 'correct' then 92 when 'wrong' then 72 else 82 end;
        terminal := jsonb_build_object('proof','fixture','fan',fan_name,'sport',league,
          'board_score',82,'native_score',score,'normalized_score',score,'saves',1,
          'unsaved_miss_question_numbers',jsonb_build_array(7),
          'board_question_ids',jsonb_build_array('a','b','c','d','e','f','g','h'),
          'final_question_id','final','final_outcome',outcome);
        perform public.save_daily_challenge_runtime_progress(board_id,member_id,0,
          jsonb_build_object('final_submission',terminal),
          jsonb_build_object('complete',true,'fan',fan_name,'final_outcome',outcome,'final_score',score));
        ctx := public.get_daily_challenge_runtime_context(board_id,member_id);
        if ctx#>'{submission_state,final_submission}' is distinct from terminal
          or ctx->>'official_attempt' is not null then raise exception 'Lost pending final'; end if;
        perform set_config('request.jwt.claim.role','authenticated',true);
        if public.get_daily_challenge_leaderboard(board_day,board_version,sport_key)->>'unlocked' is distinct from 'false'
          then raise exception 'Premature leaderboard access'; end if;
        receipt := public.submit_my_daily_challenge_attempt(board_id,ctx#>'{submission_state,final_submission}');
        if receipt->>'attempt_kind' is distinct from 'official_first'
          or receipt->>'normalized_score' is distinct from score::text then raise exception 'Wrong settlement'; end if;
        perform set_config('request.jwt.claim.role','service_role',true);
        ctx := public.get_daily_challenge_runtime_context(board_id,member_id);
        if ctx#>>'{official_attempt,normalized_score}' is distinct from score::text
          or ctx#>>'{official_attempt,public_result,final_outcome}' is distinct from outcome
          or (select count(*) from private.daily_challenge_attempts
              where profile_id=member_id and daily_challenge_id=board_id)<>1
          then raise exception 'Reconnection did not recover exactly one official result'; end if;
        perform set_config('request.jwt.claim.role','authenticated',true);
        board := public.get_daily_challenge_leaderboard(board_day,board_version,sport_key);
        if (select count(*) from jsonb_array_elements(board->'entries') e
          where e->>'profile_id'=member_id::text and e->>'normalized_score'=score::text
            and e#>>'{result_detail,fan}'=fan_name and e#>>'{result_detail,final_outcome}'=outcome)<>1
          or board::text like '%submission_evidence%' then raise exception 'Leaderboard mismatch %/%',league,outcome; end if;
      end loop;
    end loop;
  end loop;
end
$weekly$;
rollback;
