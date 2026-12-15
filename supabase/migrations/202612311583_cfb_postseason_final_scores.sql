-- Retain the two verified final scores from the existing postseason settlement feed.
-- Older settled rows can remain scoreless until their bound ESPN event is reverified.
alter table public.cfb_postseason_games_2026
 add column winner_score integer,
 add column loser_score integer,
 add constraint cfb_postseason_final_score_pair check (
  (winner_score is null and loser_score is null) or
  (winner_score is not null and loser_score is not null and winner is not null
   and winner_score > loser_score and loser_score >= 0)
 );
-- The existing authorized snapshot uses to_jsonb(g), so no RPC or grant changes are required.
notify pgrst,'reload schema';
