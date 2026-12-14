-- Owner-published broadcasts do not alter canonical sporting history.
CREATE OR REPLACE FUNCTION private.notification_category_for_kind(p_kind text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_kind text := trim(p_kind);
begin
  if v_kind = 'crowns_request_received' then return 'social'; end if;
  if v_kind in (
    'war_room_mention',
    'war_room_reply',
    'war_room_invite_accepted',
    'game_challenge_received',
    'game_challenge_accepted',
    'game_opponent_finished',
    'game_challenge_result_ready',
    'game_challenge_expiring'
  ) then
    return 'social';
  end if;

  if v_kind in (
    'auction_action_required',
    'auction_result_ready',
    'daily_challenge_four_hours',
    'daily_streak_at_risk',
    'daily_challenge_available',
    'achievement_unlocked',
    'new_game_available', 'nba_gm_launch_available',
    'mlb_launch_available',
    'mlb_challenge_available',
    'mlb_challenge_four_hours',
    'nba_launch_available',
    'nba_daily_four_hours',
    'nba_results_ready',
    'football_gotw_starting'
  ) then
    return 'games';
  end if;

  if v_kind in ('ranking_refresh_available', 'fighter_watchlist_added', 'rankings_reveal_published') then
    return 'rankings';
  end if;

  if v_kind in (
    'picks_repick_required',
    'picks_fight_cancelled',
    'picks_incomplete_near_lock',
    'picks_recap_ready',
    'picks_season_result_changed',
    'picks_card_updated',
    'ufc_event_starting',
    'football_picks_open',
    'mlb_round_available',
    'mlb_round_recap'
  ) then
    return 'picks';
  end if;

  if v_kind in (
    'card_change_detected',
    'fighter_replacement_detected',
    'fight_cancellation_detected',
    'fight_order_changed',
    'fight_moved_off_card',
    'published_card_mismatch',
    'event_draft_ready',
    'picks_card_missing',
    'odds_match_failed',
    'monitoring_repeatedly_failed',
    'provider_quota_low',
    'all_results_entered',
    'event_ready_to_complete',
    'post_lock_correction_review'
  ) then
    return 'operations';
  end if;

  raise exception 'unsupported notification kind: %', v_kind;
end;
$function$
;
CREATE OR REPLACE FUNCTION private.notification_priority_for_kind(p_kind text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_kind text := trim(p_kind);
begin
  if private.notification_category_for_kind(v_kind) = 'operations'
    or v_kind in (
      'war_room_mention',
      'war_room_reply',
      'game_challenge_received',
      'auction_action_required',
      'auction_result_ready',
      'picks_incomplete_near_lock',
      'picks_recap_ready',
      'ufc_event_starting',
      'football_picks_open',
      'football_gotw_starting',
      'new_game_available', 'rankings_reveal_published',
      'daily_challenge_four_hours',
      'mlb_launch_available',
      'mlb_challenge_available',
      'mlb_challenge_four_hours',
      'mlb_round_available',
      'nba_launch_available',
        'nba_daily_four_hours'
    )
  then
    return 'push_candidate';
  end if;

  return 'in_app';
end;
$function$
;
CREATE OR REPLACE FUNCTION private.notification_push_scope(p_kind text, p_route text, p_aggregation_key text, p_summary text)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_route text := coalesce(p_route,'');
  v_path text := split_part(coalesce(p_route,''),'?',1);
  v_text text := upper(coalesce(p_summary,''));
  v_sports text[] := array[]::text[];
begin
  -- Repicks and general card updates remain in-app only, even for an old
  -- historical row still stamped with the legacy push-candidate priority.
  if p_kind in ('picks_repick_required','picks_card_updated') then
    return array[]::text[];
  end if;

  if p_aggregation_key = 'daily-closing-combined'
    and v_route = '/'
  then
    if v_text ~ '(^|[^A-Z])UFC([^A-Z]|$)' then v_sports := array_append(v_sports,'ufc'); end if;
    if v_text ~ '(^|[^A-Z])FOOTBALL([^A-Z]|$)' then v_sports := array_append(v_sports,'football'); end if;
    if v_text ~ '(^|[^A-Z])MLB([^A-Z]|$)' then v_sports := array_append(v_sports,'mlb'); end if;
    if v_text ~ '(^|[^A-Z])NBA([^A-Z]|$)' then v_sports := array_append(v_sports,'nba'); end if;
    return v_sports;
  end if;

  -- Owner-only monitoring warnings are universal operational alerts, not fan sport pushes.
  if p_kind in (
    'card_change_detected','fighter_replacement_detected','fight_cancellation_detected',
    'fight_order_changed','fight_moved_off_card','published_card_mismatch',
    'event_draft_ready','picks_card_missing','odds_match_failed',
    'monitoring_repeatedly_failed','provider_quota_low','all_results_entered',
    'event_ready_to_complete','post_lock_correction_review'
  ) then return array['universal']; end if;

  if v_path ~ '^/football(/|$)' then return array['football']; end if;
  if v_path ~ '^/mlb(/|$)' then return array['mlb']; end if;
  if v_path ~ '^/nba(/|$)'
    or v_path ~ '^/championship/nba(/|$)'
    or v_route like '/?hq-reveal=basketball-%'
  then return array['nba']; end if;
  if v_path ~ '^/(picks|play|rankings|intelligence)(/|$)'
    or v_path ~ '^/(fighters-to-watch|fight-night)(/|$)'
  then return array['ufc']; end if;

  if p_kind in ('war_room_mention','war_room_reply','war_room_invite_accepted')
    then return array['universal']; end if;

  if p_kind = 'football_picks_open' then return array['football']; end if;
  if p_kind like 'mlb_%' then return array['mlb']; end if;
  if p_kind like 'nba_%' then return array['nba']; end if;
  if p_kind in (
    'picks_repick_required','picks_fight_cancelled','picks_incomplete_near_lock',
    'picks_recap_ready','picks_season_result_changed','picks_card_updated',
    'ufc_event_starting','ranking_refresh_available','fighter_watchlist_added','rankings_reveal_published',
    'card_change_detected','fighter_replacement_detected','fight_cancellation_detected',
    'fight_order_changed','fight_moved_off_card','published_card_mismatch',
    'event_draft_ready','picks_card_missing','odds_match_failed',
    'monitoring_repeatedly_failed','provider_quota_low','all_results_entered',
    'event_ready_to_complete','post_lock_correction_review'
  ) then return array['ufc']; end if;

  -- No safe sport attribution for a generic route. Do not leak another sport's
  -- content through phone push merely because its kind is labelled generic.
  return array[]::text[];
end;
$function$
;
do $$
declare old_check text;
begin
  select pg_get_expr(conbin,conrelid) into strict old_check from pg_constraint
    where conrelid='private.notification_groups'::regclass and conname='notification_groups_kind_valid';
  alter table private.notification_groups drop constraint notification_groups_kind_valid;
  execute 'alter table private.notification_groups add constraint notification_groups_kind_valid check (kind = ''rankings_reveal_published'' or ('||old_check||'))';
end $$;

create table private.ufc_reveal_broadcasts (
  id text primary key check(id ~ '^[a-z0-9-]{1,64}$'),
  through_seq bigint not null references private.ufc_ranking_snapshots(seq),
  skcs_ranks jsonb not null,
  edition jsonb not null,
  draft_token text unique not null,
  published_at timestamptz not null default now()
);
alter table private.ufc_reveal_broadcasts enable row level security;
revoke all on private.ufc_reveal_broadcasts from public,anon,authenticated;

-- Retain the canonical live SKCS order and deployment receipt. Only explicit
-- owner publication can broadcast. Retain old callers' p_cards contract.
create or replace function public.sync_ufc_ranking_notices(p_sha text,p_ranks jsonb,p_cards jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
  if p_sha is null or p_sha !~ '^[a-f0-9]{40}$'
    or jsonb_typeof(p_cards) is distinct from 'object'
    or jsonb_typeof(p_ranks) is distinct from 'object' or p_ranks = '{}'
    or exists (select from jsonb_each_text(p_ranks) where value is null or value !~ '^[1-9][0-9]*$')
    or (select count(distinct value) <> count(*) from jsonb_each_text(p_ranks))
    then raise exception 'invalid ranking publication'; end if;
  perform 1 from private.skcs_published_order for update;
  insert into private.ufc_ranking_publications(receipt) values ('deployment:'||p_sha) on conflict do nothing;
  if found then update private.skcs_published_order set ranks=p_ranks where singleton; end if;
  return 0;
end $$;

-- Net all-time moves since the last broadcast, not stale intermediate
-- placements. All scores and event history come from immutable snapshots.
create function private.ufc_reveal_net_moves(p_from bigint,p_to bigint,p_label text) returns jsonb
language sql stable set search_path = '' as $$
  with old_board as (
    select value f from private.ufc_ranking_snapshots s cross join lateral jsonb_array_elements(s.fighters)
    where s.seq=p_from
  ), new_board as (
    select value f from private.ufc_ranking_snapshots s cross join lateral jsonb_array_elements(s.fighters)
    where s.seq=p_to
  ), paired as (
    select n.f, o.f prior, (o.f->>'rank')::integer-(n.f->>'rank')::integer delta,
      (n.f->>'rank')::integer rank,
      o.f is not null and n.f->>'rawScore' is distinct from o.f->>'rawScore' score_changed
    from new_board n left join old_board o on o.f->>'slug'=n.f->>'slug' and o.f->>'board'=n.f->>'board'
  ), changed as (
    select p.*,
      coalesce((select jsonb_agg(o.f->>'slug' order by (n.f->>'rank')::integer)
        from old_board o join new_board n on n.f->>'slug'=o.f->>'slug' and n.f->>'board'=o.f->>'board'
        where o.f->>'board'=p.f->>'board' and (o.f->>'rank')::integer<(p.prior->>'rank')::integer
          and (n.f->>'rank')::integer>p.rank),'[]'::jsonb) passed,
      coalesce((select jsonb_agg(n.f->>'slug' order by (n.f->>'rank')::integer)
        from new_board n left join old_board o on o.f->>'slug'=n.f->>'slug' and o.f->>'board'=n.f->>'board'
        where n.f->>'board'=p.f->>'board' and (n.f->>'rank')::integer<p.rank
          and (o.f is null or (o.f->>'rank')::integer>(p.prior->>'rank')::integer)),'[]'::jsonb) passed_by,
      (select m->>'event' from private.ufc_ranking_snapshots s cross join lateral jsonb_array_elements(s.changes) m
        where s.seq>p_from and s.seq<=p_to and m->>'slug'=p.f->>'slug' and m->>'board'=p.f->>'board'
        order by s.seq desc limit 1) event
    from paired p where p.prior is null or p.delta<>0 or p.f->>'ovr' is distinct from p.prior->>'ovr'
  )
  select coalesce(jsonb_agg(f||jsonb_build_object(
    'previous',prior,'movement',coalesce(delta,0),'scoreChanged',score_changed,
    'passed',case when prior is null then '[]'::jsonb else passed end,
    'passedBy',case when prior is null then '[]'::jsonb else passed_by end,
    'milestones',to_jsonb(array_remove(array[
      case when prior is null then 'New entrant' end,
      case when rank=1 and (prior->>'rank')::integer is distinct from 1 then 'New No. 1' end,
      case when (prior->>'rank')::integer>5 and rank<=5 then 'Top 5' end,
      case when (prior->>'rank')::integer>10 and rank<=10 then 'Top 10' end,
      case when delta>=3 then 'Major climb' end,
      case when prior is not null and (jsonb_array_length(passed)>=2 or (jsonb_array_length(passed)>0 and rank<=10)) then 'Overtake' end
    ],null)),
    'reasons',jsonb_build_array(case when prior is null then 'First appearance on this board'
      when score_changed then 'HQ score updated since last Reveal' else 'HQ score unchanged' end),
    'event',coalesce(event,p_label)
  ) order by f->>'board',rank),'[]'::jsonb) from changed
$$;
revoke all on function private.ufc_reveal_net_moves(bigint,bigint,text) from public,anon,authenticated;

create function private.ufc_reveal_draft() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  last_seq bigint;
  last_ranks jsonb;
  current_ranks jsonb;
  current_seq bigint;
  through_seq bigint;
  through_ranks jsonb;
  label text;
  all_moves jsonb;
  skcs_moves jsonb;
  edition jsonb;
  edition_id text;
  inaugural boolean;
begin
  select b.through_seq,b.skcs_ranks into last_seq,last_ranks
    from private.ufc_reveal_broadcasts b order by published_at desc,id desc limit 1;
  inaugural:=not found;
  select ranks into strict current_ranks from private.skcs_published_order where singleton;
  select max(seq) into current_seq from private.ufc_ranking_snapshots;
  if current_seq is null then return null; end if;
  if inaugural then
    -- Only the confirmed UFC 335 edition and explicitly approved 7↔4 swap.
    -- Pin the original board so later events still accumulate independently.
    select max(seq) into through_seq from private.ufc_ranking_snapshots where private.ufc_ranking_snapshots.edition='ufc-335';
    if through_seq is null then return null; end if;
    through_ranks:='{"quillan-salkilld":1,"abdul-rakhman-yakhyaev":2,"raul-rosas-jr":3,"damian-pinas":4,"fatima-kline":5,"daniil-donchenko":6,"bilal-hasan":7,"ty-miller":8,"ateba-gautier":9,"gable-steveson":10,"alice-pereira":11}'::jsonb;
    label:='UFC 335'; edition_id:='ufc-335-v2';
    select coalesce(jsonb_agg(move order by seq,ord),'[]'::jsonb) into all_moves
    from private.ufc_ranking_snapshots cross join lateral jsonb_array_elements(changes) with ordinality as m(move,ord)
    where private.ufc_ranking_snapshots.edition='ufc-335';
    skcs_moves:='[{"slug":"damian-pinas","rank":4,"previousRank":7,"event":"UFC 335","reason":"4–0 UFC · 4 first-round finishes"},{"slug":"bilal-hasan","rank":7,"previousRank":4,"event":"UFC 335","reason":"SKCS rank change"}]'::jsonb;
  else
    through_seq:=current_seq; through_ranks:=current_ranks;
    select event into label from private.ufc_ranking_snapshots where seq>last_seq and private.ufc_ranking_snapshots.edition is not null order by seq desc limit 1;
    label:=coalesce(label,'SKCS update');
    all_moves:=private.ufc_reveal_net_moves(last_seq,current_seq,label);
    select coalesce(jsonb_agg(jsonb_build_object(
      'slug',key,'rank',value::integer,'previousRank',(last_ranks->>key)::integer,
      'event',label,'reason','SKCS board update'
    ) order by value::integer),'[]'::jsonb) into skcs_moves
    from jsonb_each_text(current_ranks) where last_ranks->>key is distinct from value;
    edition_id:='reveal-'||substr(md5(current_seq::text||current_ranks::text),1,24);
  end if;
  if not exists(select 1 from jsonb_array_elements(all_moves) m where m->'previous'='null'::jsonb or (m->>'movement')::integer<>0 or m->>'ovr' is distinct from m->'previous'->>'ovr')
    and jsonb_array_length(skcs_moves)=0 then return null; end if;
  edition:=jsonb_build_object('id',edition_id,'event',label,'changes',all_moves,'skcs',skcs_moves);
  return jsonb_build_object('edition',edition,'through_seq',through_seq,'skcs_ranks',through_ranks,
    'token',md5(edition::text||current_seq::text||current_ranks::text));
end $$;
revoke all on function private.ufc_reveal_draft() from public,anon,authenticated;

create function public.preview_ufc_reveal() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' and not public.is_pick_control_owner(auth.uid()) then raise exception 'owner required'; end if;
  return private.ufc_reveal_draft();
end $$;
create function public.ufc_reveal_broadcasts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(edition order by published_at desc,id desc),'[]'::jsonb) from private.ufc_reveal_broadcasts
$$;
create function public.publish_ufc_reveal(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  draft jsonb;
  edition jsonb;
  edition_id text;
  member uuid;
  sent integer:=0;
  receipt jsonb;
  summary text;
  aggregation text;
begin
  if auth.role() is distinct from 'service_role' and not public.is_pick_control_owner(auth.uid()) then raise exception 'owner required'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then raise exception 'invalid preview token'; end if;
  perform 1 from private.skcs_published_order for update;
  select b.edition into edition from private.ufc_reveal_broadcasts b where b.draft_token=p_token;
  if found then return jsonb_build_object('id',edition->>'id','created',false,'notifications',0); end if;
  draft:=private.ufc_reveal_draft();
  if draft is null or draft->>'token' is distinct from p_token then raise exception 'preview changed; refresh before publishing'; end if;
  edition:=draft->'edition'; edition_id:=edition->>'id';
  insert into private.ufc_reveal_broadcasts(id,through_seq,skcs_ranks,edition,draft_token)
  values(edition_id,(draft->>'through_seq')::bigint,draft->'skcs_ranks',edition,p_token);
  summary:=(edition->>'event')||' · '||case
    when jsonb_array_length(edition->'changes')>0 and jsonb_array_length(edition->'skcs')>0 then 'All-Time Rankings & SKCS'
    when jsonb_array_length(edition->'skcs')>0 then 'SKCS' else 'All-Time Rankings' end;
  -- Refresh the original inbox groups in place. A fresh source key versions
  -- the existing unread/read receipt and device claim; no second inbox card.
  aggregation:=case when edition_id='ufc-335-v2' then 'ranking-refresh:event/ufc-335' else 'rankings-reveal:'||edition_id end;
  for member in select id from public.profiles order by id loop
    receipt:=private.publish_notification_to_profile(member,'rankings-reveal:'||edition_id,aggregation,
      'rankings_reveal_published','The Rankings Reveal',summary,'/?rankings-reveal='||edition_id,'WATCH REVEAL',now());
    if coalesce((receipt->>'created')::boolean,false) then sent:=sent+1; end if;
  end loop;
  return jsonb_build_object('id',edition_id,'created',true,'notifications',sent);
end $$;

-- Versioned ID makes this unseen for everyone without deleting history.
create or replace function public.record_ufc_reveal(p_edition text,p_action text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare viewer uuid:=auth.uid();
begin
  if viewer is null or p_action is null or p_action not in ('start','completed','skipped')
    or not (exists(select 1 from private.ufc_reveal_broadcasts where id=p_edition)
      or exists(select 1 from private.ufc_ranking_snapshots where edition=p_edition))
  then return false; end if;
  if p_action='start' then
    insert into private.ufc_reveal_views(member,edition) values(viewer,p_edition) on conflict do nothing;
  else
    insert into private.ufc_reveal_views(member,edition,outcome,finished_at)
    values(viewer,p_edition,p_action,now()) on conflict(member,edition) do update
      set outcome=excluded.outcome,finished_at=excluded.finished_at
      where private.ufc_reveal_views.outcome is null
        or (private.ufc_reveal_views.outcome='skipped' and excluded.outcome='completed');
  end if;
  return found;
end $$;
revoke all on function public.preview_ufc_reveal(),public.publish_ufc_reveal(text),public.ufc_reveal_broadcasts() from public,anon,authenticated;
grant execute on function public.preview_ufc_reveal(),public.publish_ufc_reveal(text) to authenticated,service_role;
grant execute on function public.ufc_reveal_broadcasts() to anon,authenticated,service_role;
notify pgrst,'reload schema';
