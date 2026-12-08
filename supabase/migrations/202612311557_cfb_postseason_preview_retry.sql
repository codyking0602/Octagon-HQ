-- Independent free ESPN preview retry. Never consume additional paid odds quota
-- merely because the schedule provider rejected a preview request.
alter table public.cfb_postseason_feed_2026 add column preview_checked_at timestamptz;
create function public.claim_cfb_postseason_preview_2026() returns boolean
language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
 if now()<'2026-12-07T00:00:00Z' or now()>='2027-01-26T00:30:00Z' then return false; end if;
 update public.cfb_postseason_feed_2026 set preview_checked_at=now()
 where singleton and (preview_checked_at is null or preview_checked_at<=now()-interval '12 hours');
 get diagnostics changed=row_count;
 return changed=1;
end; $$;
revoke all on function public.claim_cfb_postseason_preview_2026() from public,anon,authenticated;
grant execute on function public.claim_cfb_postseason_preview_2026() to service_role;
notify pgrst,'reload schema';
