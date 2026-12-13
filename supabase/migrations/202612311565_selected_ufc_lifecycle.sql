-- Coverage is affirmative and belongs to the existing prep package. A schedule
-- listing, even a numbered event, never constitutes owner consent.
create function public.next_selected_ufc()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', split_part(p.event_name, ':', 1),
    'matchup', trim(split_part(p.event_name, ':', 2)), 'startsAt', p.starts_at,
    'venue', p.payload->>'venue', 'location', p.payload->>'location',
    'sourceUrl', p.source_url)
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

-- Only the scheduled overload can claim a package. Manual setup keeps the
-- original signature. Recheck under lock after the external source fetch.
create function public.stage_pick_event_draft(p_payload jsonb, p_selected_url text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  prep public.ufc_pick_prep_packages;
  draft uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
  perform pg_advisory_xact_lock(hashtext('ufc-selected-release'));
  select * into prep from public.ufc_pick_prep_packages
    where source_url=p_selected_url and payload->>'coverage'='selected' for update;
  if not found or public.next_selected_ufc()->>'sourceUrl' is distinct from p_selected_url
    or prep.starts_at > now()+interval '6 days' or prep.starts_at <= now()
    or prep.starts_at is distinct from (p_payload->>'starts_at')::timestamptz
    or prep.source_event_key is distinct from p_payload->>'source_event_key'
    or prep.source_url is distinct from p_payload->>'source_url'
    or prep.event_id is distinct from p_payload->>'event_id'
    or p_payload->>'source' is distinct from 'UFC.com event + card'
    or coalesce(p_payload->>'sport','mma') <> 'mma'
    or p_payload->'warnings' is distinct from '[]'::jsonb
    or (p_payload->>'locks_at')::timestamptz <= now()
    or exists(select from public.pick_events where sport='mma' and (status in ('locked','upcoming') or event_id=prep.event_id))
    or exists(select from public.pick_event_drafts where sport='mma' and
      ((state='staged' and starts_at>now()) or source_event_key=prep.source_event_key)
      and not (state='staged' and draft_id::text=coalesce(prep.payload->>'auto_draft','')
        and spotlights is null and updated_at=synced_at and source_event_key=prep.source_event_key))
  then raise exception 'selected UFC staging conflict'; end if;
  draft := public.stage_pick_event_draft(p_payload);
  update public.ufc_pick_prep_packages set updated_at=now(),
    payload=payload || jsonb_build_object('auto_draft',draft,'staged_at',now())
    where prep_id=prep.prep_id;
  return draft;
end $$;
revoke all on function public.stage_pick_event_draft(jsonb,text) from public,anon,authenticated;
grant execute on function public.stage_pick_event_draft(jsonb,text) to service_role;

-- Permit the private import core only for the transaction and exact draft
-- authorized below. Do not assume an owner's identity or grant service_role
-- general access to manual publication.
do $$
declare
  definition text := pg_get_functiondef('private.publish_pick_event_draft_import_core(uuid)'::regprocedure);
  guard text := 'if not public.is_pick_control_owner(auth.uid()) then';
begin
  if strpos(definition,guard)=0 then raise exception 'publication owner changed'; end if;
  execute replace(definition,guard,$guard$
    if not public.is_pick_control_owner(auth.uid()) and not (
      auth.role() is not distinct from 'service_role'
      and current_setting('hq.ufc_release',true) is not distinct from p_draft_id::text
      and exists (select from public.pick_event_drafts d where d.draft_id=p_draft_id and d.sport='mma')
    ) then$guard$);
end $$;

-- The monitoring claim, publication, all bookmaker prices and the receipt
-- commit together. Any rejected price rolls back the entire publication.
create function public.release_selected_ufc(p_source jsonb, p_payload jsonb,
  p_claimed_at timestamptz,p_next_eligible_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  prep public.ufc_pick_prep_packages;
  draft public.pick_event_drafts;
  card jsonb;
  run uuid;
  published public.pick_events;
  header jsonb;
  features jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
  perform pg_advisory_xact_lock(hashtext('ufc-selected-release'));
  select * into prep from public.ufc_pick_prep_packages where source_event_key=p_source->>'source_event_key'
    and payload->>'coverage'='selected' and payload ? 'auto_draft' for update;
  if not found or prep.status='blocked' or prep.verified_at < now()-interval '36 hours'
    or prep.payload->'sections_confirmed' is distinct from 'true'::jsonb
    or prep.payload->'media_verified' is distinct from 'true'::jsonb
    or prep.payload->'editorial_verified' is distinct from 'true'::jsonb
    or prep.source_url is distinct from public.next_selected_ufc()->>'sourceUrl'
    or prep.source_url is distinct from p_source->>'source_url'
    or prep.event_id is distinct from p_source->>'event_id'
    or prep.event_id is distinct from p_payload->>'event_id'
    or p_payload->>'trigger_kind' is distinct from 'scheduled'
    or p_source->'warnings' is distinct from '[]'::jsonb
    or p_source->>'source' is distinct from 'UFC.com event + card'
  then return null; end if;
  select * into draft from public.pick_event_drafts d where d.draft_id=(prep.payload->>'auto_draft')::uuid
    and d.state='staged' and d.sport='mma' and d.event_id=prep.event_id
    and d.source_event_key=prep.source_event_key and d.source_url=prep.source_url
    and d.starts_at=prep.starts_at and d.starts_at=(p_source->>'starts_at')::timestamptz
    and d.locks_at=(p_source->>'locks_at')::timestamptz and d.locks_at>now()
    and d.starts_at <= now()+interval '6 days' and d.spotlights is null and d.updated_at=d.synced_at
    for update;
  if not found then return null; end if;
  header := prep.payload->'header';
  if header->>'path' is distinct from prep.event_id || '/event-header'
    or not exists (select from storage.objects o where o.bucket_id='pick-event-headers' and o.name=header->>'path')
    or coalesce((header->>'width')::int,0)<1 or coalesce((header->>'height')::int,0)<1
    or header->'verified' is distinct from 'true'::jsonb then return null; end if;
  perform 1 from public.pick_event_draft_bouts where draft_id=draft.draft_id for update;
  select jsonb_agg(jsonb_build_array(b.bout_id,b.red_fighter_slug,b.blue_fighter_slug,b.card_segment) order by b.position)
    into card from public.pick_event_draft_bouts b where b.draft_id=draft.draft_id and b.included;
  if card is null then return null; end if;
  if card is distinct from (select jsonb_agg(jsonb_build_array(b->>'bout_id',
      b->>'red_fighter_slug',b->>'blue_fighter_slug',b->>'card_segment') order by n)
      from jsonb_array_elements(p_source->'bouts') with ordinality a(b,n))
  then
    -- No member can have picks on this private, untouched auto draft.
    -- Restage only the exact selected source, never an owner-edited draft.
    perform public.stage_pick_event_draft(p_source,prep.source_url);
    return null;
  end if;
  if card is distinct from (select jsonb_agg(jsonb_build_array(b->>'bout_id',
      b->>'red_fighter_slug',b->>'blue_fighter_slug',case b->>'section' when 'prelim' then 'prelim' else 'main' end) order by n)
      from jsonb_array_elements(prep.payload->'bouts') with ordinality a(b,n))
    then return null; end if;
  features := prep.payload->'spotlights';
  if jsonb_typeof(features) is distinct from 'array'
    or exists(select from jsonb_array_elements(features) f
      where cardinality(regexp_split_to_array(trim(f->>'preview'),'\s+')) not between 45 and 65
        or regexp_count(f->>'preview','[.!?](?=\s|$)') not between 2 and 3
        or exists(select from unnest(array['red','blue']) side_name
          where (select count(distinct lower(trim(edge))) from jsonb_array_elements_text(f->side_name->'edges') edge
            where length(trim(edge)) between 3 and 65
            and cardinality(regexp_split_to_array(trim(edge),'\s+')) <= 9) <> 3)) or not private.pick_event_draft_spotlight_is_valid(draft.draft_id,features)
    or exists (select from jsonb_array_elements(card) with ordinality a(b,n)
      where (b->>3='main' and not exists (select from jsonb_array_elements(features) f where f->>'bout_id'=b->>0))
      or exists (select from unnest(array[b->>1,b->>2]) fighter
        where not exists (select from jsonb_array_elements(prep.payload->'assets') asset
          where asset->>'fighter_slug'=fighter and asset->'thumb_ready'='true'::jsonb
            and nullif(asset->>'thumb_path','') is not null
            and (n > (case prep.event_kind when 'numbered' then 2 else 1 end)
              or (asset->'spotlight_ready'='true'::jsonb and nullif(asset->>'spotlight_path','') is not null)))))
    then return null; end if;
  lock table public.pick_events in share row exclusive mode;
  if exists(select from public.pick_events where sport='mma' and (status in ('locked','upcoming') or event_id=prep.event_id))
    then return null; end if;
  update public.pick_event_drafts set spotlights=features where draft_id=draft.draft_id;
  perform set_config('hq.ufc_release',draft.draft_id::text,true);
  published := public.publish_pick_event_draft(draft.draft_id);
  perform set_config('hq.ufc_release','',true);
  update public.pick_events set header_storage_path=header->>'path',
    header_natural_width=(header->>'width')::int,header_natural_height=(header->>'height')::int
    where event_id=published.event_id;
  run := public.record_scheduled_pick_monitoring_run(p_payload,p_claimed_at,p_next_eligible_at);
  if run is null or exists(select from public.pick_bouts where event_id=published.event_id and included_in_picks
    and (red_american_odds is null or blue_american_odds is null or odds_source is null
      or odds_updated_at is null or odds_updated_at<now()-interval '24 hours')) then
    raise exception 'incomplete UFC odds coverage';
  end if;
  update public.ufc_pick_prep_packages set status='ready', updated_at=now(),
    payload=payload || jsonb_build_object('published_at',now(),'publication_run',run)
    where prep_id=prep.prep_id;
  return run;
end $$;
revoke all on function public.release_selected_ufc(jsonb,jsonb,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.release_selected_ufc(jsonb,jsonb,timestamptz,timestamptz) to service_role;
notify pgrst,'reload schema';

-- Keep manual draft notifications. A claimed automated draft needs no review.
do $$
declare
  definition text := pg_get_functiondef('public.dispatch_due_in_app_notifications(timestamptz)'::regprocedure);
  marker text := $m$where draft.state = 'staged'$m$;
begin
  if strpos(definition,marker)=0 then raise exception 'draft notification owner changed'; end if;
  execute replace(definition,marker,marker || $filter$
        and not exists (select from public.ufc_pick_prep_packages prep
          where prep.payload->>'auto_draft'=draft.draft_id::text
          and prep.payload->>'coverage'='selected')$filter$);
end $$;
