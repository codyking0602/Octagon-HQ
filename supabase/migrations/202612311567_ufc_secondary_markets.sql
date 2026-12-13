-- A missing primary market must not force a hand-edited production bout.
-- Only the private prep owner can attest to a separately sourced two-way
-- moneyline. Keep this distinct from the immutable provider snapshots.
create function private.verified_ufc_market(q jsonb, event_key text, matchup text,
  red text, blue text, starts timestamptz, deadline timestamptz, observed timestamptz)
returns boolean language plpgsql stable set search_path='' as $$
begin
  return coalesce(
    q->'verified'='true'::jsonb and q->>'market'='moneyline'
    and q->>'event_id'=event_key and q->>'bout_id'=matchup
    and q->>'red_slug'=red and q->>'blue_slug'=blue and red<>blue
    and q->>'book' in ('DraftKings','FanDuel','BetMGM','BetRivers')
    and length(q->>'source_url') between 33 and 600
    and q->>'source_url' ~ '^https://www[.]sportsline[.]com/[a-zA-Z0-9/_?=&.%-]+$'
    and q->>'starts_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$'
    and (q->>'starts_at')::timestamptz=starts
    and q->>'quoted_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$'
    and (q->>'quoted_at')::timestamptz between observed-interval '24 hours' and observed
    and observed<deadline and observed<starts
    and jsonb_typeof(q->'red_odds')='number' and jsonb_typeof(q->'blue_odds')='number'
    and q->>'red_odds' ~ '^-?[1-9][0-9]{2,4}$' and q->>'blue_odds' ~ '^-?[1-9][0-9]{2,4}$',false);
exception when data_exception then return false;
end $$;
revoke all on function private.verified_ufc_market(jsonb,text,text,text,text,timestamptz,timestamptz,timestamptz)
  from public,anon,authenticated;

create function private.apply_ufc_secondary_markets(prep public.ufc_pick_prep_packages)
returns jsonb language plpgsql set search_path='' as $$
declare
  card public.pick_events;
  fight public.pick_bouts;
  q jsonb;
  applied jsonb := coalesce(prep.payload->'applied_secondary_markets','{}'::jsonb);
  previous jsonb;
begin
  if prep.payload->>'coverage' is distinct from 'selected' or not (prep.payload ? 'secondary_markets')
    then return applied; end if;
  select * into card from public.pick_events where sport='mma' and event_id=prep.event_id
    and starts_at=prep.starts_at and status='upcoming' and locks_at>now() for update;
  if not found then return applied; end if;
  for fight in select * from public.pick_bouts where event_id=card.event_id and included_in_picks
    and result_status='pending' for update loop
    q := prep.payload->'secondary_markets'->fight.bout_id;
    previous := applied->fight.bout_id;
    if private.verified_ufc_market(q,card.event_id,fight.bout_id,fight.red_fighter_slug,
      fight.blue_fighter_slug,card.starts_at,card.locks_at,now())
      and not private.pick_bout_is_locked(card,fight,now())
      and ((fight.odds_source is null and fight.red_american_odds is null
        and fight.blue_american_odds is null and fight.odds_updated_at is null)
        or (fight.odds_source=(previous->>'book')||' (SportsLine)'
          and fight.red_american_odds=(previous->>'red_odds')::int
          and fight.blue_american_odds=(previous->>'blue_odds')::int
          and fight.odds_updated_at=(previous->>'quoted_at')::timestamptz
          and fight.odds_updated_at<(q->>'quoted_at')::timestamptz)) then
      update public.pick_bouts set red_american_odds=(q->>'red_odds')::int,
        blue_american_odds=(q->>'blue_odds')::int, odds_source=(q->>'book')||' (SportsLine)',
        odds_updated_at=(q->>'quoted_at')::timestamptz
        where event_id=card.event_id and bout_id=fight.bout_id;
      applied := applied||jsonb_build_object(fight.bout_id,q);
    end if;
  end loop;
  return applied;
end $$;
revoke all on function private.apply_ufc_secondary_markets(public.ufc_pick_prep_packages) from public,anon,authenticated;

-- A later daily quote can refresh only an untouched secondary line on an
-- auto-published event. The live provider can always supersede it.
create function private.refresh_ufc_secondary_markets() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.event_id=new.event_id and old.payload->>'publication_run'=new.payload->>'publication_run'
    and old.payload->'secondary_markets' is distinct from new.payload->'secondary_markets'
    and old.payload->'applied_secondary_markets' is not distinct from new.payload->'applied_secondary_markets'
    and exists(select from public.pick_monitoring_runs r where r.event_id=old.event_id
      and r.run_id::text=old.payload->>'publication_run' and r.trigger_kind='scheduled') then
    new.payload := new.payload||jsonb_build_object('applied_secondary_markets',
      private.apply_ufc_secondary_markets(new));
  end if;
  return new;
end $$;
revoke all on function private.refresh_ufc_secondary_markets() from public,anon,authenticated;
create trigger refresh_ufc_secondary_markets before update of payload on public.ufc_pick_prep_packages
  for each row execute function private.refresh_ufc_secondary_markets();

-- Move the complete-coverage preflight inside the same locked transaction
-- so the Edge runner can submit incomplete feed evidence without losing it.
do $migration$
declare
  def text := pg_get_functiondef('public.release_selected_ufc(jsonb,jsonb,timestamptz,timestamptz)'::regprocedure);
  before_publish text := 'lock table public.pick_events in share row exclusive mode;';
  after_feed text := 'run := public.record_scheduled_pick_monitoring_run(p_payload,p_claimed_at,p_next_eligible_at);';
begin
  if strpos(def,before_publish)=0 or strpos(def,after_feed)=0 then
    raise exception 'selected UFC publication owner changed';
  end if;
  def := replace(def,before_publish,$preflight$
    if exists(select from jsonb_array_elements(card) b
      where not exists(select from jsonb_array_elements(p_payload->'odds_snapshots') s
        where s->>'bout_id'=b->>0 and s->>'canonical_red_american_odds' is not null
          and s->>'canonical_blue_american_odds' is not null)
        and not private.verified_ufc_market(prep.payload->'secondary_markets'->(b->>0),
          prep.event_id,b->>0,b->>1,b->>2,prep.starts_at,draft.locks_at,now()))
      then return null; end if;
    $preflight$ || before_publish);
  def := replace(def,after_feed,after_feed || $apply$
    if run is not null and prep.payload ? 'secondary_markets' then
      update public.ufc_pick_prep_packages
        set payload=payload||jsonb_build_object('applied_secondary_markets',private.apply_ufc_secondary_markets(prep))
        where prep_id=prep.prep_id;
    end if;
    $apply$);
  execute def;
end $migration$;
