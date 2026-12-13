-- Confirmed physical ownership is distinct from artwork and planned production.
create table public.crowns_collection_ownership (
  copy_id bigint primary key references public.crowns_copies(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  confirmed_at timestamptz not null default now(),
  unique(copy_id, profile_id)
);
create index crowns_collection_ownership_profile_idx on public.crowns_collection_ownership(profile_id);
alter table public.crowns_collection_ownership enable row level security;
revoke all on public.crowns_collection_ownership from anon, authenticated;
grant select, insert, delete on public.crowns_collection_ownership to authenticated;
create policy crowns_ownership_read on public.crowns_collection_ownership for select to authenticated
  using (public.crowns_is_owner() or (public.crowns_can_view() and profile_id=(select auth.uid())));
create policy crowns_ownership_confirm on public.crowns_collection_ownership for insert to authenticated
  with check (public.crowns_is_owner());
create policy crowns_ownership_revoke on public.crowns_collection_ownership for delete to authenticated
  using (public.crowns_is_owner());

create table public.crowns_rushmore (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  slot smallint not null check (slot between 1 and 4),
  copy_id bigint not null,
  primary key(profile_id,slot),
  unique(profile_id,copy_id),
  foreign key(copy_id,profile_id) references public.crowns_collection_ownership(copy_id,profile_id) on delete cascade
);
alter table public.crowns_rushmore enable row level security;
revoke all on public.crowns_rushmore from anon, authenticated;
grant select, insert, update, delete on public.crowns_rushmore to authenticated;
create policy crowns_rushmore_self on public.crowns_rushmore for all to authenticated
  using (public.crowns_can_view() and profile_id=(select auth.uid()))
  with check (public.crowns_can_view() and profile_id=(select auth.uid()));

-- Expose only the physical edition identity, never the owner's production notes.
-- Explicit row predicates match the existing 2026 member catalog visibility.
create view public.crowns_collection_cards with (security_barrier=true) as
select o.copy_id,o.profile_id,o.confirmed_at,p.card_id,p.variant_id,p.serial_number
from public.crowns_collection_ownership o
join public.crowns_copies p on p.id=o.copy_id
join public.crowns_cards c on c.id=p.card_id
where auth.uid() is not null and (
  public.crowns_is_owner() or
  (o.profile_id=auth.uid() and public.crowns_is_public() and c.release_year=2026 and c.retired_at is null)
);
revoke all on public.crowns_collection_cards from public,anon,authenticated;
grant select on public.crowns_collection_cards to authenticated;

-- One physical serial per edition, even if the collector later changes.
create unique index crowns_copies_unique_numbered_edition
on public.crowns_copies(card_id,coalesce(variant_id,0),serial_number)
where serial_number is not null;

-- Invoker rights: the existing owner-only production RLS remains authoritative.
create function public.crowns_confirm_collection_card(p_profile uuid,p_card bigint,p_variant bigint default null,p_serial integer default null)
returns bigint language plpgsql security invoker set search_path='' as $$
declare c public.crowns_cards%rowtype;
  v public.crowns_variants%rowtype;
  edition_limit integer;
  assigned_copy bigint;
begin
  if not public.crowns_is_owner() then raise exception 'Owner access required' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles where id=p_profile) then raise exception 'Collector not found'; end if;
  select * into c from public.crowns_cards where id=p_card for update;
  if not found or c.release_year is null or c.retired_at is not null or c.subject_number is null then
    raise exception 'Choose an official card';
  end if;
  if p_profile<>auth.uid() and c.release_year<>2026 then raise exception 'This release is not yet available to members'; end if;
  if p_variant is not null then
    select * into v from public.crowns_variants where id=p_variant and card_id=p_card;
    if not found then raise exception 'Edition does not belong to this card'; end if;
    if v.status not in ('finished','printed') or v.front_path is null or v.back_path is null then raise exception 'Choose a completed edition'; end if;
    edition_limit:=v.serial_limit;
  else
    if c.status not in ('finished','printed') or c.front_path is null or c.back_path is null then raise exception 'Choose a completed card'; end if;
    edition_limit:=c.standard_serial_limit;
  end if;
  if (edition_limit is null and p_serial is not null) or (edition_limit is not null and (p_serial is null or p_serial<1 or p_serial>edition_limit)) then
    raise exception 'Invalid physical serial for this edition';
  end if;
  if p_serial is not null then
    select id into assigned_copy from public.crowns_copies where card_id=p_card and variant_id is not distinct from p_variant and serial_number=p_serial for update;
    if assigned_copy is not null and exists(select 1 from public.crowns_collection_ownership o where o.copy_id=assigned_copy) then
      raise exception 'This physical serial already belongs to a collector';
    end if;
  else
    select p.id into assigned_copy from public.crowns_copies p where p.card_id=p_card and p.variant_id is not distinct from p_variant and p.serial_number is null
      and not exists(select 1 from public.crowns_collection_ownership o where o.copy_id=p.id)
      order by p.id limit 1 for update;
  end if;
  if assigned_copy is null then
    insert into public.crowns_copies(card_id,variant_id,serial_number,status) values(p_card,p_variant,p_serial,'in-hand') returning id into assigned_copy;
  else
    update public.crowns_copies set status='in-hand' where id=assigned_copy;
  end if;
  insert into public.crowns_collection_ownership(copy_id,profile_id) values(assigned_copy,p_profile);
  return assigned_copy;
end;
$$;
revoke all on function public.crowns_confirm_collection_card(uuid,bigint,bigint,integer) from public,anon,authenticated;
grant execute on function public.crowns_confirm_collection_card(uuid,bigint,bigint,integer) to authenticated;
