-- Read-only. Keep this JSON on encrypted owner storage, outside the repo.
with refs as (
  select front_path as path from public.crowns_cards
  union select back_path from public.crowns_cards
  union select front_path from public.crowns_variants
  union select back_path from public.crowns_variants
), originals as (
  select name, version, metadata from storage.objects
  where bucket_id='crowns-card-assets' and name not like 'derived/%'
)
select jsonb_build_object('objects',jsonb_agg(jsonb_build_object(
  'path',coalesce(name,path),'version',version,'bytes',(metadata->>'size')::bigint,
  'etag',lower(trim(both '"' from metadata->>'eTag')),'referenced',path is not null
) order by coalesce(name,path))) as snapshot
from originals full join (select path from refs where path is not null) r on path=name;
