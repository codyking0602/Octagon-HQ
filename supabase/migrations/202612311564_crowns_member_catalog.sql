-- Read-only, intentionally projected 2026 member catalog.
-- Owner tables, planning notes, copy records, templates and unrevealed releases remain owner-only.
-- These security-barrier views intentionally use the view owner's read privileges, with explicit
-- signed-in/public-release checks and no client-supplied predicates for release eligibility.
create view public.crowns_member_cards with (security_barrier=true) as
select c.id,c.subject_id,c.series_slug,null::bigint as template_id,null::text as source_sheet,
 null::integer as source_row,c.classification,null::text as requested_by,null::text as legacy_design_code,
 c.title,c.status,c.front_path,c.back_path,c.is_published,c.legacy,null::text as legacy_reason,
 0::integer as intended_print_qty,null::text as notes,c.updated_at,c.orientation_override,
 c.release_year,c.subject_number,c.subject_match,c.personal_release,c.retired_at,
 null::text as retirement_reason,c.standard_serial_limit
from public.crowns_cards c
where public.crowns_is_public() and auth.uid() is not null
 and c.release_year=2026 and c.retired_at is null;

create view public.crowns_member_subjects with (security_barrier=true) as
select s.id,s.name,s.subject_kind,s.sport,null::text as notes
from public.crowns_subjects s
where exists (select 1 from public.crowns_member_cards c where c.subject_id=s.id);

create view public.crowns_member_series with (security_barrier=true) as
select s.slug,s.name,s.family,s.series_kind,s.rarity,s.orientation,s.description,s.sort_order,s.accent,s.active,
 case when s.featured_card_ids ? '2026' then jsonb_build_object('2026',s.featured_card_ids->'2026') else '{}'::jsonb end as featured_card_ids
from public.crowns_series s
where exists (select 1 from public.crowns_member_cards c where c.series_slug=s.slug);

create view public.crowns_member_variants with (security_barrier=true) as
select v.id,v.card_id,v.name,v.variant_kind,v.border_treatment,v.pattern_treatment,
 v.team_color_match,v.jersey_number_match,v.serial_limit,v.signature_one_of_one,v.legacy,
 v.front_path,v.back_path,v.status,null::text as notes
from public.crowns_variants v
where exists (select 1 from public.crowns_member_cards c where c.id=v.card_id);

revoke all on public.crowns_member_cards,public.crowns_member_subjects,public.crowns_member_series,public.crowns_member_variants from public,anon,authenticated;
grant select on public.crowns_member_cards,public.crowns_member_subjects,public.crowns_member_series,public.crowns_member_variants to authenticated;

-- Exact referenced 2026 image objects only. Bucket stays private; no member writes.
create policy crowns_assets_member_2026_select on storage.objects for select to authenticated
using (bucket_id='crowns-card-assets' and (
 exists(select 1 from public.crowns_member_cards c where name=c.front_path or name=c.back_path)
 or exists(select 1 from public.crowns_member_variants v where storage.objects.name=v.front_path or storage.objects.name=v.back_path)
));
-- Do not flip the release flag here. Activate after the exact frontend build is verified live.
notify pgrst,'reload schema';
