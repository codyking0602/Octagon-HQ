-- Like the Rankings Reveal, publish an immutable edition only after a
-- matching owner preview. Read completed group statistics, never live picks.
create table private.ufc_picks_reveals (
  season integer primary key references private.ufc_picks_finals(season),
  edition jsonb not null,
  token text not null unique,
  published_at timestamptz not null default now()
);
alter table private.ufc_picks_reveals enable row level security;
revoke all on private.ufc_picks_reveals from public,anon,authenticated,service_role;

create function private.ufc_archive_stats(cards jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with results as (
    select r->>'profile_id' id, r->>'display_name' name, (r->>'rank')::int place,
      (r->>'correct')::int correct,(r->>'incorrect')::int incorrect,(r->>'missing')::int missing
    from jsonb_array_elements(cards) c, lateral jsonb_array_elements(c->'results') r
  ), records as (
    select id,max(name) name,count(*) entered,sum(correct) correct,sum(incorrect) incorrect,
      count(*) filter(where place=1) wins,count(*) filter(where place<=3) podiums,
      count(*) filter(where correct>0 and incorrect=0 and missing=0) perfect
    from results group by id
  ), locks as (
    select l->>'profile_id' id,count(*) attempts,count(*) filter(where (l->>'won')::boolean) hits,
      (jsonb_agg(jsonb_build_object('fighter',l->>'fighter','odds',l->'odds','event',c->>'name')
        order by (l->>'odds')::integer desc,c->>'event_id')
        filter(where (l->>'won')::boolean and (l->>'odds')::integer>=100))->0 upset
    from jsonb_array_elements(cards) c, lateral jsonb_array_elements(c->'locks') l
    group by l->>'profile_id'
  )
  select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('locks',coalesce(l.attempts,0),
    'hits',coalesce(l.hits,0),'upset',l.upset) order by r.name,r.id),'[]')
  from records r left join locks l using(id)
$$;

create function private.ufc_picks_edition(p_season integer) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('season',f.season,'official',f.board#>'{event_counts,picks}',
    'total',jsonb_array_length(f.archive),'start',f.rules->>'start',
    'standings',(select jsonb_agg(jsonb_build_object('id',e->>'profile_id','name',e->>'display_name',
      'rank',e->'rank','score',e->'rating','entered',e->'picks_played','wins',stats.wins,'podiums',stats.podiums)
      order by n) from jsonb_array_elements(f.board->'entries') with ordinality t(e,n)
      cross join lateral (
        select count(*) filter(where (c->>'rank')::int=1) wins,
          count(*) filter(where (c->>'rank')::int<=3) podiums
        from jsonb_array_elements(e->'event_results') c where (c->>'played')::boolean
      ) stats),
    'members',private.ufc_archive_stats(f.archive))
  from private.ufc_picks_finals f where f.season=p_season
$$;
revoke all on function private.ufc_archive_stats(jsonb),private.ufc_picks_edition(integer) from public,anon,authenticated;

create function public.get_ufc_picks_reveal(p_season integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  draft jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select edition into draft from private.ufc_picks_reveals where season=p_season;
  if found then return jsonb_build_object('edition',draft,'published',true); end if;
  if public.is_pick_control_owner(auth.uid()) is not true then return null; end if;
  draft:=private.ufc_picks_edition(p_season);
  if draft is null then return null; end if;
  return jsonb_build_object('edition',draft,'published',false,'token',md5(draft::text));
end $$;

create function public.publish_ufc_picks_reveal(p_season integer,p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  draft jsonb;
  member uuid;
  source text := 'ufc-picks-season:' || p_season;
begin
  if auth.uid() is null or public.is_pick_control_owner(auth.uid()) is not true then
    raise exception 'Owner required' using errcode='42501';
  end if;
  perform 1 from private.ufc_picks_finals where season=p_season for update;
  if not found then raise exception 'Season is not final'; end if;
  if exists(select from private.ufc_picks_reveals where season=p_season) then return false; end if;
  draft:=private.ufc_picks_edition(p_season);
  if p_token is distinct from md5(draft::text) then raise exception 'Preview changed'; end if;
  insert into private.ufc_picks_reveals(season,edition,token) values(p_season,draft,p_token);
  for member in select id from public.profiles where not private.football_weekly_auction_is_reserved_test_profile(id) order by id loop
    perform private.publish_notification_to_profile(member,source,source,'picks_recap_ready',
      p_season || ' UFC Picks Championship','Watch the coronation and see your season recap.',
      '/championship/ufc?season=' || p_season || '&reveal=1','WATCH RECAP',now());
  end loop;
  return true;
end $$;

revoke all on function public.get_ufc_picks_reveal(integer),public.publish_ufc_picks_reveal(integer,text)
  from public,anon,authenticated;
grant execute on function public.get_ufc_picks_reveal(integer),public.publish_ufc_picks_reveal(integer,text) to authenticated;
notify pgrst,'reload schema';
