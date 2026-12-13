-- Opt-in collector exhibition. Keep PR1 private ownership, Rushmore and
-- PR2 request policies intact; expose only curated, released display rows.
create table public.crowns_collector_visibility (
 profile_id uuid primary key references public.profiles(id) on delete cascade,
 shared boolean not null default false
);
alter table public.crowns_collector_visibility enable row level security;
revoke all on public.crowns_collector_visibility from public,anon,authenticated;
grant select,insert,update(shared) on public.crowns_collector_visibility to authenticated;
create policy crowns_visibility_read on public.crowns_collector_visibility for select to authenticated
 using(public.crowns_can_view() and profile_id=(select auth.uid()));
create policy crowns_visibility_insert on public.crowns_collector_visibility for insert to authenticated
 with check(public.crowns_can_view() and profile_id=(select auth.uid()));
create policy crowns_visibility_update on public.crowns_collector_visibility for update to authenticated
 using(public.crowns_can_view() and profile_id=(select auth.uid()))
 with check(public.crowns_can_view() and profile_id=(select auth.uid()));

-- These security-barrier views intentionally read through the private tables
-- but are restricted to a signed-in audience, open member catalog, explicit
-- collector consent and exact released artwork. No production notes, request
-- rows, confirmation timestamps, private profiles or future cards are exposed.
create view public.crowns_shared_cards with (security_barrier=true) as
select o.profile_id,o.copy_id,p.card_id,p.variant_id,p.serial_number,r.slot as rushmore_slot
from public.crowns_collection_ownership o
join public.crowns_collector_visibility vis on vis.profile_id=o.profile_id and vis.shared
join public.crowns_copies p on p.id=o.copy_id
join public.crowns_member_cards c on c.id=p.card_id
left join public.crowns_member_variants v on v.id=p.variant_id and v.card_id=p.card_id
left join public.crowns_rushmore r on r.profile_id=o.profile_id and r.copy_id=o.copy_id
where (select auth.uid()) is not null and public.crowns_is_public()
and c.subject_number is not null
and ((p.variant_id is null and c.status in ('finished','printed') and c.front_path is not null and c.back_path is not null)
 or (p.variant_id is not null and v.id is not null and v.status in ('finished','printed') and v.front_path is not null and v.back_path is not null));
create view public.crowns_shared_collectors with (security_barrier=true) as
select vis.profile_id,p.display_name,p.normalized_name,p.initials,
 count(c.copy_id)::integer as card_count,count(c.rushmore_slot)::integer as rushmore_count
from public.crowns_collector_visibility vis
join public.profiles p on p.id=vis.profile_id
left join public.crowns_shared_cards c on c.profile_id=vis.profile_id
where vis.shared and (select auth.uid()) is not null and public.crowns_is_public()
group by vis.profile_id,p.display_name,p.normalized_name,p.initials;
revoke all on public.crowns_shared_cards,public.crowns_shared_collectors from public,anon,authenticated;
grant select on public.crowns_shared_cards,public.crowns_shared_collectors to authenticated;
notify pgrst,'reload schema';
