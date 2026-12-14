-- Immutable board publications. Only the live Phase 5.1 service may append.
create table private.ufc_ranking_snapshots (
  seq bigint generated always as identity primary key,
  sha text unique not null check (sha ~ '^[a-f0-9]{40}$'),
  edition text check (edition ~ '^[a-z0-9-]{1,64}$'),
  event text not null,
  fighters jsonb not null check (jsonb_array_length(fighters) > 0),
  changes jsonb not null check (jsonb_typeof(changes) = 'array'),
  recorded_at timestamptz not null default now()
);
create table private.ufc_reveal_views (
  member uuid references public.profiles(id) on delete cascade,
  edition text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  outcome text check (outcome in ('skipped','completed')),
  primary key(member, edition)
);
alter table private.ufc_ranking_snapshots enable row level security;
alter table private.ufc_reveal_views enable row level security;
revoke all on private.ufc_ranking_snapshots, private.ufc_reveal_views from public, anon, authenticated;

create function public.last_ufc_ranking_snapshot() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('sha',sha,'fighters',fighters)
  from private.ufc_ranking_snapshots order by seq desc limit 1
$$;

create function public.publish_ufc_ranking_update(p_sha text,p_ranks jsonb,p_cards jsonb,p_previous text,p_snapshots jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  snapshot jsonb;
  prior text;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
  -- Share the Phase 5.1 lock and transaction with announcements and SKCS.
  perform 1 from private.skcs_published_order for update;
  select sha into prior from private.ufc_ranking_snapshots order by seq desc limit 1;
  if prior is distinct from p_previous then
    if prior = p_sha or (prior = (p_snapshots->-1->>'sha') and exists (select 1 from private.ufc_ranking_publications where receipt = 'deployment:' || p_sha)) then return 0; end if;
    raise exception 'ranking snapshot advanced';
  end if;
  for snapshot in select value from jsonb_array_elements(p_snapshots) loop
    if (p_previous is not null and snapshot->>'sha' is distinct from p_sha)
      or exists (select 1 from jsonb_array_elements(snapshot->'fighters') f group by f->>'slug' having count(*)>1)
      or exists (select 1 from jsonb_array_elements(snapshot->'fighters') f group by f->>'board', f->>'rank' having count(*)>1)
    then raise exception 'invalid ranking snapshot'; end if;
    insert into private.ufc_ranking_snapshots(sha,edition,event,fighters,changes)
    values(snapshot->>'sha',snapshot->>'edition',snapshot->>'event',snapshot->'fighters',snapshot->'changes');
  end loop;
  return public.sync_ufc_ranking_notices(p_sha,p_ranks,p_cards);
end $$;

-- Public read contains only published sporting data, never member activity.
create function public.ufc_ranking_history() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',edition,'event',label,'changes',moves)
    order by latest desc),'[]'::jsonb)
  from (
    select edition, max(seq) latest, (array_agg(event order by seq desc))[1] label,
      jsonb_agg(move order by seq,ord) moves
    from private.ufc_ranking_snapshots cross join lateral jsonb_array_elements(changes)
      with ordinality as entries(move,ord)
    where edition is not null group by edition
  ) editions
$$;

-- An insert wins the automatic showing across concurrent tabs and devices.
-- A replay can finish a previously skipped or interrupted presentation.
create function public.record_ufc_reveal(p_edition text,p_action text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
  if viewer is null or p_action is null or p_action not in ('start','completed','skipped')
    or not exists(select 1 from private.ufc_ranking_snapshots where edition=p_edition)
  then return false; end if;
  if p_action='start' then
    insert into private.ufc_reveal_views(member,edition) values(viewer,p_edition) on conflict do nothing;
  else
    insert into private.ufc_reveal_views(member,edition,outcome,finished_at)
    values(viewer,p_edition,p_action,now()) on conflict(member,edition) do update
      set outcome=excluded.outcome, finished_at=excluded.finished_at
      where private.ufc_reveal_views.outcome is null
        or (private.ufc_reveal_views.outcome='skipped' and excluded.outcome='completed');
  end if;
  return found;
end $$;

revoke all on function public.last_ufc_ranking_snapshot(), public.publish_ufc_ranking_update(text,jsonb,jsonb,text,jsonb),
  public.ufc_ranking_history(), public.record_ufc_reveal(text,text) from public,anon,authenticated;
grant execute on function public.last_ufc_ranking_snapshot(), public.publish_ufc_ranking_update(text,jsonb,jsonb,text,jsonb) to service_role;
grant execute on function public.ufc_ranking_history() to anon,authenticated,service_role;
grant execute on function public.record_ufc_reveal(text,text) to authenticated;
notify pgrst,'reload schema';
