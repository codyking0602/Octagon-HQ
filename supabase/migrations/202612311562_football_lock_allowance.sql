-- Recalibrate Football slate Lock limits; stored picks and scoring are unchanged.
create or replace function public.football_pick_lock_allowance(p_game_count integer)
returns integer language sql immutable strict set search_path = '' as $$
  select case when p_game_count >= 17 then 3 when p_game_count >= 8 then 2
    when p_game_count >= 2 then 1 else 0 end;
$$;
