-- Apply separately after restore and role checks. Only members who can see the exact
-- current source through the existing release views can read either derivative.
create policy crowns_member_derivative_select on storage.objects for select to authenticated
using (bucket_id='crowns-card-assets' and exists (
  select 1 from (
    select front_path,back_path from public.crowns_member_cards
    union all select front_path,back_path from public.crowns_member_variants
  ) as visible cross join lateral (values (visible.front_path),(visible.back_path)) as face(path)
  where face.path is not null and storage.objects.name in
    ('derived/v1/'||face.path||'/thumb.webp','derived/v1/'||face.path||'/viewer.webp')
));
