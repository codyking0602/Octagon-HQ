begin;
select set_config('request.jwt.claim.role','service_role',true);
do $test$
declare v_kind text; v_result jsonb;
begin
  if not exists(select 1 from private.play_notification_policy where singleton and not enabled) then
    raise exception 'Play notification policy must default off';
  end if;
  foreach v_kind in array array['game_challenge_received','game_challenge_result_ready','auction_action_required','daily_challenge_four_hours','daily_streak_at_risk','nba_daily_four_hours','nba_gm_launch_available','new_game_available'] loop
    if not private.play_notification_suppressed(v_kind,'/play') then
      raise exception 'Play kind not suppressed: %',v_kind;
    end if;
    v_result := private.publish_notification_to_profile(null,'retired-play-proof','retired-play-proof',v_kind,'Test','Test','/play',null,now());
    if v_result->>'suppressed' <> 'true' or v_result->>'created' <> 'false' then
      raise exception 'Play publisher did not stop before writing: %',v_result;
    end if;
  end loop;
  foreach v_kind in array array['picks_repick_required','picks_incomplete_near_lock','picks_recap_ready','football_picks_open','ufc_event_starting','mlb_round_available','mlb_round_recap','football_gotw_starting','war_room_mention','ranking_refresh_available','fighter_watchlist_added'] loop
    if private.play_notification_suppressed(v_kind,'/picks') then
      raise exception 'Unrelated notification incorrectly suppressed: %',v_kind;
    end if;
  end loop;
  if private.play_notification_suppressed('new_game_available','/?hq-reveal=basketball-2026') then raise exception 'Sport reveal should remain intact'; end if;
  if has_table_privilege('authenticated','private.play_notification_policy','UPDATE') or has_table_privilege('service_role','private.play_notification_policy','UPDATE') then
    raise exception 'Runtime role can bypass retired Play notifications';
  end if;
end
$test$;
rollback;
