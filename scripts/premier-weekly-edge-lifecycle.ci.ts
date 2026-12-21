// @vitest-environment node
import {execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {expect,it} from 'vitest';
import {anchor,makeFixtures,nativeFixtureResult,week,type Fixture,type Action} from './premier-weekly-edge-fixtures';

const enabled=process.env.RUN_PREMIER_EDGE_CI==='1';
const db=process.env.DB_URL??'', api=process.env.LOCAL_SUPABASE_URL??'';
const anon=process.env.LOCAL_SUPABASE_ANON_KEY??'',service=process.env.LOCAL_SUPABASE_SERVICE_KEY??'';
function assertIsolated(){
 const p=new URL(db);
 if(!['127.0.0.1','localhost'].includes(p.hostname)||p.port!=='54322'||p.pathname!=='/postgres'||
 api!=='http://127.0.0.1:54321'||!anon||!service)throw Error('Refusing to run outside disposable local Supabase');
}
const literal=(s:string)=>"'"+s.replaceAll("'","''")+"'";
const json=(x:unknown)=>literal(JSON.stringify(x))+'::jsonb';
function sql(input:string){
 return execFileSync('psql',[db,'-X','-A','-t','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',maxBuffer:8*1024*1024}).trim();
}
function setClock(day:string){
 if(day!=='2027-01-03'&&!Array.from({length:24},(_,i)=>week(i)).includes(day))throw Error('Only explicit isolated CI fixture days are permitted');
 sql(`create or replace function private.daily_challenge_central_day(p_at timestamptz default now())
 returns date language sql stable set search_path='' as $clock$
 select case when p_at=now() then date '${day}' else (p_at at time zone 'America/Chicago')::date end
 $clock$;`);
}
const privateKeys=new Set(['private_setup_evidence','private_grading_evidence','submission_state','grading_evidence_snapshot','submission_evidence','correct_choices','releaseNonce','premier_wavelength_pool']);
function noPrivate(value:unknown){
 if(value&&typeof value==='object')for(const [key,v] of Object.entries(value)){
  expect(privateKeys.has(key),key).toBe(false); noPrivate(v);
 }
}
const options={auth:{autoRefreshToken:false,persistSession:false}};
it.skipIf(!enabled)('all eight Premier games use genuine member JWT, Edge publication, resume, settlement and immutable replay on isolated Supabase',async()=>{
 assertIsolated();
 // Capturing/replacing this helper is confined to the isolated CI DB. All
 // publication and mutation guards remain enabled; no deployed source changes.
 const originalClock=sql("select pg_get_functiondef('private.daily_challenge_central_day(timestamptz)'::regprocedure);");
 const fixtures=makeFixtures();
 const admin=createClient(api,service,options);
 async function signIn(profile:boolean){
  const suffix=randomUUID().slice(0,8);
  const email='premier-ci-'+suffix+'@example.test',password=randomUUID()+randomUUID();
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(created.error||!created.data.user)throw Error('Isolated auth user creation failed');
  const id=created.data.user.id;
  if(profile){
   const p=await admin.rpc('register_unclaimed_pin_profile',{p_profile_id:id,p_display_name:'PREMIER CI '+suffix,p_initials:'CI'});
   if(p.error)throw Error('Isolated fixture profile registration failed: '+p.error.code);
  }else expect(sql('select count(*) from public.profiles where id='+literal(id)+'::uuid;')).toBe('0');
  const user=createClient(api,anon,options);
  const logged=await user.auth.signInWithPassword({email,password});
  if(logged.error||!logged.data.session)throw Error('Isolated real password sign-in failed');
  return {id,user,token:logged.data.session.access_token};
 }
 try{
  setClock('2027-01-03');
  for(const sport of ['ufc','football','nba']){
   const group=fixtures.filter(f=>f.sport===sport),version=group[0]!.version;
   const rows=group.map(f=>{const b=f.board;return '('+[literal(version),f.slot,literal(f.league),literal(f.game),literal(b.setupKey),literal(b.contentVersion),literal(b.scoringVersion),json(b.publicSetup),json(b.revealSetup),json(b.privateSetupEvidence),json(b.privateGradingEvidence)].join(',')+')';});
   const digest=createHash('sha256').update(JSON.stringify(group.map(f=>f.board))).digest('hex');
   sql(`begin; select set_config('request.jwt.claim.role','service_role',true);
   insert into private.premier_weekly_releases(version,sport,anchor_monday,certification_sha256) values (${literal(version)},${literal(sport)},${literal(anchor)},${literal(digest)});
   insert into private.premier_weekly_boards(version,slot,league,game_type,setup_key,content_version,scoring_version,public_setup,reveal_setup,private_setup_evidence,private_grading_evidence) values ${rows.join(',')};
   insert into private.premier_weekly_seals(version) values (${literal(version)});
   select private.install_sealed_premier_weekly_schedule(${literal(version)},${literal(digest)});commit;`);
  }
  console.info('Premier CI: all three sealed synthetic schedules installed');
  const member=await signIn(true),other=await signIn(true),outsider=await signIn(false);
  console.info('Premier CI: three disposable users signed in');
  async function edge(body:Record<string,unknown>,jwt?:string){
   const response=await fetch(api+'/functions/v1/daily-challenge-runtime',{method:'POST',headers:{'content-type':'application/json',apikey:anon,...(jwt?{authorization:'Bearer '+jwt}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
   const raw=await response.text();
   let data;
   try{data=JSON.parse(raw);}catch{
    // A proxy/worker boot failure is not an authorization response. Fail
    // closed with the exact mode, sport and action step (no JWT or answer).
    throw Error('Non-JSON Edge response: HTTP '+response.status+' '+String(body.sport)+' '+String(body.mode)+' '+String(body.client_action_id??'')+'; body prefix '+raw.slice(0,160));
   }
   return {status:response.status,data};
  }
  function ok(r:Awaited<ReturnType<typeof edge>>,label:string){
   if(r.status!==200)throw Error(label+' HTTP '+r.status+' '+String(r.data?.code??''));
   noPrivate(r.data);return r.data;
  }
  const first=fixtures[0]!;
  setClock(anchor);
  expect((await edge({mode:'get-today',sport:first.sport})).status).toBe(401);
  console.info('Premier CI: unauthenticated route denied');
  const selected=fixtures.filter(f=>[0,1,2,3,4,6,8,10].includes(f.slot)||f.sport==='football'&&[12,13,14,15].includes(f.slot));
  // Same simulated calendar across the three tracks; test every distinct game
  // plus CFB variants of all four league-specific games. No future user data.
  async function play(f:Fixture){
   const name=f.sport+'/'+f.league+'/'+f.game;
   const get=async(jwt=member.token)=>ok(await edge({mode:'get-today',sport:f.sport},jwt),name+' load');
   console.info('Premier CI: begin '+name);
   let p=await get();const id=p.id;
   if(f.slot===0){
    const denied=await edge({mode:'get-today',sport:f.sport},outsider.token);
    expect(denied.status,name+' unregistered member denied').toBe(400);
    expect(denied.data?.public_setup).toBeUndefined();
   }
   expect(p.central_day,name).toBe(f.day);expect(p.schedule_version,name).toBe(f.version);
   expect(p.game_type,name).toBe(f.game);expect(p.fallback_reason,name).toBeNull();
   expect(p.reveal_setup,name).toBeNull();expect(p.progress_revision,name).toBe(0);
   expect(JSON.stringify([p.public_setup,p.public_state]),name+' initial answer secrecy').not.toMatch(/"(?:correctChoiceId|correct_choice_id|hidden_subject_id|leader_value|leader_id|target|rating|accepted_answers)"\s*:/);
   const otherStart=await get(other.token);expect(otherStart.id).toBe(id);expect(otherStart.progress_revision).toBe(0);
   const rpc=await member.user.rpc('get_daily_challenge_runtime_context',{p_daily_challenge_id:id,p_profile_id:other.id});
   expect(rpc.error,name+' private context access').not.toBeNull();
   const rejected=await edge({mode:'advance',sport:f.sport,game_type:f.game,daily_challenge_id:id,revision:999,action:f.actions[0]},member.token);
   expect(rejected.status,name+' stale').toBe(409);
   const advance=async(action:Action,index:number)=>{
    const request={mode:'advance',sport:f.sport,game_type:f.game,daily_challenge_id:id,revision:p.progress_revision,client_action_id:'ci-'+f.sport+'-'+f.slot+'-'+index,action};
    const r=ok(await edge(request,member.token),name+' action '+index);
    if(index===0){
     const repeat=ok(await edge(request,member.token),name+' retry');
     expect(repeat.progress_revision,name+' idempotent retry').toBe(r.progress_revision);
     const restarted=await get();expect(restarted.id).toBe(id);expect(restarted.progress_revision).toBe(r.progress_revision);
     expect((await get(other.token)).progress_revision,name+' independent member').toBe(0);
    }
    return r;
   };
   for(const [i,a] of f.actions.entries())p=await advance(a,i);
   p=await get();expect(p.official_attempt,name+' official result').not.toBeNull();
   const ctx=await admin.rpc('get_daily_challenge_runtime_context',{p_daily_challenge_id:id,p_profile_id:member.id});
   if(ctx.error)throw Error(name+' test-only context verification failed');
   const saved=ctx.data.official_attempt,submission=ctx.data.submission_state?.final_submission;
   expect(Number(saved.normalized_score),name+' SQL/native score agreement').toBe(nativeFixtureResult(f));
   expect(submission,name+' canonical final evidence').toBeTruthy();
   const replay=await member.user.rpc('submit_my_daily_challenge_attempt',{p_daily_challenge_id:id,p_submission:submission});
   if(replay.error)throw Error(name+' member replay failed '+replay.error.code);
   expect(replay.data.attempt_kind).toBe('replay');
   expect(Number(replay.data.official_normalized_score)).toBe(Number(saved.normalized_score));
   const history=await member.user.rpc('list_my_daily_challenge_history',{p_sport:f.sport});
   if(history.error)throw Error(name+' member history failed '+history.error.code);
   expect(history.data.some((h:{day:string;schedule_version:string;normalized_score:number})=>h.day===f.day&&h.schedule_version===f.version&&Number(h.normalized_score)===Number(saved.normalized_score))).toBe(true);
   const leaderboard=await member.user.rpc('get_daily_challenge_leaderboard',{p_day:f.day,p_schedule_version:f.version,p_sport:f.sport});
   if(leaderboard.error)throw Error(name+' member leaderboard failed');
   expect(leaderboard.data.entries.filter((e:{profile_id:string;normalized_score:number})=>e.profile_id===member.id&&Number(e.normalized_score)===Number(saved.normalized_score))).toHaveLength(1);
   const blocked=await edge({mode:'advance',sport:f.sport,game_type:f.game,daily_challenge_id:id,revision:p.progress_revision,action:f.actions[0]},member.token);
   expect(blocked.status).toBe(409);
   console.info('Premier isolated JWT lifecycle passed: '+name);
  }
  for(const slot of [...new Set(selected.map(x=>x.slot))].sort((a,b)=>a-b)){
   // The disposable CLI worker accumulates CPU usage across hundreds of
   // synthetic requests; rotate it at fixture boundaries, never during a
   // user's session or in production. A failed gameplay request still fails.
   if(slot===6||slot===12){
    execFileSync('docker',['restart','supabase_edge_runtime_octagon-hq'],{encoding:'utf8',timeout:60000});
    let ready=false;
    for(let attempt=0;attempt<60;attempt++){
     try{
      const response=await edge({mode:'deployment-info'});
      if(response.status===200&&response.data.deployment_sha==='daily-challenge-runtime-v1'){ready=true;break;}
     }catch{/* wait for local worker readiness only */}
     await new Promise(resolve=>setTimeout(resolve,1000));
    }
    expect(ready,'disposable Edge worker restarted and ready').toBe(true);
   }
   setClock(week(slot));
   // Serialize all tracks to avoid concurrent cold-start memory pressure in
   // the shared local Edge worker. Each request remains fully authenticated.
   for(const f of selected.filter(x=>x.slot===slot))await play(f);
  }
  expect(selected).toHaveLength(28);
 }catch(error){
  // Local CI worker logs give the cause of a raw gateway 500. Never collect
  // production data or credentials; this stack contains disposable users.
  try{console.error(execFileSync('sh',['-c','docker logs --tail 100 supabase_edge_runtime_octagon-hq 2>&1'],{encoding:'utf8',maxBuffer:1024*1024}));}catch{/* preserve primary failure */}
  throw error;
 }finally{sql(originalClock+';');}
}, 9*60*1000);
