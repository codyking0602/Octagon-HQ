-- Operator installation on main only. No changes to Storage metadata.
create schema if not exists private;
create table if not exists private.crowns_gc (
 source text primary key, inventory jsonb not null, observed timestamptz not null default now(),
 claimed timestamptz, finished timestamptz
);
alter table private.crowns_gc enable row level security;
revoke all on private.crowns_gc from public, anon, authenticated, service_role;

create or replace function private.crowns_gc_source(path text) returns text
language sql immutable strict set search_path='' as $$
 with candidate as (
 select case when path ~ '^derived/v1-[^/]+-(thumb|viewer)[.]webp$'
 then replace(regexp_replace(substr(path,12),'-(thumb|viewer)[.]webp$',''),'_','/')
 else path end as s)
 select s from candidate where s ~ '^(cards|variants)/[1-9][0-9]*/(front|back)-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](png|jpg|webp|avif)$'
 and path in (s,'derived/v1-'||replace(s,'/','_')||'-thumb.webp','derived/v1-'||replace(s,'/','_')||'-viewer.webp')
$$;

create or replace view private.crowns_gc_inventory as
with refs as (
 select unnest(array[front_path,back_path]) p from public.crowns_cards
 union select unnest(array[front_path,back_path]) from public.crowns_variants
 union select unnest(array[front_path,back_path]) from public.crowns_member_cards
 union select unnest(array[front_path,back_path]) from public.crowns_member_variants
), assets as materialized (
 select private.crowns_gc_source(name) source,name,id,version,metadata->>'size' bytes,created_at,updated_at
 from storage.objects where bucket_id='crowns-card-assets'
)
select source,jsonb_agg(jsonb_build_object('name',name,'id',id,'version',version,'bytes',bytes) order by name) inventory,
 bool_and(coalesce(version<>'' and bytes ~ '^[0-9]+$' and created_at<now()-interval '30 days'
 and updated_at<now()-interval '30 days',false)) mature,
 bool_or(exists(select from refs where strpos(p,source)>0 or strpos(p,name)>0 or strpos(p,replace(source,'/','_'))>0)) protected
from assets where source is not null group by source;
revoke all on private.crowns_gc_inventory from public, anon, authenticated, service_role;

-- Once claimed the UUID is retired forever, including on interrupted retries.
create or replace function private.crowns_gc_allowed(path text) returns boolean
language sql volatile security definer set search_path='' as $$
 select not exists(select from private.crowns_gc where claimed is not null and
 (strpos(path,source)>0 or strpos(path,replace(source,'/','_'))>0))
$$;
revoke all on function private.crowns_gc_allowed(text) from public,anon;
grant execute on function private.crowns_gc_allowed(text) to authenticated;
create or replace function private.crowns_gc_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not private.crowns_gc_allowed(new.front_path) or not private.crowns_gc_allowed(new.back_path)
 then raise exception 'Retired artwork identifier. Upload a new face.'; end if;
 return new;
end $$;
revoke all on function private.crowns_gc_guard() from public,anon,authenticated;
create or replace trigger crowns_gc_guard before insert or update of front_path,back_path on public.crowns_cards
 for each row execute function private.crowns_gc_guard();
create or replace trigger crowns_gc_guard before insert or update of front_path,back_path on public.crowns_variants
 for each row execute function private.crowns_gc_guard();
drop policy if exists crowns_gc_insert on storage.objects;
create policy crowns_gc_insert on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'crowns-card-assets' or private.crowns_gc_allowed(name));
drop policy if exists crowns_gc_update on storage.objects;
create policy crowns_gc_update on storage.objects as restrictive for update to authenticated
 using(bucket_id<>'crowns-card-assets' or private.crowns_gc_allowed(name))
 with check(bucket_id<>'crowns-card-assets' or private.crowns_gc_allowed(name));

create or replace function private.crowns_gc_tick() returns setof jsonb
language plpgsql set search_path='' as $$
begin
 perform set_config('lock_timeout','1500',true);
 lock table public.crowns_cards,public.crowns_variants,storage.objects in share mode;
 -- Observe a stable inventory for at least another week after the age gate.
 delete from private.crowns_gc g where claimed is null and not exists(
 select from private.crowns_gc_inventory i where i.source=g.source and i.mature and not i.protected and i.inventory=g.inventory);
 insert into private.crowns_gc(source,inventory)
 select source,inventory from private.crowns_gc_inventory where mature and not protected
 on conflict do nothing;
 update private.crowns_gc g set finished=now() where claimed is not null and finished is null
 and not exists(select from private.crowns_gc_inventory i where i.source=g.source);
 update private.crowns_gc set claimed=now() where source in (
 select source from private.crowns_gc where claimed is null and observed<now()-interval '7 days'
 order by observed,source limit greatest(0,4-(select count(*) from private.crowns_gc where claimed is not null and finished is null)));
 return query select jsonb_build_object('source',source,'expected',inventory) from private.crowns_gc
 where claimed is not null and finished is null order by source limit 4;
end $$;
revoke all on function private.crowns_gc_tick() from public, anon, authenticated, service_role;
