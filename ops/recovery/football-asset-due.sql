-- Phase 4 operator SQL. Preserve the existing job and protected HTTP call.
-- Apply only after exact-head verification and private rollback capture.
begin;
create or replace function private.football_asset_verification_due(at_time timestamptz)
returns boolean language plpgsql stable security invoker set search_path = pg_catalog as $due$
declare
 local_at timestamp := at_time at time zone 'America/Chicago';
 dow integer := extract(isodow from local_at)::int;
 editorial_tuesday date := local_at::date + case when dow=1 then 1 else -((dow+5)%7) end;
 pkg record;
 sport text;
 choice jsonb;
 entry jsonb;
 prepared jsonb;
 ready jsonb;
begin
 if at_time is null then return true; end if;
 if dow=1 and local_at::time<time '21:00' then return false; end if;
 for pkg in select choices,production from public.football_weekly_content_packages
   where week_of=editorial_tuesday and status in ('draft','ready')
 loop
   -- Only skip on normal no-work states. Unexpected shapes go through the
   -- existing authorized Edge handler, never silently suppress verification.
   if jsonb_typeof(pkg.choices) is distinct from 'object'
      or jsonb_typeof(pkg.production) is distinct from 'object' then return true; end if;
   foreach sport in array array['cfb','nfl'] loop
     choice := pkg.choices->sport;
     entry := pkg.production->sport;
     if choice is null or choice='null'::jsonb or entry is null or entry='null'::jsonb then continue; end if;
     if jsonb_typeof(choice) is distinct from 'object'
        or jsonb_typeof(entry) is distinct from 'object' then return true; end if;
     prepared := entry->'prepared_at';
     ready := entry->'ready_at';
     if prepared is null or prepared='null'::jsonb or prepared='""'::jsonb then continue; end if;
     if jsonb_typeof(prepared) is distinct from 'string' then return true; end if;
     perform (entry->>'prepared_at')::timestamptz;
     if ready is null or ready='null'::jsonb or ready='""'::jsonb
        or jsonb_typeof(ready) is distinct from 'string' then return true; end if;
     perform (entry->>'ready_at')::timestamptz;
   end loop;
 end loop;
 return false;
exception when others then return true;
end $due$;
revoke all on function private.football_asset_verification_due(timestamptz) from public, anon, authenticated;
do $guard$
declare j cron.job%rowtype;
begin
 select * into strict j from cron.job where jobname='octagon-hq-football-editorial-verify-assets';
 if j.username<>current_user or not j.active or j.schedule<>'*/5 * * * *'
    or j.command !~* '^\s*select\s+net\.http_post\s*\('
    or j.command not like '%/functions/v1/football-weekly-publisher%'
    or j.command not like '%x-octagon-scheduler-token%'
    or j.command not like '%vault.decrypted_secrets%'
    or j.command not like '%"mode":"scheduled"%'
    or length(j.command)-length(replace(j.command,'net.http_post',''))<>length('net.http_post')
 then raise exception 'Review current job owner and command before applying'; end if;
 perform cron.alter_job(j.jobid,command=>format(
   'do $verify$ begin if private.football_asset_verification_due(now()) then execute %L; end if; end $verify$',j.command));
end $guard$;
commit;
