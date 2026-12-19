// Trusted main only. Read-only probes; recovery delegates to existing workflow owners.
import {assessProviderQuota} from "./hq-watchdog-provider-quota.mjs";
import { probeAuthEdge, assessMemberPath } from "./hq-watchdog-auth-edge.mjs";
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { HOUR,age,nbaExpectation,footballExpectation,footballInSeason,workflowHealth,recoveryDecision,footballHealth,cronHealth,EDITORIAL_TASKS,latestTaskDue,editorialReceiptHealth,latestMaintenanceDue,maintenanceReceiptHealth,watchdogIncidentAssignees } from "./hq-watchdog-policy.mjs";
const ORIGIN="https://the.hq-app.workers.dev";
const SHA=/^[a-f0-9]{40}$/;
const WORKFLOWS={
  nba:"nba-weekly-spotlights.yml", football:"football-editorial-recovery.yml",
  daily:"monitor-three-sport-daily-playability.yml", rank:"sync-whats-new-rankings.yml",
  frontend:"deploy-cloudflare.yml", backend:"deploy-supabase.yml",
  notifications:"verify-live-notification-flow.yml",
};
const RECOVERY=new Set(["nba","football","daily","rank"]);
const CRON=["octagon-hq-football-editorial-publish","octagon-hq-football-editorial-verify-assets","octagon-hq-pick-monitoring"];
const SQL = "select jsonb_build_object("+
 "'football',public.live_football_weekly_editorial_at(now()),"+
 "'packages',(select coalesce(jsonb_agg(jsonb_build_object('week_of',week_of,'proposals',proposals,'choices',choices,'production',production)),'[]'::jsonb) from public.football_weekly_content_packages where week_of >= (now() at time zone 'America/Chicago')::date-8),"+
 "'cron',(select coalesce(jsonb_agg(jsonb_build_object('name',j.jobname,'active',j.active,'last',r.status,'ended',r.end_time)),'[]'::jsonb) from cron.job j left join lateral (select status,end_time from cron.job_run_details where jobid=j.jobid order by runid desc limit 1) r on true where j.jobname in ('octagon-hq-football-editorial-publish','octagon-hq-football-editorial-verify-assets','octagon-hq-pick-monitoring')),"+
 "'ranking',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select source_sha,count(*) as count,max(synced_at) as synced_at from private.ranking_whats_new_snapshot group by source_sha)x),"+
 "'picks',(select jsonb_build_object('status',status,'reason',decision_reason,'at',completed_at) from public.pick_monitoring_runs where trigger_kind='scheduled' order by created_at desc limit 1),"+
 "'ufc',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select event_name,status,starts_at,verified_at from public.ufc_pick_prep_packages where starts_at between now() and now()+interval '7 days' order by starts_at)x)) as health";
async function json(url,options={}) {
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw Error("HTTP "+response.status);
  return response.json();
}
async function database() {
  const ref=process.env.SUPABASE_PROJECT_ID;
  const token=process.env.SUPABASE_ACCESS_TOKEN;
  if(!/^[a-z0-9]{20}$/.test(ref??"")||!token) throw Error("Management credentials unavailable");
  // Existing privileged management query role is needed for fixed private SELECT.
  // Never run data-derived SQL, writes, or return user-level data.
  const result=await json("https://api.supabase.com/v1/projects/"+ref+"/database/query",{
    method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({query:SQL,read_only:false})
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
  const edge = await probeAuthEdge(process.env.SUPABASE_PROJECT_ID);
  report("public-auth-edge",edge.status,edge.detail);
  // The maintenance owner records observed org dashboard counters on the existing receipts branch.
  // Raw gateway logs cannot establish billable egress. Missing/stale evidence is actionable.
  try {
    const response = await github.rest.repos.getContent({...repo,ref:"ops/hq-editorial-receipts",path:".hq-watchdog/provider-usage.json"});
    const file=response.data;
    if(file.type!=="file" || file.encoding!=="base64") throw Error("Missing provider receipt");
    const snapshot=JSON.parse(Buffer.from(file.content,"base64").toString("utf8"));
    const quota=assessProviderQuota(snapshot,{now});
    const details=(quota.flags??[]).map(flag=>flag.key+" "+Math.round((flag.projected??flag.ratio)*100)+"% ("+flag.level+")");
    if (quota.missing?.length) details.unshift("Missing "+quota.missing.join(", "));
    report("provider-quota",quota.status==="healthy"?"healthy":"incident",[quota.detail,...details].join(", "));
  } catch {
    report("provider-quota","incident","Provider billing snapshot unavailable");
  }
  let memberReceipt;
  if (!edge.restricted) {
    try {
      const {data} = await github.rest.repos.getContent({...repo,ref:"ops/hq-editorial-receipts",path:".hq-watchdog/member-path.json"});
      if (data.type==="file" && data.encoding==="base64")
        memberReceipt=JSON.parse(Buffer.from(data.content,"base64").toString("utf8"));
    } catch { /* Missing evidence is reported after resolving the live deployment. */ }
  }
  async function history(key) {
    if(!runs.has(key)){
      const {data}=await github.rest.actions.listWorkflowRuns({...repo,workflow_id:WORKFLOWS[key],branch:"main",per_page:100});
      runs.set(key,data.workflow_runs);
    }
    return runs.get(key);
  }
  async function recover(id,key,detail) {
    if(edge.restricted || member.restricted){
      report(id,"incident",detail+"; repair dispatch held during confirmed HTTP 402 restriction");
      return;
    }
    if(!RECOVERY.has(key)) throw Error("Recovery target not allowed");
    try{
      if(dispatched.has(key)){report(id,"recovering",detail+"; shared recovery already requested");return;}
      // Query explicit dispatch history independently so a busy scheduled
      // workflow cannot bury its retry budget in the first page.
      const dispatches=await github.paginate(github.rest.actions.listWorkflowRuns,{
        ...repo,workflow_id:WORKFLOWS[key],branch:"main",event:"workflow_dispatch",
        created:">="+new Date(now.getTime()-24*HOUR).toISOString(),per_page:100});
      const decision=recoveryDecision(await history(key),now,{dispatches});
      if(decision==="dispatch"){
        await github.rest.actions.createWorkflowDispatch({...repo,workflow_id:WORKFLOWS[key],ref:"main"});
        dispatched.add(key);
        report(id,"recovering",detail+"; requested existing "+key+" workflow");
      } else if(decision==="pending"||decision==="cooldown"){
        // Recent successful run is NOT proof that an overdue outcome recovered.
        const recent=await history(key);
        const newest=recent[0];
        if(decision==="cooldown"&&newest?.status==="completed"&&newest.conclusion==="success")
          report(id,"incident",detail+"; latest recovery completed without fixing outcome");
        else report(id,"recovering",detail+"; "+decision);
      } else report(id,"incident",detail+"; recovery "+decision);
    }catch(e){report(id,"incident",detail+"; recovery request unavailable: "+safe(e.message));}
  }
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
  const member=edge.restricted ? edge : assessMemberPath(memberReceipt,now,liveSha);
  report("member-path",member.status,member.detail);
  try{
    const expected=nbaExpectation(now);
    if(!expected) report("nba-weekly","not-due","Outside guaranteed regular-season release window or Monday grace");
    else {
      const live=await json(ORIGIN+"/nba-weekly/active.json?watchdog="+now.getTime(),{headers:{"Cache-Control":"no-cache"}});
      const checkedOut=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
      const source=JSON.parse(readFileSync("public/nba-weekly/active.json","utf8"));
      if(mainSha!==checkedOut) report("nba-weekly","unknown","Main advanced during probe; next run verifies fresh source");
      else if(live.weekEnd===expected&&source.weekEnd===expected&&isDeepStrictEqual(live,source)&&live.player?.highlightSourceChannelId==="UCWJ2lWNubArHWmf3FIHbfcQ"&&live.player?.highlightUrl&&live.team?.standingsAsOf)
        report("nba-weekly","healthy","Verified live player/team week "+expected);
      else await recover("nba-weekly","nba","NBA package overdue or differs from main for "+expected);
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
    if(p&&age(p.at,now)<2.5*HOUR&&["completed","skipped","partial"].includes(p.status))
      report("picks","healthy","Recent Picks monitoring decision; coverage/settlement still owned by sport monitors");
    else report("picks","incident","Picks monitoring failed or has no recent decision");
    // No future selected event is a legitimate state. Missing verification is
    // actionable only for an already-selected package within the fight window.
    const due=(db.ufc??[]).filter(p=>Date.parse(p.starts_at)-now.getTime()<=48*HOUR);
    if(due.some(p=>!p.verified_at)) report("ufc-prep","incident","Selected UFC package within 48 hours lacks verified preparation");
    else report("ufc-prep",due.length?"healthy":"not-due",due.length?"Near-term selected prep has verification receipt":"No selected package within 48 hours");
  }catch(e){report("database","incident","Canonical database health unavailable: "+safe(e.message));}
  try{
    const state=workflowHealth(await history("daily"),now);
    if(state==="healthy") report("daily","healthy","Recent independent three-sport playability proof");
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
  const maintenanceDue=latestMaintenanceDue(now);
  if(!maintenanceDue)report("maintenance-agent","not-due","First maintenance slot still within grace");
  else{
    try{
      const {data}=await github.rest.repos.getContent({...repo,ref:"ops/hq-editorial-receipts",path:".hq-watchdog/maintenance.json"});
      if(Array.isArray(data)||data.type!=="file"||data.encoding!=="base64")throw Error("Invalid maintenance receipt");
      const receipt=JSON.parse(Buffer.from(data.content,"base64").toString("utf8"));
      if(maintenanceReceiptHealth(maintenanceDue,receipt,now)==="recorded")
        report("maintenance-agent","healthy","Maintenance execution recorded for "+receipt.scheduled_slot+" ("+receipt.outcome+"); domain recovery checked separately");
      else report("maintenance-agent","incident","Maintenance execution missing for Central slot "+maintenanceDue+"; inspect scheduled task");
    }catch(e){report("maintenance-agent","incident","Maintenance receipt unavailable for Central slot "+maintenanceDue+"; inspect scheduled task");}
  }
  // Only escalate actionable failures. Existing incident remains open while
  // recovering or unobservable. A positive outcome, not a successful retry,
  // is required to close. No comments/duplicates on unchanged incidents.
  const issues=await github.paginate(github.rest.issues.listForRepo,{...repo,state:"open",per_page:100});
  const incidents=[...results.values()].filter(x=>x.status==="incident");
  for(const result of results.values()){
    const title="HQ Watchdog: "+result.id;
    const existing=issues.find(i=>!i.pull_request&&i.title===title);
    const body="<!-- hq-watchdog:"+result.id+" -->\n"+result.detail+"\n\nEvidence: "+url+"\n\nNo owner approval, content, picks, scores or code was changed by this check.";
    if(result.status==="incident"){
      if(["member-path","provider-quota","public-auth-edge"].includes(result.id) && (edge.restricted || member.restricted) && issues.some(i=>i.number===2759 && !i.pull_request)) continue;
      if(existing && ["provider-quota","member-path"].includes(result.id) &&
         existing.body?.startsWith("<!-- hq-watchdog:"+result.id+" -->") &&
         existing.body.split("\n")[1]!==result.detail) {
        await github.rest.issues.update({...repo,issue_number:existing.number,body});
      }
      if(!existing) await github.rest.issues.create({...repo,title,body,assignees:watchdogIncidentAssignees(result.id)});
    }else if(result.status==="healthy"&&existing) await github.rest.issues.update({...repo,issue_number:existing.number,state:"closed",state_reason:"completed"});
  }
  core.info(JSON.stringify([...results.values()]));
  await core.summary.addHeading("HQ watchdog").addTable([[{data:"Domain",header:true},{data:"Status",header:true},{data:"Evidence",header:true}],...[...results.values()].map(r=>[r.id,r.status,r.detail])]).write();
  if(incidents.length) core.setFailed(incidents.length+" unresolved HQ incident(s); see deduplicated issues");
  return [...results.values()];
}
