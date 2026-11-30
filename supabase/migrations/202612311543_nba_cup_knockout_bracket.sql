-- Separate full-bracket entry; group-pick history and lock remain untouched.
create table public.nba_cup_bracket_picks_2026 (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  picks jsonb not null,
  constraint nba_cup_valid_bracket check (
    (jsonb_typeof(picks)='object'
      and picks ?& array['E1','E2','W1','W2','ES','WS','F']
      and picks - array['E1','E2','W1','W2','ES','WS','F']='{}'::jsonb
      and picks->>'E1' in ('BOS','DET')
      and picks->>'E2' in ('PHI','ATL')
      and picks->>'W1' in ('SAS','DAL')
      and picks->>'W2' in ('MEM','POR')
      and picks->>'ES' in (picks->>'E1',picks->>'E2')
      and picks->>'WS' in (picks->>'W1',picks->>'W2')
      and picks->>'F' in (picks->>'ES',picks->>'WS')) is true
  )
);
alter table public.nba_cup_bracket_picks_2026 enable row level security;
revoke all on public.nba_cup_bracket_picks_2026 from public,anon,authenticated;
grant select,insert,update on public.nba_cup_bracket_picks_2026 to authenticated;
create policy nba_cup_bracket_read_own on public.nba_cup_bracket_picks_2026 for select to authenticated using ((select auth.uid())=profile_id);
create policy nba_cup_bracket_insert_before_tip on public.nba_cup_bracket_picks_2026 for insert to authenticated with check ((select auth.uid())=profile_id and now()<'2026-12-05T00:00:00Z'::timestamptz);
create policy nba_cup_bracket_update_before_tip on public.nba_cup_bracket_picks_2026 for update to authenticated using ((select auth.uid())=profile_id and now()<'2026-12-05T00:00:00Z'::timestamptz) with check ((select auth.uid())=profile_id and now()<'2026-12-05T00:00:00Z'::timestamptz);
notify pgrst,'reload schema';
-- Reveal only after the server-side entry cutoff, like the group stage.
create policy nba_cup_bracket_reveal_after_tip on public.nba_cup_bracket_picks_2026 for select to authenticated using ((select auth.uid()) is not null and now()>='2026-12-05T00:00:00Z'::timestamptz);
