-- Community collections are visible to authenticated HQ profiles by default.
-- The catalog release gate and private ownership/request RLS remain intact.
create or replace view public.crowns_shared_cards with (security_barrier=true) as
select o.profile_id,o.copy_id,p.card_id,p.variant_id,p.serial_number,r.slot as rushmore_slot
from public.crowns_collection_ownership o
join public.crowns_copies p on p.id=o.copy_id
join public.crowns_member_cards c on c.id=p.card_id
left join public.crowns_member_variants v on v.id=p.variant_id and v.card_id=p.card_id
left join public.crowns_rushmore r on r.profile_id=o.profile_id and r.copy_id=o.copy_id
where exists (select 1 from public.profiles viewer where viewer.id=(select auth.uid())) and public.crowns_is_public()
and c.subject_number is not null
and ((p.variant_id is null and c.status in ('finished','printed') and c.front_path is not null and c.back_path is not null)
 or (p.variant_id is not null and v.id is not null and v.status in ('finished','printed') and v.front_path is not null and v.back_path is not null));
create or replace view public.crowns_shared_collectors with (security_barrier=true) as
select p.id as profile_id,p.display_name,p.normalized_name,p.initials,
 count(c.copy_id)::integer as card_count,count(c.rushmore_slot)::integer as rushmore_count
from public.profiles p
left join public.crowns_shared_cards c on c.profile_id=p.id
where exists (select 1 from public.profiles viewer where viewer.id=(select auth.uid())) and public.crowns_is_public()
group by p.id,p.display_name,p.normalized_name,p.initials;
revoke all on public.crowns_shared_cards,public.crowns_shared_collectors from public,anon,authenticated;
grant select on public.crowns_shared_cards,public.crowns_shared_collectors to authenticated;
-- No per-member visibility option remains, including via direct API calls.
drop table public.crowns_collector_visibility;
notify pgrst,'reload schema';
