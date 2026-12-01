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
rollback;
