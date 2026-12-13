-- Coverage is affirmative and belongs to the existing prep package. A schedule
-- listing, even a numbered event, never constitutes owner consent.
create or replace function public.next_selected_ufc()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', split_part(p.event_name, ':', 1),
    'matchup', trim(split_part(p.event_name, ':', 2)), 'startsAt', p.starts_at,
    'venue', p.payload->>'venue', 'location', p.payload->>'location',
    'sourceUrl', p.source_url,
    'headerPath', case when p.payload#>>'{header,verified}'='true'
      and p.payload#>>'{header,path}'=p.event_id||'/event-header'
      then p.payload#>>'{header,path}' end)
  from public.ufc_pick_prep_packages p
  where p.payload->>'coverage' = 'selected'
    and p.source_url = 'https://www.ufc.com/' || p.source_event_key
    and p.source_event_key ~ '^event/[a-z0-9-]+$'
    and p.starts_at > now()
    and not exists (select from public.pick_events e where e.event_id=p.event_id and e.status='complete')
  order by p.starts_at, p.prep_id limit 1
$$;
revoke all on function public.next_selected_ufc() from public,anon;
grant execute on function public.next_selected_ufc() to authenticated,service_role;


-- One occurrence per card and roster identity, independent of replacement
-- opponents, provider competition IDs and schedule corrections.
create table private.skcs_appearances (
  card text not null,
  fighter text not null,
  event_at timestamptz not null,
  observed_at timestamptz not null,
  appearance jsonb not null,
  active boolean not null,
  reminded_at timestamptz,
  primary key(card,fighter)
);
alter table private.skcs_appearances enable row level security;
revoke all on private.skcs_appearances from public,anon,authenticated;
create table private.skcs_refresh (
  singleton boolean primary key default true check(singleton),
  observed_at timestamptz not null,
  successful_at timestamptz,
  outcome text not null
);
alter table private.skcs_refresh enable row level security;
revoke all on private.skcs_refresh from public,anon,authenticated;

create function private.skcs_skipped(p_event_at timestamptz) returns boolean
language sql stable set search_path='' as $$
  select not exists(select from public.ufc_pick_prep_packages p
    where p.payload->>'coverage'='selected' and abs(extract(epoch from p.starts_at-p_event_at))<64800)
    and not exists(select from public.pick_events e where e.sport='mma'
      and abs(extract(epoch from e.starts_at-p_event_at))<64800)
    and not exists(select from public.pick_event_drafts d where d.sport='mma' and d.state='staged'
      and abs(extract(epoch from d.starts_at-p_event_at))<64800)
$$;
revoke all on function private.skcs_skipped(timestamptz) from public,anon,authenticated;

create function public.sync_skcs_week(p_observed timestamptz,p_matches jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  item jsonb;
  event_time timestamptz;
  expected timestamptz;
  recipient uuid;
  receipt text;
  fresh boolean := jsonb_typeof(p_matches)='array';
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
  if p_observed is null or abs(extract(epoch from now()-p_observed))>120 then return; end if;
  insert into private.skcs_refresh as r(observed_at,successful_at,outcome)
    values(p_observed,case when fresh then p_observed end,case when fresh then 'ok' else 'unavailable' end)
    on conflict(singleton) do update set observed_at=p_observed,
      successful_at=coalesce(excluded.successful_at,r.successful_at),outcome=excluded.outcome
    where r.observed_at<p_observed;
  if not found or fresh is not true then return; end if;
  update private.skcs_appearances set active=false where active;
  for item in select value from jsonb_array_elements(p_matches) loop
    event_time := (item->>'eventTime')::timestamptz;
    expected := (item->>'expected')::timestamptz;
    if event_time not between now()-interval '24 hours' and now()+interval '7 days'
      or not private.skcs_skipped(event_time) then continue; end if;
    insert into private.skcs_appearances as a(card,fighter,event_at,observed_at,appearance,active)
      values(item->>'card',item->>'slug',event_time,p_observed,item,true)
      on conflict(card,fighter) do update set observed_at=p_observed,event_at=event_time,
        appearance=item,active=true
      where a.appearance->>'state' <> 'final' or item->>'state'='final';
    if not found then continue; end if;
    if item->>'state'='scheduled' and expected>now() and expected<=now()+interval '65 minutes' then
      update private.skcs_appearances set reminded_at=now()
        where card=item->>'card' and fighter=item->>'slug' and reminded_at is null;
      if not found then continue; end if;
      receipt := 'skcs:'||(item->>'card')||':'||(item->>'slug');
      for recipient in select distinct profile_id from private.profile_pin_credentials loop
        perform private.publish_notification_to_profile(recipient,receipt,receipt,
          'ufc_event_starting','SKCS • '||(item->>'name')||' fights soon',
          left((item->>'name')||' vs '||(item->>'opponent')||' is estimated in '||
            greatest(1,round(extract(epoch from expected-now())/60))::text||' minutes. Timing can change.',280),
          '/','VIEW UFC HQ',p_observed);
      end loop;
    end if;
  end loop;
end $$;
revoke all on function public.sync_skcs_week(timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.sync_skcs_week(timestamptz,jsonb) to service_role;

create function public.skcs_fight_week() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(a.appearance order by a.appearance->>'expected'),'[]'::jsonb)
  from private.skcs_appearances a where active and observed_at>now()-interval '16 minutes'
    and private.skcs_skipped(event_at)
    and event_at>now()-interval '14 hours'
$$;
revoke all on function public.skcs_fight_week() from public,anon;
grant execute on function public.skcs_fight_week() to authenticated,service_role;
notify pgrst,'reload schema';
