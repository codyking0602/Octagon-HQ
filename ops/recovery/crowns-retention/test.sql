create role anon;
create role authenticated;
create role service_role;
create schema storage;
create table storage.objects(name text,bucket_id text,id text,version text,metadata jsonb,created_at timestamptz,updated_at timestamptz);
create table public.crowns_cards(front_path text,back_path text);
create table public.crowns_variants(like public.crowns_cards);
create view public.crowns_member_cards as select * from public.crowns_cards;
create view public.crowns_member_variants as select * from public.crowns_variants;
\ir install.sql
do $$
declare p text:='variants/12/back-12345678-1234-4234-9234-123456789abc.png';
 d text:='derived/v1-'||replace(p,'/','_')||'-thumb.webp';
begin
 assert private.crowns_gc_source(d) is not distinct from p;
 insert into storage.objects values(d,'crowns-card-assets','1','v','{"size":4}',now(),now());
 perform private.crowns_gc_tick();
 assert not exists(table private.crowns_gc);
 update storage.objects set created_at=now()-interval '40 days',updated_at=now()-interval '40 days';
 insert into public.crowns_variants values(null,p);
 perform private.crowns_gc_tick();
 assert not exists(table private.crowns_gc);
 delete from public.crowns_variants;
 perform private.crowns_gc_tick();
 assert exists(select from private.crowns_gc where claimed is null);
 update private.crowns_gc set observed=now()-interval '8 days';
 update storage.objects set version='new';
 perform private.crowns_gc_tick();
 assert exists(select from private.crowns_gc where claimed is null);
 update private.crowns_gc set observed=now()-interval '8 days';
 assert (select count(*) from private.crowns_gc_tick())=1;
 assert (select count(*) from private.crowns_gc_tick())=1;
 assert not private.crowns_gc_allowed(d);
 begin
 insert into public.crowns_cards values(p,null);
 raise exception 'guard failed' using errcode='22000';
 exception when raise_exception then null; end;
end $$;
