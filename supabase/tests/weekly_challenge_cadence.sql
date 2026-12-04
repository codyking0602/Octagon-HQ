begin;
select set_config('request.jwt.claim.role','service_role',true);
do $$
declare s text; d jsonb; e jsonb; n jsonb;
begin
  foreach s in array array['ufc','football','nba'] loop
    d:=public.get_daily_challenge_materialization_request(s,timestamptz '2026-12-07 06:00:00+00');
    e:=public.get_daily_challenge_materialization_request(s,timestamptz '2026-12-14 05:59:59+00');
    n:=public.get_daily_challenge_materialization_request(s,timestamptz '2026-12-14 06:00:00+00');
    if d->>'central_day' is distinct from '2026-12-07' or d->>'schedule_version' is distinct from s||'-weekly-v1' or e->>'central_day' is distinct from d->>'central_day' or e->>'expected_game' is distinct from d->>'expected_game' or n->>'central_day' is distinct from '2026-12-14' or n->>'content_day'=d->>'content_day' then raise exception 'Weekly cadence mismatch for %: % % %',s,d,e,n; end if;
    if d->>'expected_game' is distinct from private.daily_challenge_expected_game(d->>'content_schedule_version',(d->>'content_day')::date) then raise exception 'Weekly content cursor mismatch for %',s; end if;
  end loop;
end $$;
do $$
declare s text; frozen date; v text; d date; r jsonb;
begin
  foreach s in array array['ufc','football','nba'] loop
    frozen:=case when s='ufc' then date '2026-12-02' else date '2026-12-03' end;
    v:=private.daily_challenge_schedule_for_day(frozen,s);
    for d in select generate_series(date '2026-12-03',date '2026-12-06',interval '1 day')::date loop
      if private.daily_challenge_active_day(d,s) is distinct from frozen then raise exception 'Bridge board drift for % on %',s,d; end if;
      r:=public.get_daily_challenge_materialization_request(s,(d::timestamp + interval '12 hours') at time zone 'America/Chicago');
      if r->>'central_day' is distinct from frozen::text or r->>'schedule_version' is distinct from v then raise exception 'Bridge materialization changed for %: %',s,r; end if;
      if private.daily_challenge_bridge_write_allowed(d,frozen,v) is distinct from true
        or private.daily_challenge_bridge_write_allowed(d,frozen-1,v) is distinct from false
        or private.daily_challenge_bridge_write_allowed(d,frozen+1,v) is distinct from false then raise exception 'Bridge write window mismatch for %',s; end if;
    end loop;
    if private.daily_challenge_bridge_write_allowed(date '2026-12-07',frozen,v) is not null
      or private.daily_challenge_active_day(date '2026-12-07',s) is distinct from date '2026-12-07' then raise exception 'Monday cutover mismatch for %',s; end if;
  end loop;
  if private.daily_challenge_active_day(date '2026-12-02','football') is distinct from date '2026-12-02' then raise exception 'Historical board changed'; end if;
end $$;
rollback;
