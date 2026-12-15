-- OIDC ingress must not expand browser permissions or manufacture a Supabase owner.
begin;
select set_config('request.jwt.claim.role','service_role',true);
do $test$
declare
  v_date date := date '2099-10-06';
  v_players jsonb;
  v_games jsonb;
  v_options jsonb;
  v_receipt jsonb;
  v_failed boolean;
begin
  select jsonb_agg(jsonb_build_object('id','p-' || n,'name','Player ' || n,
    'team','School ' || n,'position','QB','summary','Verified strong performance') order by n)
    into v_players from generate_series(1,5) n;
  select jsonb_agg(jsonb_build_object('id','g-' || n,'home_team','Home ' || n,
    'away_team','Away ' || n,'kickoff_at','2099-10-10T19:00:00-05:00',
    'summary','Verified matchup') order by n)
    into v_games from generate_series(1,5) n;
  v_options:=jsonb_build_object('players',v_players,'games',v_games);
  if has_function_privilege('anon',
       'public.ingest_football_weekly_editorial_handoff(date,text,jsonb,text,text,text,text)','EXECUTE')
    or has_function_privilege('authenticated',
       'public.ingest_football_weekly_editorial_handoff(date,text,jsonb,text,text,text,text)','EXECUTE') then
    raise exception 'External editorial handoff exposed to clients';
  end if;
  perform set_config('request.jwt.claim.role','authenticated',true);
  v_failed:=false;
  begin
    perform public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
      null,null,'284170760',repeat('a',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Authenticated browser entered private handoff'; end if;
  perform set_config('request.jwt.claim.role','service_role',true);
  v_receipt:=public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
    null,null,'2000000',repeat('a',40));
  if jsonb_array_length(v_receipt->'proposals'->'cfb'->'players') <> 5
    or v_receipt->'choices'->'cfb' is not null then
    raise exception 'Independent, selection-free CFB stage failed'; end if;
  -- Retry staging of exactly the same shortlist is safe.
  perform public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
    null,null,'2000000',repeat('a',40));
  v_failed:=false;
  begin
    perform public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
      'p-1','g-1','2000000',repeat('b',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Non-owner GitHub actor selected candidates'; end if;
  v_failed:=false;
  begin
    perform public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
      'p-9','g-1','284170760',repeat('b',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Unknown candidate accepted as owner selection'; end if;
  v_receipt:=public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
    'p-2','g-3','284170760',repeat('b',40));
  if v_receipt->'choices'->'cfb'->'player'->>'id' <> 'p-2'
    or v_receipt->'choices'->'cfb'->>'selected_by_github_id' <> '284170760'
    or v_receipt->'choices'->'cfb'->>'selected_via' <> 'github-oidc-owner'
    or v_receipt->'choices'->'cfb' ? 'selected_by' then
    raise exception 'Selection provenance was impersonated or not saved'; end if;
  -- Retry approval after a transient outage must not change the approval receipt.
  v_receipt:=public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
    'p-2','g-3','284170760',repeat('c',40));
  if v_receipt->'choices'->'cfb'->>'source_sha' <> repeat('b',40) then
    raise exception 'Idempotent retry changed original approval proof'; end if;
  v_failed:=false;
  begin
    perform public.ingest_football_weekly_editorial_handoff(v_date,'cfb',v_options,
      'p-1','g-1','284170760',repeat('b',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Owner selection illegally overwritten'; end if;
  v_receipt:=public.ingest_football_weekly_editorial_handoff(v_date,'nfl',v_options,
    null,null,'2000000',repeat('d',40));
  if v_receipt->'choices'->'cfb'->'player'->>'id' <> 'p-2'
    or jsonb_array_length(v_receipt->'proposals'->'nfl'->'games') <> 5 then
    raise exception 'NFL staging overwrote approved CFB'; end if;
  if v_receipt->>'status' <> 'draft' or v_receipt->>'ready_at' is not null then
    raise exception 'Staging attempted publication'; end if;
end
$test$;
-- Explicit NFL correction retains the approved Spotlight, other sport, and
-- prior audit receipt; all other armed edits remain forbidden.
do $test$
declare
  v_date date := date '2099-10-06';
  v_options jsonb;
  v_new_options jsonb;
  v_spot jsonb;
  v_cfb_spot jsonb;
  v_old_game jsonb := '{"away_team":"Away 1","home_team":"Home 1","kickoff_at":"2099-10-10T19:00:00-05:00","away_record":"9-3","home_record":"10-2"}';
  v_cfb_game jsonb := '{"away_team":"Away 3","home_team":"Home 3","kickoff_at":"2099-10-10T19:00:00-05:00","away_record":"9-3","home_record":"10-2","ranking_source":"AP","away_rank":12,"home_rank":5}';
  v_new_game jsonb := '{"away_team":"Away 6","home_team":"Home 6","kickoff_at":"2099-10-10T19:00:00-05:00","away_record":"11-2","home_record":"11-2"}';
  v_candidate jsonb := '{"id":"g-6","away_team":"Away 6","home_team":"Home 6","kickoff_at":"2099-10-10T19:00:00-05:00","summary":"Marquee omitted matchup https://example.com/week15"}';
  v_editorial jsonb := '{"source_urls":["https://example.com/game","https://example.com/team"],"breakdown":{"setup":["A researched setup paragraph describing the matchup and both teams."],"things":[{"title":"Protection","body":"Pass protection and disruptive fronts can determine the game."},{"title":"Possessions","body":"Both offenses need to sustain possessions and finish drives."},{"title":"Execution","body":"Efficient early downs set up manageable third down situations."}],"bottom_line":"The matchup rewards consistent execution and protection of the football."}}';
  v_correction jsonb;
  v_before jsonb;
  v_after jsonb;
  v_replay jsonb;
  v_failed boolean;
begin
  if has_function_privilege('anon','public.correct_armed_nfl_gotw(date,jsonb,text,text,jsonb,jsonb,jsonb,text,text)','EXECUTE')
    or has_function_privilege('authenticated','public.correct_armed_nfl_gotw(date,jsonb,text,text,jsonb,jsonb,jsonb,text,text)','EXECUTE') then
    raise exception 'Correction RPC exposed to browser roles';
  end if;
  select proposals->'nfl' into v_options from public.football_weekly_content_packages where week_of=v_date;
  perform public.ingest_football_weekly_editorial_handoff(v_date,'nfl',v_options,'p-1','g-1','284170760',repeat('e',40));
  v_spot := jsonb_build_object('name','Player 1','team','School 1','position','QB','result','W 30-10',
    'measurements','6 ft 3 in','team_color','#112233','highlight_url','https://www.youtube.com/watch?v=abcdefghijk',
    'photo_kind','portrait','photo_source','https://a.espncdn.com/example.png',
    'photo_asset_path','/assets/football/weekly/'||v_date||'/nfl/spotlight.webp',
    'stats','[{"label":"YDS","value":"250"},{"label":"TD","value":"3"},{"label":"ATT","value":"30"},{"label":"COMP","value":"20"}]'::jsonb);
  v_cfb_spot := v_spot || jsonb_build_object('name','Player 2','team','School 2',
    'photo_asset_path','/assets/football/weekly/'||v_date||'/cfb/spotlight.webp');
  perform public.prepare_football_weekly_editorial(v_date,'nfl',v_spot,v_old_game,v_editorial);
  perform public.prepare_football_weekly_editorial(v_date,'cfb',v_cfb_spot,v_cfb_game,v_editorial);
  perform public.arm_football_weekly_editorial(v_date,'cfb',jsonb_build_object(
    'spotlight_url','https://octagon.hq-app.workers.dev/assets/football/weekly/'||v_date||'/cfb/spotlight.webp',
    'deployed_sha',repeat('f',40)));
  v_before := public.arm_football_weekly_editorial(v_date,'nfl',jsonb_build_object(
    'spotlight_url','https://octagon.hq-app.workers.dev/assets/football/weekly/'||v_date||'/nfl/spotlight.webp',
    'deployed_sha',repeat('f',40)));
  v_new_options:=jsonb_set(v_options,'{games,0}',v_candidate);
  v_correction:=v_editorial || jsonb_build_object('gotw_correction',jsonb_build_object(
    'previous_game_id','g-1','reason','Owner corrected omitted marquee matchup.'));
  v_failed:=false;
  begin
    perform public.correct_armed_nfl_gotw(v_date,v_new_options,'p-1','g-6',v_spot,v_new_game,v_correction,'2000000',repeat('a',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Nonowner corrected armed matchup'; end if;
  v_failed:=false;
  begin
    perform public.correct_armed_nfl_gotw(v_date,v_new_options,'p-2','g-6',v_spot,v_new_game,v_correction,'284170760',repeat('a',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Correction changed approved Spotlight'; end if;
  v_failed:=false;
  begin
    perform public.correct_armed_nfl_gotw(v_date,v_new_options,'p-1','g-6',v_spot,v_new_game,
      jsonb_set(v_correction,'{breakdown,things}','[]'), '284170760',repeat('a',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Invalid editorial bypassed preparation checks'; end if;
  select to_jsonb(p) into v_after from public.football_weekly_content_packages p where week_of=v_date;
  if v_after->'production' is distinct from v_before->'production'
    or v_after->'choices' is distinct from v_before->'choices'
    or v_after->'proposals' is distinct from v_before->'proposals' then
    raise exception 'Failed correction did not roll back atomically'; end if;
  v_after:=public.correct_armed_nfl_gotw(v_date,v_new_options,'p-1','g-6',v_spot,v_new_game,v_correction,'284170760',repeat('a',40));
  if v_after->>'status' <> 'ready'
    or v_after->'nfl_game_of_week' is distinct from v_new_game
    or v_after->'nfl_spotlight' is distinct from v_spot
    or v_after->'choices'->'nfl'->'previous_choice' is distinct from v_before->'choices'->'nfl'
    or v_after->'choices'->'nfl'->'game' is distinct from v_candidate
    or v_after->'production'->'nfl'->'media_verification' is distinct from v_before->'production'->'nfl'->'media_verification'
    or v_after->'production'->'nfl'->>'ready_at' is null
    or v_after->'production'->'cfb' is distinct from v_before->'production'->'cfb'
    or v_after->'choices'->'cfb' is distinct from v_before->'choices'->'cfb'
    or v_after->'proposals'->'cfb' is distinct from v_before->'proposals'->'cfb'
    or v_after->'cfb_spotlight' is distinct from v_before->'cfb_spotlight'
    or v_after->'cfb_game_of_week' is distinct from v_before->'cfb_game_of_week' then
    raise exception 'Corrected package lost readiness, original audit, Spotlight or CFB'; end if;
  v_replay:=public.correct_armed_nfl_gotw(v_date,v_new_options,'p-1','g-6',v_spot,v_new_game,v_correction,'284170760',repeat('b',40));
  if v_replay->'choices' is distinct from v_after->'choices'
    or v_replay->'production' is distinct from v_after->'production' then
    raise exception 'Correction replay changed original audit or readiness'; end if;
  v_failed:=false;
  begin
    perform public.ingest_football_weekly_editorial_handoff(v_date,'nfl',v_options,'p-1','g-1','284170760',repeat('e',40));
  exception when others then v_failed:=true; end;
  if not v_failed then raise exception 'Stale manifest reverted corrected matchup'; end if;
end
$test$;
rollback;
\echo 'GitHub OIDC Football editorial SQL ingress proof passed.'
