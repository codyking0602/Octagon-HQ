-- Retire Play from live Football and UFC season championship scoring.
-- Keep the existing Picks event scoring, placement curve, season window and
-- API shape. Historical Play attempts, grades, and weekly title data are not deleted.
-- Disable both non-Picks source CTEs so Play-only profiles cannot affect the
-- eligible Picks cohort or its last-place points.
do $migration$
declare
  v_sql text := pg_get_functiondef('public.get_sport_championship(text,integer)'::regprocedure);
  v_start integer;
  v_end integer;
  v_weights text;
begin
  if position('where schedule.sport = p_sport' in v_sql) = 0 then
    raise exception 'Championship daily-history source changed';
  end if;
  v_sql := replace(v_sql, 'where schedule.sport = p_sport',
    'where false and schedule.sport = p_sport');
  v_start := position('  featured_events as (' in v_sql);
  v_end := position('  active_profiles as (' in v_sql);
  if v_start = 0 or v_end <= v_start then
    raise exception 'Championship featured-events source changed';
  end if;
  v_sql := substring(v_sql from 1 for v_start - 1)
    || '  featured_events as (select null::date as week_start where false),' || chr(10)
    || substring(v_sql from v_end);
  v_start := position('  weights as (' in v_sql);
  v_end := position('  scored as (' in v_sql);
  if v_start = 0 or v_end <= v_start then
    raise exception 'Championship weighting source changed';
  end if;
  v_weights := '  weights as (' || chr(10)
    || '    select case when pick_events > 0 then 100 else 0 end as picks_weight,' || chr(10)
    || '      0 as daily_weight, 0 as featured_weight,' || chr(10)
    || '      pick_events, daily_events, featured_events from counts' || chr(10)
    || '  ),' || chr(10);
  v_sql := substring(v_sql from 1 for v_start - 1) || v_weights || substring(v_sql from v_end);
  execute v_sql;
end
$migration$;
notify pgrst, 'reload schema';
