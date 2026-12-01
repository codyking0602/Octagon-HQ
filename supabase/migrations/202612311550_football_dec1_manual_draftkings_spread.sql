-- One-match, owner-authorized manual DraftKings ATS repair for December 1, 2026.
-- Sources independently identify Indiana -13.5 / UCLA +13.5 at the Big Ten
-- Championship, Dec 5 8 PM ET. Reviewed Dec 1 05:05 UTC.
-- https://linesmart.app/ncaaf/games/indiana-hoosiers-at-ucla-bruins-2026-12-05/
-- https://betwatch.io/odds/college-football/indiana-hoosiers-vs-ucla-bruins-2026-12-05
-- ESPN canonical home side is UCLA; store +13.5, never -13.5.
-- This is not an Odds API receipt. Keep the existing October exception intact.
do $dec1_manual_spread$
declare
  v_table text;
  v_constraint text;
  v_definition text;
  v_needle text := '''espn-draftkings-manual-2026-10-27''::text';
  v_func text;
  v_target text;
  v_expected integer;
  v_count integer;
  v_old text := '(bout.spread_source not in (''the-odds-api'', ''espn-draftkings-manual-2026-10-27'') or (bout.spread_source = ''espn-draftkings-manual-2026-10-27'' and v_draft.source_event_key <> ''football-slate:2026-10-27''))';
  v_new text := '(bout.spread_source not in (''the-odds-api'', ''espn-draftkings-manual-2026-10-27'', ''draftkings-manual-2026-12-01'') or (bout.spread_source = ''espn-draftkings-manual-2026-10-27'' and v_draft.source_event_key <> ''football-slate:2026-10-27'') or (bout.spread_source = ''draftkings-manual-2026-12-01'' and (v_draft.source_event_key is distinct from ''football-slate:2026-12-01'' or bout.bout_id is distinct from ''football-college-football-401869534'' or bout.home_team_slug is distinct from ''ucla-bruins'' or bout.away_team_slug is distinct from ''indiana-hoosiers'' or bout.kickoff_at is distinct from timestamptz ''2026-12-06 01:00:00+00'' or bout.spread_home is distinct from 13.5)))';
begin
  for v_table, v_constraint in
    select * from (values
      ('pick_event_draft_bouts','pick_draft_football_spread_shape'),
      ('pick_bouts','pick_football_spread_shape')
    ) as targets(tbl, con)
  loop
    select pg_get_constraintdef(oid) into strict v_definition
      from pg_constraint where conrelid = format('public.%I', v_table)::regclass
      and conname = v_constraint;
    if (length(v_definition) - length(replace(v_definition,v_needle,''))) / length(v_needle) <> 1 then
      raise exception 'Unexpected ATS constraint: %',v_constraint;
    end if;
    execute format('alter table public.%I drop constraint %I',v_table,v_constraint);
    execute format('alter table public.%I add constraint %I %s',v_table,v_constraint,
      replace(v_definition,v_needle,v_needle || ', ''draftkings-manual-2026-12-01''::text'));
  end loop;
  for v_target,v_expected in select * from (values
    ('public.get_pick_event_setup(text)',2),
    ('private.publish_pick_event_draft_ufc_recap_core(uuid)',1)
  ) as targets(signature, expected)
  loop
    select pg_get_functiondef(v_target::regprocedure) into v_func;
    v_count := (length(v_func)-length(replace(v_func,v_old,'')))/length(v_old);
    if v_count <> v_expected then
      raise exception 'Unexpected ATS validator %: expected %, found %',v_target,v_expected,v_count;
    end if;
    execute replace(v_func,v_old,v_new);
  end loop;
end
$dec1_manual_spread$;

-- Only fill a genuinely pending line on the exact staged slate. No published
-- or otherwise valid line is changed; fresh test databases have no such row.
update public.pick_event_draft_bouts b
set spread_home=13.5, spread_source='draftkings-manual-2026-12-01',
    spread_updated_at=timestamptz '2026-12-01 05:05:00+00'
from public.pick_event_drafts d
where d.draft_id=b.draft_id and d.state='staged' and d.sport='football'
  and d.source_event_key='football-slate:2026-12-01'
  and b.bout_id='football-college-football-401869534'
  and b.home_team_slug='ucla-bruins' and b.away_team_slug='indiana-hoosiers'
  and b.kickoff_at=timestamptz '2026-12-06 01:00:00+00'
  and b.included and b.spread_home is null and b.spread_source is null
  and b.spread_updated_at is null and b.kickoff_at>now();
notify pgrst, 'reload schema';
