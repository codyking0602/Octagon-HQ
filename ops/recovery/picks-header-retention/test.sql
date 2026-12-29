\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema private;
create schema storage;
create table public.pick_events(event_id text primary key,status text not null,starts_at timestamptz,completed_at timestamptz,updated_at timestamptz,
  header_storage_path text,header_natural_width integer,header_natural_height integer,score integer default 42);
create table public.ufc_pick_prep_packages(event_id text,starts_at timestamptz);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text not null,name text not null,version text,updated_at timestamptz,metadata jsonb,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage,private to authenticated;
grant select on public.pick_events to authenticated;
grant select,insert,update on storage.objects to authenticated;
create policy fixture_read on storage.objects for select to authenticated using(true);
create policy fixture_insert on storage.objects for insert to authenticated with check(true);
create policy fixture_update on storage.objects for update to authenticated using(true) with check(true);

insert into public.pick_events(event_id,status,starts_at,completed_at,updated_at,header_storage_path,header_natural_width,header_natural_height)
select id,status,now()-interval '45 days',now()-age,now()-interval '10 days',id||suffix,1600,900
from (values
 ('old-event','complete',interval '40 days','/event-header'),
 ('old-gallery','complete',interval '40 days','/event-header-gallery-2-1'),
 ('missing-gallery','complete',interval '40 days','/event-header-gallery-2-1'),
 ('recent-event','complete',interval '20 days','/event-header'),
 ('active-event','upcoming',interval '40 days','/event-header'),
 ('future-prep','complete',interval '40 days','/event-header'),
 ('changed-event','complete',interval '40 days','/event-header'),
 ('cross-event','complete',interval '40 days','/event-header'),
 ('other-event','complete',interval '40 days','/event-header'),
 ('malformed-event','complete',interval '40 days','/event-header')
) v(id,status,age,suffix);
update public.pick_events set header_storage_path='cross-event/event-header' where event_id='other-event';
insert into public.ufc_pick_prep_packages values ('future-prep',now()+interval '10 days'),('unbound-prep',now()+interval '10 days');
insert into storage.objects(bucket_id,name,version,updated_at,metadata)
select 'pick-event-headers',name,'v1',now()-interval '10 days','{"size":1000}'::jsonb
from unnest(array['old-event/event-header','old-gallery/event-header-gallery-2-1','old-gallery/event-header-gallery-2-2','missing-gallery/event-header-gallery-2-1','recent-event/event-header','active-event/event-header','future-prep/event-header','unbound-prep/event-header','changed-event/event-header','cross-event/event-header','malformed-event/event-header','malformed-event/unexpected']) name;
update storage.objects set updated_at=now() where name='changed-event/event-header';

\ir install.sql

do $test$
declare e public.pick_events%rowtype; key text; files jsonb; before_count integer;
begin
  select count(*) into before_count from storage.objects;
  if before_count<>12 or exists(select 1 from private.hq_pick_header_retirements) then raise exception 'installation changed live inventory'; end if;
  for key in select unnest(array['missing-gallery','recent-event','active-event','future-prep','unbound-prep','changed-event','cross-event','other-event','malformed-event']) loop
    select * into e from public.pick_events where event_id=key;
    if private.hq_pick_header_claim(key,e.updated_at,e.header_storage_path,private.hq_pick_header_inventory(key)) then raise exception 'unsafe claim %',key; end if;
  end loop;
  select * into e from public.pick_events where event_id='old-event';
  if private.hq_pick_header_claim(e.event_id,e.updated_at-interval '1 second',e.header_storage_path,private.hq_pick_header_inventory(e.event_id)) then raise exception 'stale event claimed'; end if;
  if private.hq_pick_header_claim(e.event_id,e.updated_at,e.header_storage_path,'[]') then raise exception 'stale storage claimed'; end if;
  if not private.hq_pick_header_claim(e.event_id,e.updated_at,e.header_storage_path,private.hq_pick_header_inventory(e.event_id)) then raise exception 'eligible event not claimed'; end if;
  if (select header_storage_path is not null or header_natural_width is not null or header_natural_height is not null or score<>42 or status<>'complete' or updated_at<>e.updated_at from public.pick_events where event_id=e.event_id) then raise exception 'detachment changed unrelated fields'; end if;
  if (select count(*) from storage.objects)<>before_count then raise exception 'SQL deleted storage'; end if;
  begin
    update public.pick_events set status='upcoming' where event_id=e.event_id;
    raise exception 'pending event reopened';
  exception when raise_exception then if sqlerrm<>'Picks artwork retirement pending; retry after cleanup' then raise; end if; end;
  begin
    update public.pick_events set header_storage_path='old-event/event-header',header_natural_width=1600,header_natural_height=900 where event_id=e.event_id;
    raise exception 'pending pointer restored';
  exception when raise_exception then if sqlerrm<>'Picks artwork retirement pending; retry after cleanup' then raise; end if; end;
  update public.pick_events set score=43 where event_id=e.event_id;
  if (select score from public.pick_events where event_id=e.event_id)<>43 then raise exception 'score edits blocked'; end if;
  if private.hq_pick_header_finish(e.event_id) then raise exception 'finish accepted extant storage'; end if;
  update storage.objects set version='v2' where name='old-event/event-header';
  if private.hq_pick_header_pending(e.event_id) is not null then raise exception 'changed version accepted'; end if;
  update storage.objects set version='v1' where name='old-event/event-header';
  files:=private.hq_pick_header_pending(e.event_id);
  if jsonb_array_length(files)<>1 then raise exception 'expected one pending file'; end if;
  -- Simulate a successful Storage API remove in the isolated fixture only.
  delete from storage.objects where name='old-event/event-header';
  if not private.hq_pick_header_finish(e.event_id) then raise exception 'finish rejected empty inventory'; end if;
  if private.hq_pick_header_pending(e.event_id) is not null then raise exception 'finished event still pending'; end if;
  update public.pick_events set status='upcoming' where event_id=e.event_id;
  select * into e from public.pick_events where event_id='old-gallery';
  if not private.hq_pick_header_claim(e.event_id,e.updated_at,e.header_storage_path,private.hq_pick_header_inventory(e.event_id)) then raise exception 'complete gallery rejected'; end if;
  delete from storage.objects where name='old-gallery/event-header-gallery-2-1';
  files:=private.hq_pick_header_pending(e.event_id);
  if jsonb_array_length(files)<>1 or files->0->>'name'<>'old-gallery/event-header-gallery-2-2' then raise exception 'partial removal not recoverable'; end if;
  delete from storage.objects where name='old-gallery/event-header-gallery-2-2';
  if not private.hq_pick_header_finish(e.event_id) then raise exception 'gallery not finished'; end if;
end $test$;

set role authenticated;
do $rls$
declare n integer;
begin
  begin
    insert into storage.objects(bucket_id,name,version,metadata) values('pick-event-headers','recent-event/event-header-gallery-2-1','v1','{"size":1}');
    insert into storage.objects(bucket_id,name,version,metadata) values('pick-event-headers','unbound-prep/event-header-gallery-2-1','v1','{"size":1}');
    insert into storage.objects(bucket_id,name,version,metadata) values('other-bucket','old-gallery/anything','v1','{"size":1}');
  exception when others then raise exception 'active/staged/unrelated writes blocked: %',sqlerrm; end;
  begin
    insert into storage.objects(bucket_id,name,version,metadata) values('pick-event-headers','old-gallery/event-header','v1','{"size":1}');
    raise exception 'expired insert allowed';
  exception when insufficient_privilege then null; end;
  update storage.objects set version='v2' where name='cross-event/event-header';
  get diagnostics n=row_count;
  if n<>0 then raise exception 'expired update allowed'; end if;
  begin
    perform private.hq_pick_header_pending('old-event');
    raise exception 'private operator function exposed';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from private.hq_pick_header_retirements;
    raise exception 'private ledger exposed';
  exception when insufficient_privilege then null; end;
end $rls$;
reset role;
select 'PASS: claim, detachment, immutable versions, partial retry, pending protection, role restrictions and unrelated data' as proof;
