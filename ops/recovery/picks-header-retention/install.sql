-- Operator-only installation; reviewed and applied once after isolated proof.
-- All storage object reads are metadata-only. Physical deletion uses Storage API.
create table private.hq_pick_header_retirements (
  event_id text primary key,
  original_path text not null,
  original_width integer not null,
  original_height integer not null,
  completed_at timestamptz not null,
  objects jsonb not null check(jsonb_typeof(objects)='array' and jsonb_array_length(objects) between 1 and 10),
  queued_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table private.hq_pick_header_retirements enable row level security;
revoke all on private.hq_pick_header_retirements from public, anon, authenticated, service_role;

-- A pending retirement must never race an event reopening or pointer reattachment.
-- Other game/score edits are unaffected. Older completed events cannot attach new art.
create function private.hq_guard_pick_header_retirement() returns trigger
language plpgsql security definer set search_path='' as $guard$
begin
  if exists(select 1 from private.hq_pick_header_retirements r where r.event_id=old.event_id and r.finished_at is null)
    and (new.event_id is distinct from old.event_id or new.status is distinct from 'complete'
      or new.completed_at is distinct from old.completed_at or new.header_storage_path is not null
      or new.header_natural_width is not null or new.header_natural_height is not null) then
    raise exception 'Picks artwork retirement pending; retry after cleanup';
  end if;
  if new.status='complete' and new.completed_at<=now()-interval '30 days'
     and new.header_storage_path is not null and
     (new.header_storage_path is distinct from old.header_storage_path
      or new.header_natural_width is distinct from old.header_natural_width
      or new.header_natural_height is distinct from old.header_natural_height) then
    raise exception 'Completed event artwork expires after 30 days';
  end if;
  return new;
end $guard$;
revoke all on function private.hq_guard_pick_header_retirement() from public, anon, authenticated, service_role;
create trigger hq_guard_pick_header_retirement before update of event_id,status,completed_at,header_storage_path,header_natural_width,header_natural_height on public.pick_events
for each row execute function private.hq_guard_pick_header_retirement();

-- Existing owner policies still govern all writes; these restrictive policies
-- only forbid new/replaced artwork on expired completed events. Unbound staging,
-- other buckets and public reads remain untouched.
create policy hq_expired_pick_header_insert on storage.objects as restrictive for insert to authenticated
with check(bucket_id <> 'pick-event-headers' or not exists(
  select 1 from public.pick_events e where e.event_id=split_part(storage.objects.name,'/',1)
  and e.status='complete' and e.completed_at<=now()-interval '30 days'));
create policy hq_expired_pick_header_update on storage.objects as restrictive for update to authenticated
using(bucket_id <> 'pick-event-headers' or not exists(
  select 1 from public.pick_events e where e.event_id=split_part(storage.objects.name,'/',1)
  and e.status='complete' and e.completed_at<=now()-interval '30 days'))
with check(bucket_id <> 'pick-event-headers' or not exists(
  select 1 from public.pick_events e where e.event_id=split_part(storage.objects.name,'/',1)
  and e.status='complete' and e.completed_at<=now()-interval '30 days'));

create function private.hq_pick_header_inventory(p_event text) returns jsonb
language sql stable security invoker set search_path='' as $inventory$
  select coalesce(jsonb_agg(jsonb_build_object('name',o.name,'object_id',o.id::text,'version',o.version,'bytes',
    case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else null end) order by o.name),'[]'::jsonb)
  from storage.objects o where o.bucket_id='pick-event-headers' and split_part(o.name,'/',1)=p_event
$inventory$;

create function private.hq_pick_header_claim(p_event text,p_updated timestamptz,p_path text,p_objects jsonb)
returns boolean language plpgsql security invoker set search_path='' as $claim$
declare e public.pick_events%rowtype; files jsonb; gallery text[]; i integer; n integer;
begin
  if p_event is null or p_event !~ '^[a-z0-9][a-z0-9-]*$' or p_updated is null or p_path is null then return false; end if;
  select * into e from public.pick_events where event_id=p_event for update;
  if not found or e.status is distinct from 'complete' or e.completed_at is null or e.starts_at is null
     or e.starts_at>e.completed_at or e.completed_at>now()-interval '30 days'
     or e.updated_at is distinct from p_updated or e.updated_at>now()-interval '1 day'
     or e.header_storage_path is distinct from p_path
     or coalesce(e.header_natural_width,0)<1 or coalesce(e.header_natural_height,0)<1
     or exists(select 1 from private.hq_pick_header_retirements where event_id=p_event)
     or exists(select 1 from public.ufc_pick_prep_packages where event_id=p_event and starts_at>now())
     or exists(select 1 from public.pick_events x where x.event_id<>p_event and split_part(x.header_storage_path,'/',1)=p_event)
    then return false; end if;
  files:=private.hq_pick_header_inventory(p_event);
  if files is distinct from p_objects or jsonb_array_length(files) not between 1 and 10 then return false; end if;
  -- Every object under the event must be a recognized header and unchanged for a week.
  -- Unexpected names, versions, sizes, or incomplete galleries fail closed.
  if exists(select 1 from storage.objects o where o.bucket_id='pick-event-headers' and split_part(o.name,'/',1)=p_event
    and (o.name !~ ('^'||p_event||'/event-header(-gallery-(2-[12]|3-[123]|4-[1234]))?$')
         or o.version is null or o.version='' or o.updated_at is null or o.updated_at>now()-interval '7 days'
         or coalesce(o.metadata->>'size','') !~ '^[1-9][0-9]*$')) then return false; end if;
  if p_path=p_event||'/event-header' then
    if not exists(select 1 from jsonb_array_elements(files) f where f->>'name'=p_path) then return false; end if;
  else
    gallery:=regexp_match(p_path,'^'||p_event||'/event-header-gallery-([2-4])-1$');
    if gallery is null then return false; end if;
    n:=gallery[1]::integer;
    for i in 1..n loop
      if not exists(select 1 from jsonb_array_elements(files) f where f->>'name'=p_event||'/event-header-gallery-'||n||'-'||i) then return false; end if;
    end loop;
  end if;
  insert into private.hq_pick_header_retirements(event_id,original_path,original_width,original_height,completed_at,objects)
    values(p_event,p_path,e.header_natural_width,e.header_natural_height,e.completed_at,files);
  -- Existing recap renderers support null header metadata. No score, event identity,
  -- pick, account, or history row is deleted; only three artwork fields change.
  update public.pick_events set header_storage_path=null,header_natural_width=null,header_natural_height=null where event_id=p_event;
  return true;
end $claim$;

create function private.hq_pick_header_pending(p_event text) returns jsonb
language plpgsql security invoker set search_path='' as $pending$
declare r private.hq_pick_header_retirements%rowtype; e public.pick_events%rowtype; files jsonb;
begin
  select * into r from private.hq_pick_header_retirements where event_id=p_event and finished_at is null;
  if not found then return null; end if;
  select * into e from public.pick_events where event_id=p_event;
  if not found or e.status is distinct from 'complete' or e.completed_at is distinct from r.completed_at
    or e.completed_at>now()-interval '30 days' or e.header_storage_path is not null
    or e.header_natural_width is not null or e.header_natural_height is not null
    or exists(select 1 from public.ufc_pick_prep_packages where event_id=p_event and starts_at>now())
    or exists(select 1 from public.pick_events x where x.event_id<>p_event and split_part(x.header_storage_path,'/',1)=p_event)
    then return null; end if;
  files:=private.hq_pick_header_inventory(p_event);
  if exists(select 1 from jsonb_array_elements(files) f where not (r.objects @> jsonb_build_array(f))) then return null; end if;
  return files;
end $pending$;

create function private.hq_pick_header_finish(p_event text) returns boolean
language plpgsql security invoker set search_path='' as $finish$
begin
  if private.hq_pick_header_pending(p_event) is distinct from '[]'::jsonb then return false; end if;
  update private.hq_pick_header_retirements set finished_at=now() where event_id=p_event and finished_at is null;
  return found;
end $finish$;

revoke all on function private.hq_pick_header_inventory(text) from public,anon,authenticated,service_role;
revoke all on function private.hq_pick_header_claim(text,timestamptz,text,jsonb) from public,anon,authenticated,service_role;
revoke all on function private.hq_pick_header_pending(text) from public,anon,authenticated,service_role;
revoke all on function private.hq_pick_header_finish(text) from public,anon,authenticated,service_role;
