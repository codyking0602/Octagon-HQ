\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create schema private;
create schema storage;
create table public.pick_events (
  event_id text primary key,status text,starts_at timestamptz,completed_at timestamptz,
  updated_at timestamptz,header_storage_path text,header_natural_width integer,header_natural_height integer
);
create table public.ufc_pick_prep_packages(event_id text,starts_at timestamptz,payload jsonb);
create table storage.objects(
  id uuid primary key, bucket_id text, name text, version text, updated_at timestamptz,metadata jsonb,
  unique(bucket_id,name)
);
insert into public.pick_events values
 ('old','complete',now()-interval '42 days',now()-interval '41 days',now()-interval '40 days','old/event-header-gallery-2-1',1600,800),
 ('recent','complete',now()-interval '13 days',now()-interval '12 days',now()-interval '11 days','recent/event-header',1600,800),
 ('future','upcoming',now()+interval '3 days',null,now()-interval '2 days','future/event-header',1600,800),
 ('prep','complete',now()-interval '42 days',now()-interval '41 days',now()-interval '40 days','prep/event-header',1600,800);
insert into public.ufc_pick_prep_packages values ('prep',now()+interval '5 days','{}');
insert into storage.objects values
 ('00000000-0000-0000-0000-000000000001','pick-event-headers','old/event-header-gallery-2-1','00000000-0000-0000-0000-000000000011',now()-interval '40 days','{"size":100}'),
 ('00000000-0000-0000-0000-000000000002','pick-event-headers','old/event-header-gallery-2-2','00000000-0000-0000-0000-000000000012',now()-interval '40 days','{"size":100}'),
 ('00000000-0000-0000-0000-000000000003','pick-event-headers','recent/event-header','00000000-0000-0000-0000-000000000013',now()-interval '11 days','{"size":100}'),
 ('00000000-0000-0000-0000-000000000004','pick-event-headers','recent/event-header-gallery-2-1','00000000-0000-0000-0000-000000000014',now()-interval '11 days','{"size":100}'),
 ('00000000-0000-0000-0000-000000000005','pick-event-headers','future/event-header','00000000-0000-0000-0000-000000000015',now()-interval '11 days','{"size":100}'),
 ('00000000-0000-0000-0000-000000000006','pick-event-headers','prep/event-header','00000000-0000-0000-0000-000000000016',now()-interval '40 days','{"size":100}');
\ir install.sql
do $test$
declare expected jsonb; n integer; rev timestamptz; rejected boolean;
begin
  if (select enabled from private.pick_header_retention_control) then raise exception 'Unsafe default'; end if;
  if has_table_privilege('authenticated','private.pick_header_retirement_queue','SELECT')
    or has_function_privilege('service_role','private.pick_header_retention_stage(text,text,timestamptz,text,jsonb)','EXECUTE')
    then raise exception 'Private retirement state exposed'; end if;
  select updated_at into rev from public.pick_events where event_id='old';
  select jsonb_agg(jsonb_build_object('name',name,'object_id',id::text,'version',version) order by name)
    into expected from storage.objects where name like 'old/%';
  rejected:=false;
  begin
    perform private.pick_header_retention_stage('old','old/event-header-gallery-2-1',rev,'expired',jsonb_build_array(expected->0));
  exception when others then rejected:=true; end;
  if not rejected or exists(select 1 from private.pick_header_retirement_queue) then raise exception 'Partial gallery accepted'; end if;
  n:=private.pick_header_retention_stage('old','old/event-header-gallery-2-1',rev,'expired',expected);
  if n<>2 or (select header_storage_path from public.pick_events where event_id='old') is not null
    or (select count(*) from storage.objects)<>6 then raise exception 'Invalid staging'; end if;
  if private.pick_header_retention_state('old/event-header-gallery-2-1','00000000-0000-0000-0000-000000000011')<>'ready'
    then raise exception 'Retired file not ready'; end if;
  rejected:=false;
  begin
    update public.pick_events set header_storage_path='old/event-header-gallery-2-1' where event_id='old';
  exception when others then rejected:=true; end;
  if not rejected then raise exception 'Old pointer reattachment allowed'; end if;
  rejected:=false;
  begin
    update storage.objects set version='changed' where name='old/event-header-gallery-2-1';
  exception when others then rejected:=true; end;
  if not rejected then raise exception 'Pending object replacement allowed'; end if;
  -- Test fixture ONLY: mimic the API's committed metadata removal.
  delete from storage.objects where name='old/event-header-gallery-2-1';
  if not private.pick_header_retention_finish('old/event-header-gallery-2-1','00000000-0000-0000-0000-000000000011')
    or not private.pick_header_retention_finish('old/event-header-gallery-2-1','00000000-0000-0000-0000-000000000011')
    then raise exception 'Retry not idempotent'; end if;
  -- Reactivation blocks a pending deletion and prevents stale path reuse.
  update public.pick_events set status='upcoming' where event_id='old';
  if private.pick_header_retention_state('old/event-header-gallery-2-2','00000000-0000-0000-0000-000000000012')<>'blocked'
    then raise exception 'Reactivated event not protected'; end if;
  -- Active upload and unrelated bucket writes still work.
  update storage.objects set version='new-future-version' where name='future/event-header';
  insert into storage.objects values('00000000-0000-0000-0000-000000000099','other','old/event-header',null,now(),'{}');
  select updated_at into rev from public.pick_events where event_id='recent';
  select jsonb_agg(jsonb_build_object('name',name,'object_id',id::text,'version',version) order by name)
    into expected from storage.objects where name='recent/event-header-gallery-2-1';
  n:=private.pick_header_retention_stage('recent','recent/event-header',rev,'superseded',expected);
  if n<>1 or (select header_storage_path from public.pick_events where event_id='recent')<>'recent/event-header'
    or private.pick_header_retention_state('recent/event-header-gallery-2-1','00000000-0000-0000-0000-000000000014')<>'ready'
    then raise exception 'Superseded header handling invalid'; end if;
  select updated_at into rev from public.pick_events where event_id='prep';
  select jsonb_agg(jsonb_build_object('name',name,'object_id',id::text,'version',version) order by name)
    into expected from storage.objects where name='prep/event-header';
  rejected:=false;
  begin
    perform private.pick_header_retention_stage('prep','prep/event-header',rev,'expired',expected);
  exception when others then rejected:=true; end;
  if not rejected then raise exception 'Future prep not protected'; end if;
end $test$;
rollback;
