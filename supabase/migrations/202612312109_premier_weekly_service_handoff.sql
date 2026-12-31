-- Only protected intake may bind approval to an already sealed successor.
-- This migration authorizes nothing. No schedule, role or existing function changes.
create table private.premier_weekly_authorizations (
  version text primary key references private.premier_weekly_seals(version),
  certification_sha256 text not null check (certification_sha256 ~ '^[a-f0-9]{64}$'),
  approval_sha256 text not null check (approval_sha256 ~ '^[a-f0-9]{64}$'),
  opens_on date not null,
  ends_on date not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '48 hours',
  check (expires_at>issued_at and expires_at<=issued_at+interval '48 hours'),
  check (version ~ '^(ufc|football|nba)-weekly-premier-v([2-9]|[1-9][0-9]{1,5})$'),
  check (ends_on-opens_on=case when version like 'football-%' then 167 else 83 end)
);
alter table private.premier_weekly_authorizations enable row level security;
revoke all on private.premier_weekly_authorizations from public, anon, authenticated, service_role;

-- The management role cannot stand in for a service JWT. A service JWT alone
-- cannot issue approval. Keep the original installer as the only schedule writer.
create function public.activate_authorized_premier_successor(
  p_version text, p_digest text, p_approval text
) returns boolean language plpgsql security definer set search_path = '' as $fn$
declare
  v_sport text;
  v_anchor date;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service authorization required' using errcode='42501';
  end if;
  select r.sport,r.anchor_monday into v_sport,v_anchor
  from private.premier_weekly_authorizations a
  join private.premier_weekly_releases r using(version,certification_sha256)
  join private.premier_weekly_seals z using(version)
  where a.version=p_version and a.certification_sha256=p_digest and a.approval_sha256=p_approval
    and a.issued_at<=now() and a.expires_at>now() and a.opens_on=r.anchor_monday
    and a.ends_on=a.opens_on+case when r.sport='football' then 167 else 83 end
  for update of a;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtext('premier-weekly-calendar'),hashtext(v_sport));
  if not exists (select from private.daily_challenge_schedule_versions where version=p_version) then
    perform private.install_sealed_premier_weekly_schedule(p_version,p_digest);
  end if;
  if not exists (
    select from private.daily_challenge_schedule_versions s
    where s.version=p_version and s.sport=v_sport and s.starts_on=v_anchor
      and s.anchor_day=v_anchor and s.time_zone='America/Chicago'
      and s.game_cycle=array(select game_type from private.premier_weekly_boards
        where version=p_version order by slot)
  ) then raise exception 'Weekly installation readback mismatch'; end if;
  return true;
end
$fn$;
revoke all on function public.activate_authorized_premier_successor(text,text,text) from public,anon,authenticated;
grant execute on function public.activate_authorized_premier_successor(text,text,text) to service_role;
notify pgrst,'reload schema';
