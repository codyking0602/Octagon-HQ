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
