begin;
select set_config('request.jwt.claim.role','service_role',true);
do $proof$
declare
  w date := date '2099-10-06';
  players jsonb;
  candidates jsonb;
  spot jsonb;
  editorial jsonb;
  receipt jsonb;
  blocked boolean := false;
begin
  select jsonb_agg(jsonb_build_object('id','p-'||n,'name','Player '||n,'team','Utah','position','QB','summary','Verified performance') order by n)
    into players from generate_series(1,5) n;
  candidates := jsonb_build_object('players',players,'games','[]'::jsonb);
  begin
    perform public.ingest_football_weekly_editorial_handoff(w,'nfl',candidates,'p-1',null,'284170760',repeat('a',40));
  exception when others then blocked:=true; end;
  if not blocked then raise exception 'NFL no-game selection accepted'; end if;
  blocked:=false;
  begin
    perform public.ingest_football_weekly_editorial_handoff(w,'cfb',candidates,'p-1',null,'2000000',repeat('a',40));
  exception when others then blocked:=true; end;
  if not blocked then raise exception 'Nonowner approved CFB no-game'; end if;
  receipt:=public.ingest_football_weekly_editorial_handoff(w,'cfb',candidates,'p-1',null,'284170760',repeat('a',40));
  if receipt->'choices'->'cfb'->'game' is distinct from 'null'::jsonb then raise exception 'Null game not recorded'; end if;
  spot:=jsonb_build_object('name','Player 1','team','Utah','position','QB','stats','[{"label":"PASS YDS","value":"401"},{"label":"RUSH YDS","value":"94"},{"label":"PASS TD","value":"4"},{"label":"RUSH TD","value":"1"}]'::jsonb,'result','W 34–33','measurements','5 ft 11 in · 210 lbs','team_color','#CC0000','highlight_url','https://youtu.be/-qkMDZreGVU','photo_source','https://a.espncdn.com/photo.png','photo_kind','portrait','photo_asset_path','/assets/football/weekly/'||w||'/cfb/spotlight.webp');
  editorial:=jsonb_build_object('source_urls',jsonb_build_array('https://example.com/a','https://example.com/b'),'breakdown',null);
  blocked:=false;
  begin
    perform public.prepare_football_weekly_editorial(w,'cfb',spot,'{}'::jsonb,editorial);
  exception when others then blocked:=true; end;
  if not blocked then raise exception 'Fake matchup accepted'; end if;
  receipt:=public.ingest_football_weekly_editorial_preparation(w,'cfb',spot,null,editorial,'284170760',repeat('b',40));
  if receipt->'cfb_game_of_week' is distinct from 'null'::jsonb or receipt->'production'->'cfb'->'game_id' is distinct from 'null'::jsonb then raise exception 'Unexpected game'; end if;
  receipt:=public.arm_football_weekly_editorial(w,'cfb',jsonb_build_object('spotlight_url','https://octagon.hq-app.workers.dev/assets/football/weekly/'||w||'/cfb/spotlight.webp','deployed_sha',repeat('c',40)));
  if receipt->'production'->'cfb'->>'ready_at' is null then raise exception 'Spotlight did not arm'; end if;
  if public.live_football_weekly_editorial_at('2099-10-06T10:59:59Z')->'cfb'->>'week_of'=w::text then raise exception 'Early release'; end if;
  receipt:=public.live_football_weekly_editorial_at('2099-10-06T11:00:00Z');
  if receipt->'cfb'->>'week_of' is distinct from w::text or receipt->'cfb'->'game' is distinct from 'null'::jsonb or receipt->'cfb'->'breakdown' is distinct from 'null'::jsonb then raise exception 'Spotlight-only projection failed'; end if;
end
$proof$;
rollback;
\echo 'CFB Spotlight-only proof passed.'
