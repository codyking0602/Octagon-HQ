-- Remove the combined 24-hour collector request cap; preserve validation and unique pending request indexes.
create or replace function private.crowns_validate_request() returns trigger
language plpgsql security definer set search_path='' as $$
declare c public.crowns_cards%rowtype; v public.crowns_variants%rowtype;
begin
 if auth.uid() is null or new.profile_id<>auth.uid() or not public.crowns_can_view() then raise exception 'Collector access required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(new.profile_id::text,63127));
 new.subject_name:=nullif(trim(new.subject_name),'');new.note:=nullif(trim(new.note),'');
 if new.kind='wishlist' then
   select * into c from public.crowns_cards where id=new.card_id;
   if not found or c.release_year is null or c.subject_number is null or c.retired_at is not null or (not public.crowns_is_owner() and c.release_year<>2026) then raise exception 'Choose a card available in your catalog';end if;
   if new.variant_id is null then
     if c.status not in ('finished','printed') or c.front_path is null or c.back_path is null then raise exception 'Only completed artwork can be wishlisted';end if;
   else
     select * into v from public.crowns_variants where id=new.variant_id and card_id=new.card_id;
     if not found or v.status not in ('finished','printed') or v.front_path is null or v.back_path is null then raise exception 'Choose a completed edition of this card';end if;
   end if;
   if exists(select 1 from public.crowns_collection_ownership o join public.crowns_copies p on p.id=o.copy_id where o.profile_id=new.profile_id and p.card_id=new.card_id and p.variant_id is not distinct from new.variant_id) then raise exception 'You already own this edition';end if;
 end if;
 return new;
end $$;
