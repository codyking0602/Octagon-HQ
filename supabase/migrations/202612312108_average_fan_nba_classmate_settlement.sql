-- #2826: the NBA client permits Nnamdi but the canonical terminal grader
-- rejected that classmate after progress had already been saved. Preserve the
-- established whitelist for all legacy submissions; admit Nnamdi only for NBA.
-- Existing completed progress is retried by finalizePending on normal refresh.
do $patch$
declare
  v_signature constant regprocedure := 'private.grade_average_fan_daily(jsonb,jsonb)'::regprocedure;
  v_definition text;
  v_old constant text := 'or v_fan not in (''cody'', ''shane'', ''troy'', ''tyler'', ''lib'')';
  v_new constant text := 'or (v_fan not in (''cody'', ''shane'', ''troy'', ''tyler'', ''lib'') and not (v_sport = ''nba'' and v_fan = ''nnamdi''))';
begin
  select pg_get_functiondef(v_signature::oid) into strict v_definition;
  if position(v_new in v_definition) = 0 then
    if position(v_old in v_definition) = 0 then
      raise exception 'Average Fan classmate gate changed; refuse unreviewed patch';
    end if;
    execute replace(v_definition, v_old, v_new);
  end if;
  select pg_get_functiondef(v_signature::oid) into strict v_definition;
  if position(v_new in v_definition) = 0 then
    raise exception 'Average Fan NBA classmate patch did not apply exactly';
  end if;
end
$patch$;

notify pgrst, 'reload schema';
