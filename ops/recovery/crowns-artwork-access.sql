-- Run inside one transaction with the current pre/post visibility assertions.
-- Do not restore the no-profile access gap when rolling back preview delivery.
-- Crowns operator change only. Owner policies and release views stay in place.
set local lock_timeout='2s';
set local statement_timeout='15s';
create or replace function public.crowns_can_view()
returns boolean language sql stable security definer set search_path=''
as $body$
 select public.crowns_is_owner() or (
   public.crowns_is_public() and exists (
     select 1 from public.profiles p where p.id=(select auth.uid())
   )
 );
$body$;

alter policy crowns_assets_member_2026_select on storage.objects
using (
 bucket_id='crowns-card-assets' and (select public.crowns_can_view())
 and exists (
  select 1 from (
    select front_path,back_path from public.crowns_member_cards
    union all select front_path,back_path from public.crowns_member_variants
  ) as visible cross join lateral (values(visible.front_path),(visible.back_path)) as face(path)
  where face.path is not null and storage.objects.name in (
    face.path,'derived/v1-'||replace(face.path,'/','_')||'-thumb.webp','derived/v1-'||replace(face.path,'/','_')||'-viewer.webp'
  )
 )
);
