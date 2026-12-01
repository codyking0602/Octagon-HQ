-- Permanent secondary provider and retry of genuinely pending staged Football ATS.
-- Preserve the historical scoped manual exceptions and all frozen published odds.
do $ats_source$
declare
  v_table text; v_constraint text; v_definition text; v_func text; v_target text; v_expected integer; v_count integer;
  v_needle text := '''draftkings-manual-2026-12-01''::text';
  v_old text := 'bout.spread_source not in (''the-odds-api'', ''espn-draftkings-manual-2026-10-27'', ''draftkings-manual-2026-12-01'')';
  v_new text := 'bout.spread_source not in (''the-odds-api'', ''espn-draftkings'', ''espn-draftkings-manual-2026-10-27'', ''draftkings-manual-2026-12-01'')';
begin
  for v_table,v_constraint in select * from (values
    ('pick_event_draft_bouts','pick_draft_football_spread_shape'),
    ('pick_bouts','pick_football_spread_shape')
  ) as targets(tbl,con) loop
    select pg_get_constraintdef(oid) into strict v_definition from pg_constraint
      where conrelid=format('public.%I',v_table)::regclass and conname=v_constraint;
    if (length(v_definition)-length(replace(v_definition,v_needle,'')))/length(v_needle)<>1 then
      raise exception 'Unexpected ATS source constraint %',v_constraint;
    end if;
    execute format('alter table public.%I drop constraint %I',v_table,v_constraint);
    execute format('alter table public.%I add constraint %I %s',v_table,v_constraint,
      replace(v_definition,v_needle,v_needle||', ''espn-draftkings''::text'));
  end loop;
  for v_target,v_expected in select * from (values
    ('public.get_pick_event_setup(text)',2),
    ('private.publish_pick_event_draft_ufc_recap_core(uuid)',1)
  ) as targets(signature,expected) loop
    select pg_get_functiondef(v_target::regprocedure) into v_func;
    v_count := (length(v_func)-length(replace(v_func,v_old,'')))/length(v_old);
    if v_count<>v_expected then raise exception 'Unexpected ATS validator %',v_target; end if;
    execute replace(v_func,v_old,v_new);
  end loop;
end
$ats_source$;

-- A refresh with no line must never erase an already verified line for the
-- same exact game identity. Keep the existing canonical staging function.
do $preserve_line$
declare v_func text;
  v_old text := 'select p_payload->''bouts''->0 as item';
  v_new text := $incoming$
select case when incoming.item->>'spread_home' is null
  and previous.item->>'spread_home' is not null
  and previous.item->>'home_team_slug'=incoming.item->>'home_team_slug'
  and previous.item->>'away_team_slug'=incoming.item->>'away_team_slug'
  and (previous.item->>'kickoff_at')::timestamptz=(incoming.item->>'kickoff_at')::timestamptz
then incoming.item || jsonb_build_object('spread_home',previous.item->'spread_home',
  'spread_source',previous.item->'spread_source','spread_updated_at',previous.item->'spread_updated_at')
else incoming.item end as item
from (select p_payload->'bouts'->0 as item) incoming
left join lateral (select value as item from jsonb_array_elements(v_existing_bouts)
  where value->>'bout_id'=incoming.item->>'bout_id' limit 1) previous on true
$incoming$;
begin
  select pg_get_functiondef('public.stage_pick_event_draft(jsonb)'::regprocedure) into v_func;
  if (length(v_func)-length(replace(v_func,v_old,'')))/length(v_old)<>1 then
    raise exception 'Unexpected canonical staging function';
  end if;
  execute replace(v_func,v_old,v_new);
end
$preserve_line$;

alter table public.pick_event_drafts add column if not exists pending_ats_checked_at timestamptz;
create or replace function public.claim_pending_football_ats_refresh()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_draft uuid; v_rows jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Private scheduler access required'; end if;
  select d.draft_id into v_draft from public.pick_event_drafts d
  where d.sport='football' and d.state='staged' and d.source='espn+the-odds-api'
    and d.starts_at>now() and d.starts_at<now()+interval '10 days'
    and (d.pending_ats_checked_at is null or d.pending_ats_checked_at<now()-interval '20 minutes')
    and exists(select 1 from public.pick_event_draft_bouts b where b.draft_id=d.draft_id
      and b.included and b.kickoff_at>now() and b.spread_home is null
      and b.spread_source is null and b.spread_updated_at is null
      and b.bout_id ~ '^football-(nfl|college-football)-[0-9]+$')
  order by d.synced_at desc limit 1 for update skip locked;
  if v_draft is null then return '[]'::jsonb; end if;
  update public.pick_event_drafts set pending_ats_checked_at=now() where draft_id=v_draft;
  select coalesce(jsonb_agg(jsonb_build_object('draft_id',b.draft_id,'bout_id',b.bout_id,
    'kickoff_at',b.kickoff_at,'home_team_slug',b.home_team_slug,'away_team_slug',b.away_team_slug)
    order by b.position),'[]'::jsonb) into v_rows
  from public.pick_event_draft_bouts b where b.draft_id=v_draft and b.included
    and b.kickoff_at>now() and b.spread_home is null and b.spread_source is null and b.spread_updated_at is null
    and b.bout_id ~ '^football-(nfl|college-football)-[0-9]+$';
  return v_rows;
end $$;

create or replace function public.record_pending_football_ats_refresh(
  p_draft_id uuid,p_bout_id text,p_home_team_slug text,p_away_team_slug text,p_kickoff_at timestamptz,
  p_spread_home numeric,p_spread_source text,p_spread_updated_at timestamptz
) returns boolean language plpgsql security invoker set search_path='' as $$
declare v_changed integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Private scheduler access required'; end if;
  if p_spread_source is null or p_spread_source not in ('the-odds-api','espn-draftkings')
    or p_spread_home is null or abs(p_spread_home)>100 or p_spread_home*2<>trunc(p_spread_home*2)
    or p_spread_updated_at is null or p_spread_updated_at>now()+interval '5 minutes'
    or p_spread_updated_at<now()-interval '7 days'
    or p_bout_id !~ '^football-(nfl|college-football)-[0-9]+$' then
    raise exception 'Invalid verified ATS receipt';
  end if;
  perform 1 from public.pick_event_drafts d where d.draft_id=p_draft_id and d.state='staged'
    and d.sport='football' and d.source='espn+the-odds-api' and d.starts_at>now() for update;
  if not found then return false; end if;
  update public.pick_event_draft_bouts b set spread_home=p_spread_home,spread_source=p_spread_source,
    spread_updated_at=p_spread_updated_at
    where b.draft_id=p_draft_id and b.bout_id=p_bout_id and b.included
      and b.home_team_slug=p_home_team_slug and b.away_team_slug=p_away_team_slug
      and b.kickoff_at=p_kickoff_at and b.kickoff_at>now()
      and b.spread_home is null and b.spread_source is null and b.spread_updated_at is null;
  get diagnostics v_changed=row_count;
  if v_changed=1 then update public.pick_event_drafts set updated_at=now() where draft_id=p_draft_id; end if;
  return v_changed=1;
end $$;
revoke execute on function public.claim_pending_football_ats_refresh() from public,anon,authenticated;
grant execute on function public.claim_pending_football_ats_refresh() to service_role;
revoke execute on function public.record_pending_football_ats_refresh(uuid,text,text,text,timestamptz,numeric,text,timestamptz) from public,anon,authenticated;
grant execute on function public.record_pending_football_ats_refresh(uuid,text,text,text,timestamptz,numeric,text,timestamptz) to service_role;
notify pgrst,'reload schema';
