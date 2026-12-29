-- Operator-only installation. Run atomically, never in PR CI against production.
-- All physical object deletion is performed by the Storage API worker.
set local lock_timeout='2s';
set local statement_timeout='15s';

create table if not exists private.pick_header_retention_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  enabled_at timestamptz
);
alter table private.pick_header_retention_control enable row level security;
revoke all on private.pick_header_retention_control from public, anon, authenticated, service_role;
insert into private.pick_header_retention_control(singleton) values(true) on conflict do nothing;

create table if not exists private.pick_header_retirement_queue (
  path text not null,
  object_id uuid not null,
  object_version text not null,
  event_id text not null,
  previous_header_path text not null,
  previous_width integer not null,
  previous_height integer not null,
  reason text not null check(reason in ('expired','superseded')),
  queued_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key(path,object_version)
);
create unique index if not exists pick_header_retirement_pending_path
  on private.pick_header_retirement_queue(path) where deleted_at is null;
alter table private.pick_header_retirement_queue enable row level security;
revoke all on private.pick_header_retirement_queue from public, anon, authenticated, service_role;

create or replace function private.pick_header_retention_paths(p_event text,p_pointer text)
returns text[] language plpgsql immutable set search_path='' as $fn$
declare m text[]; n integer;
begin
  if p_event is null or p_event !~ '^[a-z0-9][a-z0-9-]*$' then return null; end if;
  if p_pointer=p_event||'/event-header' then return array[p_pointer]; end if;
  m:=regexp_match(p_pointer,'^([a-z0-9][a-z0-9-]*)/event-header-gallery-([2-4])-1$');
  if m is null or m[1]<>p_event then return null; end if;
  n:=m[2]::integer;
  return array(select p_event||'/event-header-gallery-'||n||'-'||i from generate_series(1,n) i);
end $fn$;

-- Serialize canonical header uploads with the stage transaction's event lock.
-- The guard also applies to service-side writers, not just browser RLS.
-- No deletion, metadata rewrite, or change to other buckets occurs here.
create or replace function private.pick_header_retention_storage_guard()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare e public.pick_events%rowtype; event_key text;
begin
  if new.bucket_id is distinct from 'pick-event-headers' then return new; end if;
  if tg_op='UPDATE' then
    if new.name is not distinct from old.name and new.bucket_id is not distinct from old.bucket_id
       and new.version is not distinct from old.version then return new; end if;
  end if;
  event_key:=split_part(new.name,'/',1);
  select * into e from public.pick_events where event_id=event_key for update;
  if exists(select 1 from private.pick_header_retirement_queue q where q.path=new.name and q.deleted_at is null)
    or (e.status='complete' and e.completed_at<=now()-interval '30 days') then
    raise exception 'Retired Picks header cannot be uploaded';
  end if;
  return new;
end $fn$;

-- Reattaching a retired path from a stale owner tab is forbidden.
create or replace function private.pick_header_retention_event_guard()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare paths text[];
begin
  if new.header_storage_path is null or new.header_storage_path is not distinct from old.header_storage_path
    then return new; end if;
  paths:=private.pick_header_retention_paths(new.event_id,new.header_storage_path);
  if (new.status='complete' and new.completed_at<=now()-interval '30 days')
    or exists(select 1 from private.pick_header_retirement_queue q
      where q.deleted_at is null and (q.path=new.header_storage_path or q.path=any(paths))) then
    raise exception 'Retired Picks header cannot be attached';
  end if;
  return new;
end $fn$;

drop trigger if exists hq_pick_header_retention_write_guard on storage.objects;
create trigger hq_pick_header_retention_write_guard before insert or update of name,bucket_id,version
  on storage.objects for each row execute function private.pick_header_retention_storage_guard();
drop trigger if exists hq_pick_header_retention_pointer_guard on public.pick_events;
create trigger hq_pick_header_retention_pointer_guard before update of header_storage_path
  on public.pick_events for each row execute function private.pick_header_retention_event_guard();

-- Recompute the exact candidate inventory under the event lock. A mismatch
-- aborts the transaction; the worker cannot stage from stale planner output.
create or replace function private.pick_header_retention_stage(
  p_event text,p_pointer text,p_revision timestamptz,p_reason text,p_expected jsonb
) returns integer language plpgsql security invoker set search_path='' as $fn$
declare e public.pick_events%rowtype; paths text[]; found_files jsonb; n integer;
begin
  if p_reason not in ('expired','superseded') or jsonb_typeof(p_expected) is distinct from 'array'
    or jsonb_array_length(p_expected) not between 1 and 12 then raise exception 'Invalid retirement batch'; end if;
  select * into strict e from public.pick_events where event_id=p_event for update;
  paths:=private.pick_header_retention_paths(e.event_id,e.header_storage_path);
  if e.status is distinct from 'complete' or e.completed_at is null or e.starts_at is null
    or e.completed_at<e.starts_at or e.completed_at>now()
    or e.updated_at>now()-interval '1 day'
    or e.updated_at is distinct from p_revision or e.header_storage_path is distinct from p_pointer
    or paths is null or e.header_natural_width is null or e.header_natural_height is null
    or exists(select 1 from public.ufc_pick_prep_packages p where p.event_id=p_event
      and (p.starts_at>now() or p.payload->'header'->>'path' is not null))
    or exists(select 1 from unnest(paths) x where not exists(
      select 1 from storage.objects o where o.bucket_id='pick-event-headers' and o.name=x
      and o.id is not null and o.version is not null))
    or (p_reason='expired' and e.completed_at>now()-interval '30 days')
    or (p_reason='superseded' and e.completed_at<=now()-interval '30 days')
    then raise exception 'Event no longer eligible'; end if;
  -- Fail closed on noncanonical names, changed inventory, missing or malformed files.
  if p_reason='expired' and exists(select 1 from storage.objects o
    where o.bucket_id='pick-event-headers' and split_part(o.name,'/',1)=p_event and (
      o.updated_at is null or o.updated_at>now()-interval '7 days' or o.id is null or o.version is null
      or o.name !~ '^[a-z0-9][a-z0-9-]*/event-header(-gallery-(2-[12]|3-[123]|4-[1234]))?$'
      or coalesce(o.metadata->>'size','') !~ '^[1-9][0-9]*$'))
    then raise exception 'Expired inventory is not fully eligible'; end if;
  select jsonb_agg(jsonb_build_object('name',o.name,'object_id',o.id::text,'version',o.version::text)
    order by o.name) into found_files from storage.objects o
    where o.bucket_id='pick-event-headers' and split_part(o.name,'/',1)=p_event
    and o.name ~ '^[a-z0-9][a-z0-9-]*/event-header(-gallery-(2-[12]|3-[123]|4-[1234]))?$'
    and o.updated_at<=now()-interval '7 days' and o.id is not null and o.version is not null
    and coalesce(o.metadata->>'size','') ~ '^[1-9][0-9]*$'
    and (p_reason='expired' or not (o.name=any(paths)));
  if found_files is distinct from p_expected then raise exception 'Retirement inventory changed'; end if;
  if exists(select 1 from public.pick_events other where other.event_id<>p_event
    and other.header_storage_path in (select item->>'name' from jsonb_array_elements(found_files) item))
    then raise exception 'Other event references candidate'; end if;
  insert into private.pick_header_retirement_queue(path,object_id,object_version,event_id,
    previous_header_path,previous_width,previous_height,reason)
  select item->>'name',(item->>'object_id')::uuid,item->>'version',e.event_id,
    e.header_storage_path,e.header_natural_width,e.header_natural_height,p_reason
  from jsonb_array_elements(found_files) item;
  get diagnostics n=row_count;
  if p_reason='expired' then
    update public.pick_events set header_storage_path=null,header_natural_width=null,header_natural_height=null,
      updated_at=now() where event_id=p_event;
  end if;
  return n;
end $fn$;

-- Exact pending receipt, current status, path, and storage version must agree.
-- Never retry a different version or a reactivated event.
create or replace function private.pick_header_retention_state(p_path text,p_version text)
returns text language plpgsql stable security invoker set search_path='' as $fn$
declare q private.pick_header_retirement_queue%rowtype; e public.pick_events%rowtype;
  o storage.objects%rowtype; paths text[];
begin
  select * into q from private.pick_header_retirement_queue where path=p_path and object_version=p_version;
  if not found then return 'blocked'; end if;
  if q.deleted_at is not null then return 'finished'; end if;
  select * into o from storage.objects where bucket_id='pick-event-headers' and name=p_path;
  if not found then return 'missing'; end if;
  if o.id is distinct from q.object_id or o.version::text is distinct from q.object_version then return 'blocked'; end if;
  select * into e from public.pick_events where event_id=q.event_id;
  if not found or e.status is distinct from 'complete' or e.completed_at is null or e.completed_at>now()
    or exists(select 1 from public.ufc_pick_prep_packages p where p.event_id=q.event_id
      and (p.starts_at>now() or p.payload->'header'->>'path' is not null))
    or exists(select 1 from public.pick_events other where other.event_id<>q.event_id and other.header_storage_path=p_path)
    then return 'blocked'; end if;
  if q.reason='expired' then
    if e.header_storage_path is not null or e.completed_at>now()-interval '30 days' then return 'blocked'; end if;
  else
    paths:=private.pick_header_retention_paths(e.event_id,e.header_storage_path);
    if paths is null or p_path=any(paths) or exists(select 1 from unnest(paths) x
       where not exists(select 1 from storage.objects s where s.bucket_id='pick-event-headers' and s.name=x))
       then return 'blocked'; end if;
  end if;
  return 'ready';
end $fn$;

create or replace function private.pick_header_retention_finish(p_path text,p_version text)
returns boolean language plpgsql security invoker set search_path='' as $fn$
begin
  if private.pick_header_retention_state(p_path,p_version)='finished' then return true; end if;
  if private.pick_header_retention_state(p_path,p_version)<>'missing' then return false; end if;
  update private.pick_header_retirement_queue set deleted_at=now()
    where path=p_path and object_version=p_version and deleted_at is null;
  return found;
end $fn$;

revoke all on function private.pick_header_retention_paths(text,text) from public,anon,authenticated,service_role;
revoke all on function private.pick_header_retention_storage_guard() from public,anon,authenticated,service_role;
revoke all on function private.pick_header_retention_event_guard() from public,anon,authenticated,service_role;
revoke all on function private.pick_header_retention_stage(text,text,timestamptz,text,jsonb) from public,anon,authenticated,service_role;
revoke all on function private.pick_header_retention_state(text,text) from public,anon,authenticated,service_role;
revoke all on function private.pick_header_retention_finish(text,text) from public,anon,authenticated,service_role;
