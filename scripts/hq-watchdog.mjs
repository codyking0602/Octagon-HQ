// Trusted main only. Read-only probes; recovery delegates to existing workflow owners.
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { run as probeDaily } from "./check-three-sport-daily-playability.mjs";
import { hostingWakes,hostingWake,hostingSizes,retentionHealth,dailyProof,HOUR,age,nbaExpectation,footballExpectation,footballInSeason,workflowHealth,recoveryDecision,footballHealth,cronHealth,EDITORIAL_TASKS,latestTaskDue,editorialReceiptHealth,retiredMaintenanceObservation,prepReady,renderProof,machineHeartbeat,watchdogIncidentAssignees,watchdogEvidence } from "./hq-watchdog-policy.mjs";
const ORIGIN="https://the.hq-app.workers.dev";
const SHA=/^[a-f0-9]{40}$/;
import {proof as weeklyProof} from "../ops/weekly/proof.mjs";
const WORKFLOWS={
  weekly:"weekly-certification.yml",
  headers:"picks-header-retention.yml",artwork:"crowns-retention.yml",recovery:"hq-recovery.yml",
  watchdog:"hq-operational-watchdog.yml",render:"verify-pin-auth-live.yml", ufc:"refresh-mma-mania-ufc-poster.yml",
  nba:"nba-weekly-spotlights.yml", football:"football-editorial-recovery.yml",
  daily:"monitor-three-sport-daily-playability.yml", rank:"sync-whats-new-rankings.yml",
  frontend:"deploy-cloudflare.yml", backend:"deploy-supabase.yml",
  notifications:"verify-live-notification-flow.yml",
};
const RECOVERY=new Set(["nba","football","daily","rank","render","ufc"]);
const CRON=["octagon-hq-football-editorial-publish","octagon-hq-football-editorial-verify-assets","octagon-hq-pick-monitoring"];
const SQL = "select jsonb_build_object("+
 "'capacity',jsonb_build_object('database',pg_database_size(current_database()),'storage',(select sum((metadata->>'size')::bigint) from storage.objects)),"+
 "'football',public.live_football_weekly_editorial_at(now()),"+
 "'packages',(select coalesce(jsonb_agg(jsonb_build_object('week_of',week_of,'proposals',proposals,'choices',choices,'production',production)),'[]'::jsonb) from public.football_weekly_content_packages where week_of >= (now() at time zone 'America/Chicago')::date-8),"+
 "'cron',(select coalesce(jsonb_agg(jsonb_build_object('name',j.jobname,'active',j.active,'last',r.status,'ended',r.end_time)),'[]'::jsonb) from cron.job j left join lateral (select status,end_time from cron.job_run_details where jobid=j.jobid order by runid desc limit 1) r on true where j.jobname in ('octagon-hq-football-editorial-publish','octagon-hq-football-editorial-verify-assets','octagon-hq-pick-monitoring')),"+
 `'retention',(select jsonb_build_object(
   'configured',j.active and j.username='postgres' and j.schedule='17 8 * * *'
     and j.command='set statement_timeout = ''15s''; set lock_timeout = ''2s''; select hq_cron_2759.prune_completed_history(false);',
   'last',r.status,'started',r.start_time,'ended',r.end_time,
   'protected',(select count(*) from cron.job_run_details where runid<=151505),
   'parts',(select count(*) from hq_cron_2759.chunks),
   'journal',(select count(*) from hq_cron_2759.journal))
   from cron.job j left join lateral (select status,start_time,end_time from cron.job_run_details
     where jobid=j.jobid order by runid desc limit 1) r on true
   where j.jobname='octagon-hq-cron-retention'),`+
 "'ranking',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select source_sha,count(*) as count,max(synced_at) as synced_at from private.ranking_whats_new_snapshot group by source_sha)x),"+
 "'picks',(select jsonb_build_object('status',status,'reason',decision_reason,'at',completed_at) from public.pick_monitoring_runs where trigger_kind='scheduled' order by created_at desc limit 1),"+
 "'ufc',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select event_name,status,starts_at,verified_at,true as selected,payload->'sections_confirmed' as sections,jsonb_array_length(payload->'bouts') as bouts from public.ufc_pick_prep_packages where payload->>'coverage'='selected' and not exists(select from public.pick_events e where e.event_id=ufc_pick_prep_packages.event_id) and starts_at between now() and now()+interval '7 days' order by starts_at)x)) as health";
async function json(url,options={}) {
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw Error("HTTP "+response.status);
  return response.json();
}
// Only aggregate scheduling metadata. Never inspect or expose board questions.
const BAR_SQL = `with days as (
  select (now() at time zone 'America/Chicago')::date + i as day from generate_series(0,6) i
), candidates as (
  select public.get_daily_challenge_materialization_request(sport, (day+time '12:00') at time zone 'America/Chicago') as slot
  from days cross join unnest(array['ufc','football','nba']) sport
  where sport<>'nba' or day between date '2026-11-01' and date '2027-04-11'
), trivia as (
  select slot->>'content_day' as content_day,exists(select 1 from private.premier_weekly_seals
  where version=slot->>'schedule_version') sealed from candidates where slot->>'expected_game'='bar_trivia'
)
select jsonb_build_object('days',count(*),'sealed',count(*) filter(where sealed),
  'unsealed',count(*) filter(where not sealed),'latest',max(content_day) filter(where not sealed),
  'unknown',count(*) filter(where not sealed and content_day is null)) health from trivia`;
async function database(query=SQL) {
  const ref=process.env.SUPABASE_PROJECT_ID;
  const token=process.env.SUPABASE_ACCESS_TOKEN;
  if(!/^[a-z0-9]{20}$/.test(ref??"")||!token) throw Error("Management credentials unavailable");
  // Existing privileged management query role is needed for fixed private SELECT.
  // Never run data-derived SQL, writes, or return user-level data.
  const result=await json("https://api.supabase.com/v1/projects/"+ref+"/database/query",{
    method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({query,read_only:false})
  });
  const rows=Array.isArray(result)?result:result?.result??result?.rows;
  if(!Array.isArray(rows)||rows.length!==1||!rows[0].health) throw Error("Invalid database health response");
  return rows[0].health;
}
const safe=s=>String(s??"").replace(/[\r\n]/g," ").slice(0,240);
export async function runWatchdog({github,context,core,now=new Date()}) {
  const repo={owner:context.repo.owner,repo:context.repo.repo};
  const url=context.serverUrl+"/"+repo.owner+"/"+repo.repo+"/actions/runs/"+context.runId;
  const results=new Map();
  const runs=new Map();
  const dispatched=new Set();
  const report=(id,status,detail)=>results.set(id,{id,status,detail:safe(detail)});
  async function history(key) {
    if(!runs.has(key)){
      const {data}=await github.rest.actions.listWorkflowRuns({...repo,workflow_id:WORKFLOWS[key],branch:"main",per_page:100});
      runs.set(key,data.workflow_runs);
    }
    return runs.get(key);
  }
  async function recover(id,key,detail) {
    if(!RECOVERY.has(key)) throw Error("Recovery target not allowed");
    try{
      if(dispatched.has(key)){report(id,"recovering",detail+"; shared recovery already requested");return;}
      // Query explicit dispatch history independently so a busy scheduled
      // workflow cannot bury its retry budget in the first page.
      const dispatches=await github.paginate(github.rest.actions.listWorkflowRuns,{
        ...repo,workflow_id:WORKFLOWS[key],branch:"main",event:"workflow_dispatch",
        created:">="+new Date(now.getTime()-24*HOUR).toISOString(),per_page:100});
      const recent=await history(key);
      // A successful pre-deployment browser run proves a different release.
      // Keep all active jobs, failures and the rolling dispatch budget.
      const candidates=key==="render" ? recent.filter(r=>r.conclusion!=="success"||r.event==="workflow_dispatch") : recent;
      const decision=recoveryDecision(candidates,now,{dispatches});
      if(decision==="dispatch"){
        await github.rest.actions.createWorkflowDispatch({...repo,workflow_id:WORKFLOWS[key],ref:"main"});
        dispatched.add(key);
        report(id,"recovering",detail+"; requested existing "+key+" workflow");
      } else if(decision==="pending"||decision==="cooldown"){
        // A completed attempt has not restored the observed outcome.
        // Cooldown limits writes, never alerts. In-flight work is separate.
        if(decision==="cooldown") report(id,"incident",detail+"; recovery cooling down, outcome still failed");
        else report(id,"recovering",detail+"; active run");
      } else report(id,"incident",detail+"; recovery "+decision);
    }catch(e){report(id,"incident",detail+"; recovery request unavailable: "+safe(e.message));}
  }
  try{
    const previous=(await history("watchdog")).find(r=>r.id!==context.runId &&
      r.status==="completed" && ["success","failure"].includes(r.conclusion));
    const artifacts=previous ?
      (await github.rest.actions.listWorkflowRunArtifacts({...repo,run_id:previous.id})).data.artifacts : [];
    if(machineHeartbeat(previous,artifacts,now))
      report("watchdog-heartbeat","healthy","Prior observation artifact read back from "+previous.id);
    else report("watchdog-heartbeat","incident","No completed machine observation in prior two hours");
  } catch { report("watchdog-heartbeat","incident","Cannot verify prior machine evidence"); }
  let liveSha=null,mainSha=null;
  try{
    const {data}=await github.rest.repos.getBranch({...repo,branch:"main"});
    mainSha=data.commit.sha;
    const marker=await json(ORIGIN+"/deployment.json?watchdog="+now.getTime(),{headers:{"Cache-Control":"no-cache"}});
    liveSha=marker.sha;
    if(!SHA.test(liveSha??"")||!SHA.test(mainSha??"")) throw Error("Missing exact deployment identity");
    const comparison=await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:liveSha+"..."+mainSha});
    if(!["ahead","identical"].includes(comparison.data.status)||comparison.data.merge_base_commit.sha!==liveSha)
      throw Error("Live source is not an ancestor of current main");
    // Main can legitimately be ahead after workflow/docs-only commits.
    // Only investigate stale/failed actual deployments, not raw SHA inequality.
    const front=await history("frontend");
    const latest=front.find(r=>["push","workflow_dispatch"].includes(r.event));
    if(latest?.head_sha===mainSha&&latest.status==="completed"&&latest.conclusion==="success"&&liveSha!==mainSha)
      report("frontend","incident","Successful current-main deployment does not match live marker");
    else if(latest?.status==="completed"&&latest.conclusion!=="success"&&age(latest.created_at,now)<24*HOUR&&liveSha!==latest.head_sha)
      report("frontend","incident","Latest frontend deployment failed; exact release requires review: "+latest.html_url);
    else report("frontend","healthy","Live source "+liveSha.slice(0,8)+" is on main");
    const back=await history("backend");
    const last=back[0];
    if(!last) report("backend-release","incident","Backend release history unavailable");
    else if(last.status!=="completed"&&age(last.created_at,now)<HOUR) report("backend-release","recovering","Existing backend release pending");
    else if(last.conclusion!=="success") report("backend-release","incident","Latest backend deployment not green: "+last.html_url);
    else report("backend-release","healthy","Latest backend release green");
  }catch(e){report("frontend","incident","Live deployment check unavailable: "+safe(e.message));}
  try{
    const expected=nbaExpectation(now);
    if(!expected) report("nba-weekly","not-due","Outside guaranteed regular-season release window or Monday grace");
    else {
      const live=await json(ORIGIN+"/nba-weekly/active.json?watchdog="+now.getTime(),{headers:{"Cache-Control":"no-cache"}});
      const checkedOut=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
      const source=JSON.parse(readFileSync("public/nba-weekly/active.json","utf8"));
      if(mainSha!==checkedOut) report("nba-weekly","unknown","Main advanced during probe; next run verifies fresh source");
      else if(live.weekEnd===expected&&source.weekEnd===expected&&isDeepStrictEqual(live,source)&&live.player?.highlightSourceChannelId==="UCWJ2lWNubArHWmf3FIHbfcQ"&&live.player?.highlightUrl&&live.team?.standingsAsOf)
      {
        const digest=createHash("sha256").update(JSON.stringify(source)).digest("hex");
        const last=(await history("render")).find(r=>["push","workflow_dispatch"].includes(r.event)&&!["skipped","cancelled"].includes(r.conclusion));
        const artifacts=last?.conclusion==="success" ?
          (await github.rest.actions.listWorkflowRunArtifacts({...repo,run_id:last.id})).data.artifacts : [];
        if(renderProof(last,artifacts,liveSha,digest))
          report("nba-weekly","healthy","Live player/team week "+expected+" and signed-in mobile proof "+last.id);
        else await recover("nba-weekly","render","Mobile render proof missing for live week "+expected);
      } else {
        await recover("nba-weekly","nba","NBA package overdue or differs from main for "+expected);
        // Overdue is a real incident even if a publisher is queued.
        const repair=results.get("nba-weekly");
        if(repair.status!=="incident") report("nba-weekly","incident",repair.detail);
      }
    }
  }catch(e){report("nba-weekly","incident","NBA publication probe unavailable: "+safe(e.message));}
  try{
    const db=await database();
    report("database","healthy","Canonical operational query reachable");
    for(const name of CRON){
      const id="scheduler-"+name;
      if(cronHealth(db.cron?.find(x=>x.name===name),now)) report(id,"healthy","Recent successful scheduler wake");
      else report(id,"incident","Missing, disabled, or stale scheduler: "+name);
    }
    report("hosting-capacity",...hostingSizes(db.capacity));
    const retention=retentionHealth(db.retention,now);
    report("scheduler-retention",retention,retention==="healthy"
      ?"UTC retention succeeded "+db.retention.ended+"; protected 73349, archive/journal 1564 each"
      :retention==="recovering"?"Within retention start window":"Check retention configuration, latest UTC run and protected counts");
    const week=footballExpectation(now);
    for(const sport of ["cfb","nfl"]){
      const id="football-"+sport;
      if(!week||!footballInSeason(sport,now)){report(id,"not-due","Outside editorial release window");continue;}
      const pkg=db.packages?.find(p=>p.week_of===week);
      const live=db.football?.[sport];
      const state=footballHealth(sport,week,live,pkg);
      if(state==="verify-photo"){
        try{
          const photo=await fetch(ORIGIN+live.spotlight.photo_asset_path,{signal:AbortSignal.timeout(15000),headers:{"Cache-Control":"no-cache"}});
          const bytes=new Uint8Array(await photo.arrayBuffer());
          const text=new TextDecoder();
          if(!photo.ok||!photo.headers.get("content-type")?.includes("image/webp")||bytes.length<400||text.decode(bytes.slice(0,4))!=="RIFF"||text.decode(bytes.slice(8,12))!=="WEBP") throw Error("Invalid live portrait");
          report(id,"healthy","Live week "+week+" and publication receipt + portrait verified");
        }catch(e){await recover(id,"football","Live portrait unavailable for "+week);}
      }else if(state==="owner-choice") report(id,"incident","Owner selection required for "+week+"; no automatic choice");
      else if(state==="missing-shortlist"||state==="missing-preparation") report(id,"incident",state+" for "+week+"; existing editorial owner must finish");
      else await recover(id,"football",state+" for "+week);
    }
    if(liveSha&&db.ranking?.length&&db.ranking.every(x=>x.source_sha===liveSha)) report("rankings","healthy","Canonical ranking snapshot matches live source");
    else if(liveSha) await recover("rankings","rank","Canonical ranking snapshot does not match live source");
    else report("rankings","unknown","Live source unavailable; ranking sync cannot be verified");
    const p=db.picks;
    if(p&&age(p.at,now)>=0&&age(p.at,now)<2.5*HOUR&&["completed","skipped"].includes(p.status))
      report("picks","healthy","Recent Picks monitoring decision; coverage/settlement still owned by sport monitors");
    else report("picks","incident","Picks monitoring failed or has no recent decision");
    // No future selected event is a legitimate state. Missing verification is
    // actionable only for an already-selected package within the fight window.
    const due=(db.ufc??[]).filter(p=>Date.parse(p.starts_at)-now.getTime()<=48*HOUR);
    if(due.some(p=>!prepReady(p,now))) report("ufc-prep","incident","Selected UFC package within 48 hours lacks verified preparation");
    else report("ufc-prep",due.length?"healthy":"not-due",due.length?"Near-term selected prep has verification receipt":"No selected package within 48 hours");
  }catch(e){report("database","incident","Canonical database health unavailable: "+safe(e.message));}
  try{
    const state=await dailyProof(await history("daily"),now,probeDaily);
    if(state==="healthy") report("daily","healthy","Recent independent three-sport playability proof");
    else if(state==="direct") report("daily","healthy","Delayed schedule; current three-sport SQL and Edge probe passed in watchdog");
    else if(state==="pending") report("daily","recovering","Existing playability check pending");
    else await recover("daily","daily","Missing recent successful three-sport playability check");
  }catch(e){report("daily","incident","Daily monitoring evidence unavailable");}
  try{
    const list=(await history("notifications")).filter(r=>r.event!=="pull_request");
    const latest=list[0];
    if(latest?.status==="completed"&&latest.conclusion==="success") report("notifications","healthy","Latest end-to-end notification proof green (not every recipient)");
    else if(latest?.status!=="completed"&&latest&&age(latest.created_at,now)<HOUR) report("notifications","recovering","Notification proof pending");
    else report("notifications","incident","Latest notification proof missing or failed; review exact proof");
  }catch(e){report("notifications","incident","Notification proof history unavailable");}
  // Ranking scan and card/media checks are produced by the existing UFC
  // owner. Never substitute a green poster job for either machine artifact.
  try {
    const run=(await history("ufc")).find(r=>["push","schedule","workflow_dispatch"].includes(r.event)&&!["skipped","cancelled"].includes(r.conclusion));
    if(run?.status==="completed" && run.conclusion==="success" && age(run.created_at,now)<26*HOUR) {
      const {data}=await github.rest.actions.listWorkflowRunArtifacts({...repo,run_id:run.id});
      const names=new Set(data.artifacts.filter(a=>!a.expired&&a.size_in_bytes>0).map(a=>a.name));
      if(["ufc-ranking-machine-evidence","ufc-prep-evidence"].every(n=>names.has(n+"-"+run.id+"-"+run.run_attempt)))
        report("ufc-machine","healthy","Card/media and ranking proofs: "+run.id);
      else await recover("ufc-machine","ufc","Missing card or ranking evidence");
    } else await recover("ufc-machine","ufc","Missing, failed or stale UFC machine run");
  } catch { report("ufc-machine","incident","UFC proof lookup failed"); }
  // Calendar bindings, unlike an editorial receipt, are independently
  // observable. An unsealed eligible window still requires actual research.
  try {
    const bar=await database(BAR_SQL);
    const due=latestTaskDue("bar-trivia",now);
    if(bar.unknown>0) report("trivia-calendar","incident","Unknown unsealed trivia content day");
    else if(bar.unsealed>0&&bar.latest>=due)
      report("trivia-calendar","healthy","Upcoming eligible trivia slot; editorial receipt required separately");
    else report("trivia-calendar","not-due","No eligible content day in next seven days; "+bar.days+" trivia days, "+bar.sealed+" sealed, latest unsealed "+(bar.latest??"none"));
  } catch { report("trivia-calendar","incident","Materialization calendar preflight failed"); }
  // The separate non-production branch records execution attempts from the
  // existing ChatGPT tasks. No new scheduled task or approval authority.
  for(const task of Object.keys(EDITORIAL_TASKS)){
    const id="editorial-"+task;
    const due=latestTaskDue(task,now);
    if(!due){report(id,"not-due","First scheduled run not yet due");continue;}
    try{
      const {data}=await github.rest.repos.getContent({...repo,ref:"ops/hq-editorial-receipts",path:".hq-watchdog/"+task+".json"});
      if(Array.isArray(data)||data.type!=="file"||data.encoding!=="base64")throw Error("Invalid receipt");
      const receipt=JSON.parse(Buffer.from(data.content,"base64").toString("utf8"));
      const state=editorialReceiptHealth(task,due,receipt,now);
      if(state==="recorded")report(id,"healthy","Execution receipt "+due+" ("+receipt.outcome+"); publication checked separately");
      else if(state==="manual-recovery")report(id,"incident","Manual editorial recovery recorded for "+receipt.scheduled_date+"; scheduled execution not verified; publication checked separately");
      else if(state==="pending")report(id,"recovering","Recorded editorial work still pending for "+due);
      else if(state==="overdue"&&task==="bar-trivia"&&Number.isInteger(receipt.pr_number)&&receipt.pr_number>0&&liveSha){
        // Only the task's existing PR, not an arbitrary rerun or merge.
        const {data:pr}=await github.rest.pulls.get({...repo,pull_number:receipt.pr_number});
        if(pr.merged&&pr.base.ref==="main"&&pr.head.repo?.full_name===repo.owner+"/"+repo.repo&&SHA.test(pr.merge_commit_sha??"")){
          const diff=await github.paginate(github.rest.pulls.listFiles,{...repo,pull_number:receipt.pr_number,per_page:100});
          const paths=new Set(diff.map(x=>x.filename));
          const bank=paths.has("src/features/play/barTriviaCurrentEvents.ts")||paths.has("src/features/nba/nbaBarTriviaCurrentEvents.ts");
          const compare=await github.rest.repos.compareCommitsWithBasehead({...repo,basehead:pr.merge_commit_sha+"..."+liveSha});
          if(bank&&paths.has("docs/bar-trivia-autonomous-receipts.json")&&["ahead","identical"].includes(compare.data.status)&&compare.data.merge_base_commit.sha===pr.merge_commit_sha)
            report(id,"healthy","Recorded Bar Trivia PR merged and present in verified live source");
          else report(id,"incident","Recorded Bar Trivia PR #"+receipt.pr_number+" lacks verified live publication");
        }else report(id,"incident","Recorded Bar Trivia PR #"+receipt.pr_number+" still unresolved");
      }else report(id,"incident","Editorial execution "+state+" for "+due+"; inspect existing task and durable receipts");
    }catch(e){report(id,"incident","Editorial execution receipt unavailable for "+due+"; inspect existing task");}
  }
  for(const [key,config] of Object.entries(hostingWakes)){
    const id="hosting-"+key;
    try{
      const list=await github.rest.actions.listWorkflowRuns({...repo,workflow_id:WORKFLOWS[key],branch:"main",event:"schedule",per_page:7});
      const proof=hostingWake(key,list.data.workflow_runs,now);
      if(proof.status==="healthy"){
        const run_id=proof.run.id;
        const jobs=(await github.rest.actions.listJobsForWorkflowRun({...repo,run_id})).data.jobs;
        if(!jobs.some(j=>j.name===config.job && j.conclusion==="success"))throw Error("Missing completed scheduled job");
        if(key==="recovery"){
          const {data}=await github.rest.actions.listWorkflowRunArtifacts({...repo,run_id});
          if(!data.artifacts.some(a=>a.name==="hq-recovery-v1" && !a.expired && a.size_in_bytes>0))throw Error("Missing encrypted restore artifact");
        }
      }
      report(id,proof.status,proof.detail);
    }catch(e){report(id,"incident","Inspect scheduled proof for "+WORKFLOWS[key]+" "+safe(e.message));}
  }
  try{
    const weekly=(await history("weekly")).filter(r=>["push","schedule","workflow_dispatch"].includes(r.event)
      &&r.head_repository?.full_name===context.payload.repository.full_name);
    const run=weekly[0];
    const artifacts=run?.conclusion==="success"?
      (await github.rest.actions.listWorkflowRunArtifacts({...repo,run_id:run.id})).data.artifacts:[];
    const observation=weeklyProof(weekly,artifacts,now);
    if(observation.status==="healthy"){
      const comments=await github.paginate(github.rest.issues.listComments,{...repo,issue_number:2877,per_page:100});
      const header=comments.find(c=>c.user.login==="github-actions[bot]"&&c.body.startsWith("<!-- weekly-coverage:v1 -->"))?.body.split("\n")[1];
      if(!header?.startsWith("<!-- "+run.id+" "))throw Error("Missing matching coverage report");
      const detail=header.slice(5,-4);
      const low=/urgent|replenish/.test(detail);
      report("weekly-reserve",low?"incident":"healthy",detail+(low?
        ". Work: follow ops/weekly/README.md and #2877, reuse v54 and certify listed shortages. No autonomous release.":" · #2877"));
    }
    report("weekly-certification",observation.status,observation.detail);
  }catch{report("weekly-certification","incident","Weekly execution evidence unavailable. Check Weekly certification and #2877.");}
  // Owner retired scheduled AI engineering on Dec 29. Preserve the old receipt
  // as history; editorial and actual service checks remain independent.
  const retired=retiredMaintenanceObservation();
  report(retired.id,retired.status,retired.detail);
  // Existing domain incidents close only after positive health evidence.
  const issues=await github.paginate(github.rest.issues.listForRepo,{...repo,state:"open",per_page:100});
  if(now>=new Date("2027-01-12T10:00Z") && now<new Date("2027-01-13T10:00Z")){
    const title="HQ hosting review — January 12, 2027";
    const recent=await github.rest.issues.listForRepo({...repo,state:"all",since:"2027-01-12T10:00:00Z",per_page:100});
    if(!recent.data.some(i=>i.title===title))await github.rest.issues.create({...repo,title,
      body:"Review #2759 and #2856 before Jan 19. Verify seven days of post-launch provider meters including backup traffic, key custody, isolated recovery, legacy dependencies, scheduled proofs and Cloudflare usage. See docs/hq-operational-watchdog.md. No automatic downgrade."});
  }
  const incidents=[...results.values()].filter(x=>x.status==="incident");
  for(const result of results.values()){
    const title="HQ Watchdog: "+result.id;
    const existing=issues.find(i=>!i.pull_request&&i.title===title);
    const body="<!-- hq-watchdog:"+result.id+" -->\n"+result.detail+"\n\nEvidence: "+url+"\n\nNo owner approval, content, picks, scores or code was changed by this check.";
    if(result.status==="incident"){
      if(!existing) await github.rest.issues.create({...repo,title,body,assignees:watchdogIncidentAssignees(result.id)});
    }else if(result.status==="healthy"&&existing) await github.rest.issues.update({...repo,issue_number:existing.number,state:"closed",state_reason:"completed"});
  }
  const evidence=watchdogEvidence({results:[...results.values()],now,runId:context.runId,mainSha,liveSha});
  // A missing artifact is a missing completed machine observation; never write
  // to the independent editorial/maintenance receipt branch.
  writeFileSync("hq-watchdog-machine-evidence.json",JSON.stringify(evidence,null,2)+"\n");
  core.info(JSON.stringify([...results.values()]));
  core.info(JSON.stringify({service_health:evidence.service_health,editorial_evidence:evidence.editorial_evidence,maintenance_agent_evidence:evidence.maintenance_agent_evidence}));
  await core.summary.addHeading("HQ watchdog").addTable([[{data:"Domain",header:true},{data:"Status",header:true},{data:"Evidence",header:true}],...[...results.values()].map(r=>[r.id,r.status,r.detail])]).write();
  const incomplete=[...results.values()].filter(r=>!["healthy","not-due"].includes(r.status));
  if(incomplete.length) core.setFailed(incidents.length+" incidents; "+incomplete.length+" checks not verified including active recoveries");
  return [...results.values()];
}
