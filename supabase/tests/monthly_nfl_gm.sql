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
end $$;
rollback;
