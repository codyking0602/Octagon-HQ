-- Run only in a reviewed maintenance window. Retains the existing job and its protected HTTP call.
begin;
create or replace function private.football_asset_verification_due(at_time timestamptz)
returns boolean language sql stable security invoker set search_path = pg_catalog as $due$
with local_now as (
 select at_time at time zone 'America/Chicago' as local_at
), editorial as (
 select local_at, extract(isodow from local_at)::int as dow,
 local_at::date + case when extract(isodow from local_at)=1 then 1
   else -((extract(isodow from local_at)::int+5)%7) end as editorial_tuesday
 from local_now
)
select
       (not (e.dow=1 and e.local_at::time<time '21:00')) and exists (
        select 1 from public.football_weekly_content_packages p
        cross join lateral (values ('cfb'),('nfl')) as scope(sport)
        where p.week_of=e.editorial_tuesday and p.status in ('draft','ready')
          and jsonb_typeof(p.choices->scope.sport)='object'
          and jsonb_typeof(p.production->scope.sport)='object'
          and coalesce(p.production->scope.sport->'prepared_at' not in ('null'::jsonb,'false'::jsonb,'0'::jsonb,'""'::jsonb),false)
          and not coalesce(p.production->scope.sport->'ready_at' not in ('null'::jsonb,'false'::jsonb,'0'::jsonb,'""'::jsonb),false)
       )
from editorial e;

$due$;
revoke all on function private.football_asset_verification_due(timestamptz) from public;
do $guard$
declare j cron.job%rowtype;
begin
  select * into strict j from cron.job where jobname='octagon-hq-football-editorial-verify-assets';
  if j.username<>current_user or j.command !~* '^\s*select\s+net\.http_post\s*\(' then
    raise exception 'Review current job owner and command before applying';
  end if;
  perform cron.alter_job(j.jobid,command=>format(
    'do $verify$ begin if private.football_asset_verification_due(now()) then execute %L; end if; end $verify$',j.command));
end $guard$;
commit;
