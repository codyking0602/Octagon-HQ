-- Private collector requests and in-app owner alerts.
do $kind$
declare prior text; definition text;
begin
 select pg_get_functiondef('private.notification_category_for_kind(text)'::regprocedure) into definition;
 if position('begin' || chr(10) in definition)=0 then raise exception 'Unknown notification category implementation'; end if;
 execute replace(definition,'begin'||chr(10),'begin'||chr(10)||'  if v_kind = ''crowns_request_received'' then return ''social''; end if;'||chr(10));
 select pg_get_expr(conbin,conrelid) into prior from pg_constraint where conrelid='private.notification_groups'::regclass and conname='notification_groups_kind_valid';
 if prior is null then raise exception 'Missing canonical notification kind constraint';end if;
 alter table private.notification_groups drop constraint notification_groups_kind_valid;
 execute 'alter table private.notification_groups add constraint notification_groups_kind_valid check (kind = ''crowns_request_received'' or ('||prior||'))';
end $kind$;
create table public.crowns_requests (
 id uuid primary key default gen_random_uuid(),
 profile_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('wishlist','subject')),
 card_id bigint references public.crowns_cards(id) on delete restrict,
 variant_id bigint references public.crowns_variants(id) on delete restrict,
 subject_name text,
 note text check(note is null or char_length(note)<=500),
 status text not null default 'pending',
 fulfilled_copy_id bigint references public.crowns_copies(id) on delete set null,
 created_at timestamptz not null default now(),
 resolved_at timestamptz,
 check((kind='wishlist' and card_id is not null and subject_name is null and note is null and status in ('pending','fulfilled','declined','withdrawn'))
 or (kind='subject' and card_id is null and variant_id is null and subject_name is not null and char_length(trim(subject_name)) between 1 and 120 and status in ('pending','reviewed','declined','withdrawn')))
);
create unique index crowns_pending_wishlist on public.crowns_requests(profile_id,card_id,coalesce(variant_id,0)) where kind='wishlist' and status='pending';
create unique index crowns_pending_subject on public.crowns_requests(profile_id,lower(trim(subject_name))) where kind='subject' and status='pending';
create index crowns_request_profile_idx on public.crowns_requests(profile_id,created_at desc);
create index crowns_request_status_idx on public.crowns_requests(status,created_at desc);
alter table public.crowns_requests enable row level security;
revoke all on public.crowns_requests from public,anon,authenticated;
grant select on public.crowns_requests to authenticated;
grant insert(profile_id,kind,card_id,variant_id,subject_name,note) on public.crowns_requests to authenticated;
grant update(status,fulfilled_copy_id) on public.crowns_requests to authenticated;
create policy crowns_request_read on public.crowns_requests for select to authenticated using(public.crowns_is_owner() or (public.crowns_can_view() and profile_id=(select auth.uid())));
create policy crowns_request_submit on public.crowns_requests for insert to authenticated with check(public.crowns_can_view() and profile_id=(select auth.uid()) and status='pending' and fulfilled_copy_id is null);
create policy crowns_request_withdraw on public.crowns_requests for update to authenticated using(public.crowns_can_view() and profile_id=(select auth.uid()) and status='pending') with check(public.crowns_can_view() and profile_id=(select auth.uid()) and status='withdrawn' and fulfilled_copy_id is null);
create policy crowns_request_owner_resolve on public.crowns_requests for update to authenticated using(public.crowns_is_owner() and status='pending') with check(public.crowns_is_owner());
create function private.crowns_validate_request() returns trigger
language plpgsql security definer set search_path='' as $$
declare c public.crowns_cards%rowtype; v public.crowns_variants%rowtype;
begin
 if auth.uid() is null or new.profile_id<>auth.uid() or not public.crowns_can_view() then raise exception 'Collector access required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(new.profile_id::text,63127));
 if (select count(*) from public.crowns_requests where profile_id=new.profile_id and created_at>now()-interval '24 hours')>=12 then raise exception 'Daily request limit reached';end if;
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
revoke all on function private.crowns_validate_request() from public,anon,authenticated;
create trigger crowns_validate_request before insert on public.crowns_requests for each row execute function private.crowns_validate_request();
create function private.crowns_notify_request() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient uuid; member_name text; item_name text; edition_name text; series_name text;
begin
 if auth.uid() is null or auth.uid()<>new.profile_id then raise exception 'Collector access required' using errcode='42501';end if;
 select display_name into member_name from public.profiles where id=new.profile_id;
 if new.kind='wishlist' then
   select coalesce(c.title,s.name),d.name into item_name,series_name from public.crowns_cards c join public.crowns_subjects s on s.id=c.subject_id left join public.crowns_series d on d.slug=c.series_slug where c.id=new.card_id;
   select name into edition_name from public.crowns_variants where id=new.variant_id;
   item_name:=concat_ws(' · ',item_name,series_name,coalesce(edition_name,'Standard'));
 else item_name:=new.subject_name;end if;
 for recipient in select profile_id from public.crowns_owners where profile_id<>new.profile_id loop
   perform private.publish_notification_to_profile(recipient,'crowns-request:'||new.id,'crowns-request:'||new.id,'crowns_request_received',
    case when new.kind='wishlist' then 'Crowns wishlist request' else 'Crowns subject request' end,
    left(member_name||case when new.kind='wishlist' then ' wants ' else ' suggested ' end||item_name,280),
    '/crowns/my-cards?view=requests&request='||new.id,'Review request',new.created_at);
 end loop;
 return new;
end $$;
revoke all on function private.crowns_notify_request() from public,anon,authenticated;
create trigger crowns_notify_request after insert on public.crowns_requests for each row execute function private.crowns_notify_request();
create function private.crowns_resolve_request() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.status<>'pending' or new.status='pending' then raise exception 'Request already resolved';end if;
 if new.status='fulfilled' then
   if not public.crowns_is_owner() or new.kind<>'wishlist' or not exists(
     select 1 from public.crowns_collection_ownership o join public.crowns_copies p on p.id=o.copy_id
     where o.copy_id=new.fulfilled_copy_id and o.profile_id=new.profile_id and p.card_id=new.card_id and p.variant_id is not distinct from new.variant_id
   ) then raise exception 'Fulfillment requires confirmed ownership of the requested edition';end if;
 elsif new.fulfilled_copy_id is not null then raise exception 'Only fulfilled requests link a physical copy';end if;
 new.resolved_at:=now();return new;
end $$;
revoke all on function private.crowns_resolve_request() from public,anon,authenticated;
create trigger crowns_resolve_request before update of status on public.crowns_requests for each row execute function private.crowns_resolve_request();
create function public.crowns_fulfill_request(p_request uuid,p_serial integer default null)
returns bigint language plpgsql security invoker set search_path='' as $$
declare req public.crowns_requests%rowtype; assigned_copy bigint; edition_limit integer;
begin
 if not public.crowns_is_owner() then raise exception 'Owner access required' using errcode='42501';end if;
 select * into req from public.crowns_requests where id=p_request for update;
 if not found or req.kind<>'wishlist' or req.status<>'pending' then raise exception 'Choose a pending wishlist request';end if;
 perform 1 from public.crowns_cards where id=req.card_id for update;
 if req.variant_id is null then select standard_serial_limit into edition_limit from public.crowns_cards where id=req.card_id;
 else select serial_limit into edition_limit from public.crowns_variants where id=req.variant_id and card_id=req.card_id;end if;
 if (edition_limit is null and p_serial is not null) or (edition_limit is not null and (p_serial is null or p_serial<1 or p_serial>edition_limit)) then raise exception 'Invalid physical serial for this edition';end if;
 select p.id into assigned_copy from public.crowns_copies p join public.crowns_collection_ownership o on o.copy_id=p.id
 where o.profile_id=req.profile_id and p.card_id=req.card_id and p.variant_id is not distinct from req.variant_id and p.serial_number is not distinct from p_serial order by p.id limit 1;
 if assigned_copy is null then assigned_copy:=public.crowns_confirm_collection_card(req.profile_id,req.card_id,req.variant_id,p_serial);end if;
 update public.crowns_requests set status='fulfilled',fulfilled_copy_id=assigned_copy where id=req.id;
 return assigned_copy;
end $$;
revoke all on function public.crowns_fulfill_request(uuid,integer) from public,anon,authenticated;
grant execute on function public.crowns_fulfill_request(uuid,integer) to authenticated;
notify pgrst,'reload schema';
