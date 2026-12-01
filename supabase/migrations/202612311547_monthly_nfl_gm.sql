-- Calendar-month NFL GM from December 1 Central; existing weeks and
-- attempts remain historical. No new competition leaderboard is published.
create or replace function private.ensure_current_football_weekly_gm(p_at timestamptz default now())
returns date language plpgsql volatile security definer set search_path = '' as $$
declare
  v_today date := (p_at at time zone 'America/Chicago')::date;
  v_week_start date;
  v_close date;
begin
  if v_today < date '2026-11-10' then return null; end if;
  if v_today >= date '2026-12-01' then
    v_week_start := date_trunc('month',v_today::timestamp)::date;
    v_close := (v_week_start + interval '1 month')::date;
  else
    v_week_start := date '2026-11-10' + ((v_today - date '2026-11-10') / 7) * 7;
    v_close := v_week_start + 7;
  end if;
  insert into private.football_weekly_gm_events (week_start,opens_at,closes_at,subject_key)
  values (v_week_start,v_week_start::timestamp at time zone 'America/Chicago',
    v_close::timestamp at time zone 'America/Chicago','nfl-gm-championship')
  on conflict (week_start) do update set closes_at=excluded.closes_at
    where football_weekly_gm_events.week_start >= date '2026-12-01'
      and football_weekly_gm_events.subject_key=excluded.subject_key
      and football_weekly_gm_events.opens_at=excluded.opens_at
      and football_weekly_gm_events.closes_at < excluded.closes_at;
  return v_week_start;
end;
$$;
revoke all on function private.ensure_current_football_weekly_gm(timestamptz) from public, anon, authenticated;

do $migration$
declare v_sql text; v_start integer; v_end integer;
begin
  v_sql := pg_get_functiondef('public.get_my_football_weekly_gm()'::regprocedure);
  if position('''leaderboard'', coalesce((' in v_sql)=0 then raise exception 'GM leaderboard shape changed'; end if;
  v_start := position('''leaderboard'', coalesce((' in v_sql);
  v_end := position('),''[]''::jsonb)' in substring(v_sql from v_start));
  if v_end=0 then raise exception 'GM leaderboard end changed'; end if;
  v_end := v_start + v_end - 1 + length('),''[]''::jsonb)');
  v_sql := substring(v_sql from 1 for v_start-1)
    || '''leaderboard'', case when v_event.week_start >= date ''2026-12-01'' then ''[]''::jsonb else '
    || substring(v_sql from v_start + length('''leaderboard'', ') for v_end-v_start-length('''leaderboard'', '))
    || ' end' || substring(v_sql from v_end);
  execute v_sql;
  v_sql := pg_get_functiondef('public.get_football_weekly_gm_history()'::regprocedure);
  if position('and event.closes_at <= now()' in v_sql)=0 then raise exception 'GM history source changed'; end if;
  execute replace(v_sql,'and event.closes_at <= now()','and event.closes_at <= now() and event.week_start < date ''2026-12-01''');
end
$migration$;
notify pgrst,'reload schema';
