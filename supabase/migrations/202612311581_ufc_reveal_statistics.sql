-- Presentation only. Resolve names from the published event, retaining the
-- stable event ID and the original viewer / scoring contract.
create function private.ufc_card_title(title text, subtitle text)
returns text language sql immutable set search_path='' as $$
  select concat_ws(' · ',nullif(trim(title),''),nullif(nullif(trim(subtitle),''),trim(title)))
$$;

create or replace function private.ufc_viewer_board(p_board jsonb, p_viewer uuid)
returns jsonb language sql stable set search_path='' as $$
  select p_board || jsonb_build_object('entries',coalesce(jsonb_agg(item order by n),'[]'),
    'field_size',count(*),'own',(jsonb_agg(item) filter(where item->>'profile_id'=p_viewer::text))->0)
  from (
    select e || jsonb_build_object('is_current_user',e->>'profile_id'=p_viewer::text,
      'event_results',coalesce((
        select jsonb_agg(case when ev.name is null then c else c || jsonb_build_object(
          'label',private.ufc_card_title(ev.name,ev.subtitle)) end order by i)
        from jsonb_array_elements(e->'event_results') with ordinality x(c,i)
        left join public.pick_events ev on ev.event_id=c->>'event_id' and ev.sport='mma' and ev.status='complete'
      ),'[]')) item,n
    from jsonb_array_elements(p_board->'entries') with ordinality t(e,n)
  ) entries
$$;

-- A snapshot after each card, in canonical order. For the inaugural mean,
-- a missed card earned field-last at the size of the field THEN active at
-- that checkpoint. Do not include a member before their first entry.
create function private.ufc_reveal_race(board jsonb)
returns jsonb language sql stable set search_path='' as $$
  with checkpoints as (
    select c, (i-1)::int skipped from jsonb_array_elements(board#>'{entries,0,event_results}')
      with ordinality z(c,i)
  ), field as (
    select k.skipped,e->>'profile_id' id,jsonb_agg(r order by n) cards,
      count(*) over(partition by k.skipped)::int members
    from checkpoints k, jsonb_array_elements(board->'entries') e,
      lateral jsonb_array_elements(e->'event_results') with ordinality t(r,n)
    where board->>'scoring' is distinct from 'placement-drops' and n>k.skipped
    group by k.skipped,e->>'profile_id' having bool_or((r->>'played')::boolean)
  ), averages as (
    select skipped,id,(select round(avg(private.sport_championship_placement_points(
      case when (r->>'played')::boolean then (r->>'rank')::int else members end)),2)
      from jsonb_array_elements(cards) r) score, cards->0 result
    from field
  ), positions as (
    select skipped,id,score,rank() over(partition by skipped order by score desc) standing,result from averages
    union all
    select k.skipped,e->>'profile_id',(e->>'rating')::numeric,(e->>'rank')::int,e#>'{event_results,0}'
    from checkpoints k, lateral jsonb_array_elements(private.ufc_score_board(board,k.skipped)) e
    where board->>'scoring'='placement-drops'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'date',c->>'date','title',coalesce(nullif(private.ufc_card_title(ev.name,ev.subtitle),''),c->>'label'),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'score',score,'rank',standing,
      'place',case when (result->>'played')::boolean then result->'rank' end,
      'points',result->'raw_score') order by standing,id)
      from positions where skipped=k.skipped),'[]')
  ) order by k.skipped desc),'[]')
  from checkpoints k left join public.pick_events ev on ev.event_id=c->>'event_id' and ev.sport='mma'
$$;

-- Reuse the sealed edition for all official totals and lock evidence. Additional
-- bout-level aggregates are included only when they reconcile with the seal.
alter function private.ufc_picks_edition(integer) rename to ufc_picks_edition_base;
create function private.ufc_picks_edition(p_season integer) returns jsonb
language sql stable set search_path='' as $$
  with source as materialized (
    select f.board,f.archive,private.ufc_picks_edition_base(p_season) ed
    from private.ufc_picks_finals f where f.season=p_season
  ), members as (
    select m,n,(m->>'id')::uuid id from source,jsonb_array_elements(ed->'members') with ordinality t(m,n)
  ), facts as (
    select p.profile_id,e.event_id,e.starts_at,b.bout_id,b.position,b.card_segment,b.segment_sequence,
      b.winner_fighter_slug=p.fighter_slug win,
      case when nullif(trim(b.odds_source),'') is not null
        and b.odds_updated_at<=coalesce(b.locks_at,e.locks_at)
        and least(b.red_american_odds,b.blue_american_odds)<=-100
        and greatest(b.red_american_odds,b.blue_american_odds)>=100
        and b.red_american_odds is not null and b.blue_american_odds is not null
        then case p.fighter_slug when b.red_fighter_slug then b.red_american_odds
          when b.blue_fighter_slug then b.blue_american_odds end end price
    from public.pick_events e join public.pick_bouts b using(event_id)
    join public.profile_event_picks p using(event_id,bout_id)
    join members on members.id=p.profile_id
    where e.sport='mma' and e.season=p_season and e.status='complete'
      and exists(select from source,jsonb_array_elements(archive) a where a->>'event_id'=e.event_id)
      and b.included_in_picks and b.result_status in ('red_win','blue_win')
      and p.fighter_slug is not null
  ), runs as (
    select *, count(*) filter(where not win) over(partition by profile_id
      order by starts_at,event_id,case card_segment when 'prelim' then 0 else 1 end,segment_sequence,position desc,bout_id) block
    from facts
  ), lines as (
    select profile_id,count(*) total,count(*) filter(where win) hits,
      jsonb_build_object('main',jsonb_build_array(count(*) filter(where position=1 and win),count(*) filter(where position=1)),
        'favorite',jsonb_build_array(count(*) filter(where price<0 and win),count(*) filter(where price<0)),
        'dog',jsonb_build_array(count(*) filter(where price>0 and win),count(*) filter(where price>0)),
        'streak',case when bool_and(card_segment is not null and segment_sequence is not null) then
          coalesce((select max(streak) from (select count(*) streak from runs r
            where r.profile_id=f.profile_id and win group by block) lengths),0) end) stats
    from facts f group by profile_id
  ), performances as (
    select r->>'profile_id' id,private.ufc_card_title(coalesce(e.name,c->>'name'),e.subtitle) title,
      (r->>'correct')::int hits,(r->>'incorrect')::int misses,(r->>'total_points')::numeric points,
      c->>'date' played,c->>'event_id' event
    from source,jsonb_array_elements(archive) c
    cross join lateral jsonb_array_elements(c->'results') r
    left join public.pick_events e on e.event_id=c->>'event_id' and e.sport='mma'
  ), details as (
    select m,n,members.id,
      case when total=(m->>'correct')::int+(m->>'incorrect')::int and hits=(m->>'correct')::int then stats end verified,
      (select jsonb_build_object('title',title,'points',points,'correct',p.hits,'incorrect',misses)
        from performances p where p.id=m->>'id' and points is not null
        order by points desc,p.hits desc,played,event limit 1) best
    from members left join lines l on l.profile_id=members.id
  )
  select ed || jsonb_build_object('race',private.ufc_reveal_race(board),
    'fights',case when not exists(select from details where verified is null)
      then (select count(distinct(event_id,bout_id)) from facts) end,
    'members',(select jsonb_agg(m || jsonb_build_object('splits',verified,'best',best) order by n) from details))
  from source
$$;
revoke all on function private.ufc_picks_edition(integer),private.ufc_picks_edition_base(integer),
  private.ufc_reveal_race(jsonb),private.ufc_card_title(text,text),private.ufc_viewer_board(jsonb,uuid)
  from public,anon,authenticated;
notify pgrst,'reload schema';
