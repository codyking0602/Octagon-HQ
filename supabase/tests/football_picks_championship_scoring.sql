begin;

do $$ begin
  if public.football_pick_ats_points(true, 24, 20, -3, false) <> 1
    or public.football_pick_ats_points(true, 24, 20, -5, false) <> 0
    or public.football_pick_ats_points(true, 24, 20, -4, false) <> 0.5 then
    raise exception 'normal frozen-line ATS grading failed';
  end if;
  if public.football_pick_ats_points(true, 24, 20, -3, true) <> 3
    or public.football_pick_ats_points(true, 24, 20, -5, true) <> 0
    or public.football_pick_ats_points(true, 24, 20, -4, true) <> 0.5 then
    raise exception 'Lock ATS grading failed';
  end if;
  if public.football_pick_ats_points(true, null, null, -3, false) is not null then
    raise exception 'unresolved game was graded';
  end if;
  if exists (select 1 from (values (0,0),(1,0),(2,1),(6,1),(7,1),(8,2),(12,2),(15,2),(16,2),(17,3),(24,3)) as cases(games,locks)
    where public.football_pick_lock_allowance(games) is distinct from locks) then
    raise exception 'slate Lock allowance failed';
  end if;
  -- Immutable helpers must replay identically from the same canonical facts.
  if public.football_pick_ats_points(false, 20, 24, 3, true)
      is distinct from public.football_pick_ats_points(false, 20, 24, 3, true) then
    raise exception 'Football grading was not deterministic';
  end if;
end $$;

rollback;
\echo 'Football Picks championship scoring proof passed.'
