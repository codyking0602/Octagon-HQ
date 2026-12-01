-- Play is entertainment, not a notification-driven competition.
-- This private policy is off by default. Existing producers retain their
-- return contract and Picks, sports editorial, and War Room are unaffected.
create table if not exists private.play_notification_policy (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
alter table private.play_notification_policy enable row level security;
revoke all on private.play_notification_policy from public, anon, authenticated, service_role;
insert into private.play_notification_policy(singleton,enabled) values(true,false)
on conflict(singleton) do update set enabled=false;

create or replace function private.is_retired_play_notification(p_kind text,p_route text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(trim(p_kind) in (
    'game_challenge_received','game_challenge_accepted','game_opponent_finished',
    'game_challenge_result_ready','game_challenge_expiring',
    'auction_action_required','auction_result_ready',
    'daily_challenge_four_hours','daily_streak_at_risk','daily_challenge_available',
    'achievement_unlocked','nba_gm_launch_available','nba_daily_four_hours',
    'nba_results_ready','mlb_challenge_available','mlb_challenge_four_hours'
  ) or (trim(p_kind)='new_game_available' and coalesce(p_route,'') not like '/?hq-reveal=%'),false)
$$;
revoke all on function private.is_retired_play_notification(text,text) from public, anon, authenticated;

create or replace function private.play_notification_suppressed(p_kind text,p_route text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_retired_play_notification(p_kind,p_route)
    and not coalesce((select enabled from private.play_notification_policy where singleton),false)
$$;
revoke all on function private.play_notification_suppressed(text,text) from public, anon, authenticated;

-- Keep current canonical publisher and delivery logic, including all Picks-specific
-- routing and deduplication. Insert the policy before any Play producer writes.
do $patch$
declare v_sql text; v_marker text;
begin
  v_sql := pg_get_functiondef('private.publish_notification_to_profile(uuid,text,text,text,text,text,text,text,timestamptz)'::regprocedure);
  v_marker := 'begin' || chr(10);
  if position(v_marker in v_sql)=0 then raise exception 'Notification publisher contract changed'; end if;
  v_sql := replace(v_sql,v_marker,v_marker ||
    '  if private.play_notification_suppressed(p_kind,p_route) then' || chr(10) ||
    '    return jsonb_build_object(''id'',null,''aggregate_count'',0,''created'',false,''suppressed'',true);' || chr(10) ||
    '  end if;' || chr(10));
  execute v_sql;
  v_sql := pg_get_functiondef('public.claim_notification_push_delivery(uuid)'::regprocedure);
  v_marker := '  v_selection := private.notification_push_selection(';
  if position(v_marker in v_sql)=0 then raise exception 'Notification claim contract changed'; end if;
  v_sql := replace(v_sql,v_marker,
    '  if private.play_notification_suppressed(v_notification.kind,v_notification.route) then' || chr(10) ||
    '    return jsonb_build_object(''notification'',null,''deliveries'',''[]''::jsonb);' || chr(10) ||
    '  end if;' || chr(10) || v_marker);
  execute v_sql;
end
$patch$;

-- Archive existing Play messages without deleting notification history or
-- changing Picks reminders, scores, records, or game challenge state.
update private.notification_groups
set read_at=coalesce(read_at,now()),dismissed_at=coalesce(dismissed_at,now())
where private.is_retired_play_notification(kind,route)
  and (read_at is null or dismissed_at is null);
notify pgrst, 'reload schema';
