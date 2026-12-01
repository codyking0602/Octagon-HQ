begin;
do $$
declare v_start date;
begin
  v_start:=private.ensure_current_football_weekly_gm('2026-12-20 12:00 America/Chicago'::timestamptz);
  if v_start<>date '2026-12-01' then raise exception 'Expected December monthly GM'; end if;
  if not exists(select 1 from private.football_weekly_gm_events where week_start=v_start
    and closes_at='2027-01-01 00:00 America/Chicago'::timestamptz) then
    raise exception 'December GM must close at next Central month'; end if;
  if private.ensure_current_football_weekly_gm('2027-01-15 12:00 America/Chicago'::timestamptz)<>date '2027-01-01' then
    raise exception 'January GM monthly period drift'; end if;
  if position('attempt.week_start=v_event.week_start' in pg_get_functiondef('public.get_my_football_weekly_gm()'::regprocedure))=0
    or position('then ''[]''::jsonb else' in pg_get_functiondef('public.get_my_football_weekly_gm()'::regprocedure))>0 then
    raise exception 'Current-month GM standings must use current event scores';
  end if;
  if position('attempt.week_start=v_period' in pg_get_functiondef('public.get_football_weekly_gm_result(text,uuid)'::regprocedure))=0
    or position('Finish your own franchise' in pg_get_functiondef('public.get_football_weekly_gm_result(text,uuid)'::regprocedure))=0 then
    raise exception 'GM drilldown must be period-bound and completion-guarded';
  end if;
end $;
rollback;
