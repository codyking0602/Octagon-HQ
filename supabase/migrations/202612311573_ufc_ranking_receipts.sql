-- The December 13 swap was announced separately. Seed the published board,
-- including its exact ranks, so the first reconciliation is silent.
create table private.ufc_ranking_publications (
  receipt text primary key,
  created_at timestamptz not null default now()
);
alter table private.ufc_ranking_publications enable row level security;
revoke all on private.ufc_ranking_publications from public, anon, authenticated;

create table private.skcs_published_order (
  singleton boolean primary key default true check (singleton),
  ranks jsonb not null
);
alter table private.skcs_published_order enable row level security;
revoke all on private.skcs_published_order from public, anon, authenticated;
insert into private.skcs_published_order(ranks) values
('{"quillan-salkilld":1,"abdul-rakhman-yakhyaev":2,"raul-rosas-jr":3,"damian-pinas":4,"fatima-kline":5,"daniil-donchenko":6,"bilal-hasan":7,"ty-miller":8,"ateba-gautier":9,"gable-steveson":10,"alice-pereira":11}');

create function public.sync_ufc_ranking_notices(p_sha text, p_ranks jsonb, p_cards jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  previous jsonb;
  notice record;
  member uuid;
  published integer := 0;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service role required'; end if;
  if p_sha is null or p_sha !~ '^[a-f0-9]{40}$'
    or jsonb_typeof(p_cards) is distinct from 'object'
    or jsonb_typeof(p_ranks) is distinct from 'object' or p_ranks = '{}'
    or exists (select from jsonb_each_text(p_ranks) where value is null or value !~ '^[1-9][0-9]*$')
    or (select count(distinct value) <> count(*) from jsonb_each_text(p_ranks))
  then raise exception 'invalid ranking publication'; end if;

  select ranks into strict previous from private.skcs_published_order for update;
  insert into private.ufc_ranking_publications(receipt) values ('deployment:' || p_sha)
    on conflict do nothing;
  if not found then return 0; end if;

  for notice in
    select 'ranking-refresh:' || key as receipt, 'ranking_refresh_available' as kind,
      'UFC all-time rankings updated' as title, value as summary, '/rankings' as route
    from jsonb_each_text(p_cards)
    union all
    select 'fighter-watchlist:order:' || p_sha, 'fighter_watchlist_added',
      'Shane’s Contender Series updated', 'See the latest changes to Shane’s contender rankings.',
      '/fighters-to-watch' where previous <> p_ranks
  loop
    if private.notification_category_for_kind(notice.kind) is distinct from 'rankings'
      or private.notification_priority_for_kind(notice.kind) is distinct from 'in_app'
    then raise exception 'ranking notices must be in-app only'; end if;
    insert into private.ufc_ranking_publications(receipt) values (notice.receipt)
      on conflict do nothing;
    if not found then continue; end if;
    for member in select id from public.profiles order by id loop
      perform private.publish_notification_to_profile(member, notice.receipt, notice.receipt,
        notice.kind, notice.title, notice.summary, notice.route, 'VIEW RANKINGS', now());
    end loop;
    published := published + 1;
  end loop;
  update private.skcs_published_order set ranks = p_ranks where singleton;
  return published;
end $$;
revoke all on function public.sync_ufc_ranking_notices(text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.sync_ufc_ranking_notices(text,jsonb,jsonb) to service_role;
notify pgrst,'reload schema';
