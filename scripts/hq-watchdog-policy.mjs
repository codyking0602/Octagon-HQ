import { finishedWeek } from "./generate-nba-weekly-spotlight.mjs";
export const HOUR=3600000;
const stamp=v=>Date.parse(v??"");
export const age=(v,now)=>Number.isFinite(stamp(v))?now.getTime()-stamp(v):Infinity;
const dateText=d=>d.toISOString().slice(0,10);
export function central(now) {
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const get=k=>Number(parts.find(x=>x.type===k).value);
  const d=new Date(Date.UTC(get("year"),get("month")-1,get("day"),12));
  return {date:d,day:d.getUTCDay(),month:get("month"),minutes:get("hour")*60+get("minute")};
}
export function nbaExpectation(now) {
  const c=central(now);
  // Regular season is the guaranteed weekly editorial window. The generator
  // requires at least eight games; playoff/offseason coverage is conditional.
  if(c.month<10&&c.month>4) return null;
  if(c.day===1&&c.minutes<9*60) return null;
  return finishedWeek(now).weekEnd;
}
export function footballExpectation(now) {
  const c=central(now);
  if(c.day===2&&c.minutes<7*60) return null;
  c.date.setUTCDate(c.date.getUTCDate()-((c.day-2+7)%7));
  return dateText(c.date);
}
export function footballInSeason(sport,now) {
  const {month}=central(now);
  return month>=8||month===1||(sport==="nfl"&&month===2);
}
export function workflowHealth(runs,now,{maxAge=2*HOUR}={}) {
  if(!Array.isArray(runs)||!runs.length) return "missing";
  const recent=runs.filter(r=>age(r.created_at,now)<maxAge)
    .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
  // A newer real failure supersedes an older green result; cancelled/skipped
  // duplicate triggers are not independent health probes.
  const actual=recent.find(r=>r.status!=="completed"||!["cancelled","skipped","neutral"].includes(r.conclusion));
  if(actual?.status!=="completed"&&actual) return "pending";
  return actual?.conclusion==="success"?"healthy":"failed";
}
export function recoveryDecision(runs,now,{cooldown=45*60000,limit=2,window=24*HOUR,dispatches=runs}={}) {
  if(!Array.isArray(runs)||!Array.isArray(dispatches)) return "unavailable";
  const current=runs.filter(r=>age(r.created_at,now)<3*HOUR);
  // Cancelled, skipped and unrelated successes cannot erase attempts
  // while the independent domain probe is still failing.
  const failed=current.filter(r=>r.status==="completed"&&["failure","timed_out","startup_failure","action_required"].includes(r.conclusion));
  // Busy automatic retries must not postpone escalation indefinitely.
  if(failed.length>=3) return "exhausted";
  const active=runs.filter(r=>r.status!=="completed");
  if(active.length) return active.some(r=>age(r.created_at,now)>=4*HOUR)?"exhausted":"pending";
  if(dispatches.filter(r=>r.event==="workflow_dispatch"&&age(r.created_at,now)<window).length>=limit) return "exhausted";
  if(runs.some(r=>!["cancelled","neutral","skipped"].includes(r.conclusion)&&age(r.created_at,now)<cooldown)) return "cooldown";
  return "dispatch";
}
export function footballHealth(sport,expected,live,pkg) {
  if(live?.week_of===expected&&pkg?.production?.[sport]?.published_at&&
     live.spotlight?.name&&live.spotlight?.photo_asset_path==="/assets/football/weekly/"+expected+"/"+sport+"/spotlight.webp") return "verify-photo";
  if(!pkg?.proposals?.[sport]) return "missing-shortlist";
  if(!pkg?.choices?.[sport]) return "owner-choice";
  if(!pkg?.production?.[sport]?.prepared_at) return "missing-preparation";
  if(!pkg?.production?.[sport]?.ready_at) return "missing-readiness";
  return "missing-publication";
}
export function cronHealth(row,now) {
  return row?.active===true&&row.last==="succeeded"&&age(row.ended,now)>=-60000&&age(row.ended,now)<20*60000;
}

export const EDITORIAL_TASKS={
  "football-weekly":{weekday:1,minutes:21*60,first:"2026-12-14"},
  "football-completion":{weekday:2,minutes:3*60,first:"2026-12-15"},
  "bar-trivia":{weekday:2,minutes:8*60,first:"2026-12-15"},
  "ufc-picks-prep":{weekday:null,minutes:5*60,first:"2026-12-15"},
};
export function latestTaskDue(task,now) {
  const rule=EDITORIAL_TASKS[task];
  if(!rule) throw Error("Unknown editorial task");
  const c=central(now);
  let days=rule.weekday===null?0:(c.day-rule.weekday+7)%7;
  if(days===0&&c.minutes<rule.minutes+120)days=rule.weekday===null?1:7;
  c.date.setUTCDate(c.date.getUTCDate()-days);
  const date=dateText(c.date);
  return date<rule.first?null:date;
}
export function editorialReceiptHealth(task,due,receipt,now) {
  if(!due) return "not-due";
  const rule=EDITORIAL_TASKS[task];
  const receiptDate=receipt?.scheduled_date;
  const scheduled=new Date(receiptDate+"T12:00:00Z");
  // A task may finish its next occurrence before the two-hour grace ends.
  // Accept that newer valid occurrence rather than falsely alerting on the
  // previous one it intentionally replaced.
  if(!rule||!receipt||receipt.version!==1||receipt.task!==task||
    !/^\d{4}-\d{2}-\d{2}$/.test(receiptDate??"")||!Number.isFinite(scheduled.getTime())||
    dateText(scheduled)!==receiptDate||receiptDate<due||receiptDate>dateText(central(now).date)||
    (rule.weekday!==null&&scheduled.getUTCDay()!==rule.weekday)||
    !Number.isFinite(stamp(receipt.observed_at))||age(receipt.observed_at,now)<-60000||
    dateText(central(new Date(receipt.observed_at)).date)<receiptDate||
    typeof receipt.evidence!=="string"||receipt.evidence.trim().length<8) return "missing";
  // An owner-directed catch-up may restore content, but is not a scheduled execution.
  if(receipt.execution==="manual-recovery"||receipt.counts_as_scheduled_execution===false)return "manual-recovery";
  if(["completed","no-work","awaiting-owner"].includes(receipt.outcome))return "recorded";
  if(receipt.outcome==="blocked")return "blocked";
  if(receipt.outcome==="pending")return age(receipt.observed_at,now)<4*HOUR?"pending":"overdue";
  return "missing";
}


// Every three hours in Central time. The task retains the separate weekly
// football-completion receipt; this only proves execution of its maintenance loop.
const MAINTENANCE_FIRST_SLOT="2026-12-14T15:00";
export function maintenanceSlot(now) {
  const c=central(now);
  const hour=String(Math.floor(c.minutes/180)*3).padStart(2,"0");
  return dateText(c.date)+"T"+hour+":00";
}
export function latestMaintenanceDue(now) {
  const slot=maintenanceSlot(new Date(now.getTime()-2*HOUR));
  return slot<MAINTENANCE_FIRST_SLOT?null:slot;
}
// Receipts may use the Central wall-clock slot or its equivalent ISO offset
// form. Round-trip the latter through Chicago (including DST) rather than
// stripping an arbitrary offset or accepting a different instant.
function canonicalMaintenanceSlot(value) {
  if(typeof value!=="string") return null;
  // Actual Dec 28 task emitted UTC, unlike the Dec 27 local-offset receipt.
  // Only an exact UTC instant at a real Chicago slot boundary qualifies.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:00:00(?:\.000)?Z$/.test(value)) {
    const instant=new Date(value);
    if (!Number.isFinite(+instant) || instant.toISOString().slice(0,19)!==value.slice(0,19)
        || central(instant).minutes%180!==0) return null;
    return maintenanceSlot(instant);
  }
  const match=/^(\d{4}-\d{2}-\d{2}T(?:00|03|06|09|12|15|18|21):00)(?:(?::00)?([+-]\d{2}:\d{2}))?$/.exec(value);
  if(!match) return null;
  const slot=match[1];
  const day=new Date(slot.slice(0,10)+"T12:00:00Z");
  if(!Number.isFinite(day.getTime())||dateText(day)!==slot.slice(0,10)) return null;
  if(match[2]) {
    const instant=new Date(value);
    if(!Number.isFinite(instant.getTime())) return null;
    const c=central(instant);
    if(c.minutes%180!==0||maintenanceSlot(instant)!==slot) return null;
  }
  return slot;
}
export function maintenanceReceiptHealth(due,receipt,now) {
  if(!due)return "not-due";
  const slot=canonicalMaintenanceSlot(receipt?.scheduled_slot);
  if(receipt?.version!==1||receipt.task!=="hq-maintenance"||
    !slot||
    slot<due||slot>maintenanceSlot(now)||
    !Number.isFinite(stamp(receipt.observed_at))||age(receipt.observed_at,now)<-60000||
    maintenanceSlot(new Date(receipt.observed_at))!==slot||
    !["idle","completed","pending","blocked"].includes(receipt.outcome)||
    typeof receipt.evidence!=="string"||receipt.evidence.trim().length<8||
    !Array.isArray(receipt.incidents)||!("active_repair" in receipt))return "missing";
  // A blocked/pending repair is not resolved; this is only the agent heartbeat.
  return "recorded";
}
export function watchdogIncidentAssignees(id) {
  // The scheduled engineering agent owns normal operational tickets.
  // A missing agent is exceptional and must still reach the human owner.
  return id==="maintenance-agent"?["codyking0602"]:[];
}

// The Dec 29 owner-approved retirement is not a successful AI execution.
// Keep the machine evidence field for consumers without requiring a heartbeat.
export function retiredMaintenanceObservation() {
  return {id:"maintenance-agent",status:"not-due",detail:"Scheduled AI engineering retired by owner; manual repairs only. Historical receipt retained."};
}

// Machine evidence describes actual watchdog observations, never an AI task receipt.
export function watchdogEvidence({results,now,runId,mainSha,liveSha}) {
  const summarize=rows=>{
    const states=rows.map(r=>r.status);
    if(!states.length)return "unknown";
    if(states.includes("incident"))return "incident";
    if(states.some(s=>!["healthy","not-due","recovering"].includes(s)))return "unknown";
    if(states.includes("recovering"))return "recovering";
    return states.every(s=>s==="not-due")?"not-due":"healthy";
  };
  const maintenance=results.filter(r=>r.id==="maintenance-agent");
  const editorial=results.filter(r=>r.id.startsWith("editorial-"));
  const service=results.filter(r=>r.id!=="maintenance-agent"&&!r.id.startsWith("editorial-"));
  return {version:1,source:"github-actions-watchdog",run_id:runId,observed_at:now.toISOString(),
    main_sha:mainSha,live_sha:liveSha,service_health:summarize(service),
    editorial_evidence:summarize(editorial),maintenance_agent_evidence:summarize(maintenance),results};
}

// GitHub may delay both scheduled workflows by hours. On a stale success,
// obtain new evidence using the monitor itself, never extend freshness.
export async function dailyProof(runs,now,probe) {
  const state=workflowHealth(runs,now);
  if(state!=="failed") return state;
  const last=runs.find(r=>!["cancelled","skipped","neutral"].includes(r.conclusion));
  if(last?.status!=="completed"||last.conclusion!=="success"||
     !Number.isFinite(age(last.created_at,now))||age(last.created_at,now)<2*HOUR) return state;
  try { await probe(); return "direct"; } catch { return "failed"; }
}

export function retentionHealth(row,now) {
  if(row?.configured!==true||row.protected!==73349||row.parts!==1564||row.journal!==1564) return "incident";
  const slot=new Date(now);
  slot.setUTCHours(8,17,0,0);
  if(slot>now) slot.setUTCDate(slot.getUTCDate()-1);
  const start=stamp(row.started),end=stamp(row.ended);
  if(!Number.isFinite(start)||start>now.getTime()+60000||row.last==="failed") return "incident";
  if(now-slot<5*60000&&(start<slot||row.last==="running")) return "recovering";
  return start>=slot&&row.last==="succeeded"&&end>=start&&end<=now.getTime()+60000?"healthy":"incident";
}

// A schema-valid heartbeat can still represent an incomplete attempt.
export function maintenanceOutcome(due,receipt,now) {
  if (maintenanceReceiptHealth(due,receipt,now)!=="recorded") return "missing";
  if (receipt.outcome==="blocked" || receipt.active_repair?.phase==="blocked") return "blocked";
  if (receipt.outcome==="pending" || receipt.active_repair) {
    return receipt.active_repair?.pr_number>0 && age(receipt.observed_at,now)<2*HOUR ? "pending" : "incomplete";
  }
  return receipt.outcome;
}

export function renderProof(run,artifacts,sha,digest) {
  return ["push","workflow_dispatch"].includes(run?.event) && run.head_branch==="main" &&
    run.status==="completed" && run.conclusion==="success" && /^[a-f0-9]{40}$/.test(sha) &&
    /^[a-f0-9]{64}$/.test(digest) && artifacts.some(a=>!a.expired && a.size_in_bytes>0 &&
      a.name==="editorial-render-"+sha+"-"+digest+"-"+run.run_attempt);
}

export function prepReady(row,now) {
  return row?.selected===true && row.sections===true && row.bouts>0 &&
    age(row.verified_at,now)>=0 && age(row.verified_at,now)<48*HOUR;
}

// A red domain finding may still be a complete machine observation.
// A skipped/incomplete run, upload failure or old artifact is not one.
export function machineHeartbeat(run,artifacts,now) {
  return run?.head_branch==="main" && ["success","failure"].includes(run.conclusion)
    && artifacts.some(a=>!a.expired && a.size_in_bytes>0 && age(a.created_at,now)>=0 &&
      age(a.created_at,now)<2*HOUR && a.name==="hq-watchdog-machine-evidence-"+run.id+"-"+run.run_attempt);
}

// Jobs are UTC. A manual activation, skipped job or rerun cannot certify a wake.
export const hostingWakes = {
  headers:{first:"2026-12-30T08:37:00Z",days:[0,1,2,3,4,5,6],job:"retire"},
  artwork:{first:"2026-12-30T09:17:00Z",days:[0,1,2,3,4,5,6],job:"retire"},
  recovery:{first:"2026-12-30T10:43:00Z",days:[1,3,5],job:"rehearsal"},
};
export function hostingWake(key,runs,now){
  const {first,days}=hostingWakes[key];
  const start=Date.parse(first);
  let due=start+Math.floor((now.getTime()-start)/(24*HOUR))*24*HOUR;
  while(due>=start && !days.includes(new Date(due).getUTCDay()))due-=24*HOUR;
  function find(slot){
    return runs.find(r=>r.event==="schedule" && r.head_branch==="main" && r.run_attempt===1 &&
      stamp(r.created_at)>=slot && stamp(r.created_at)<slot+24*HOUR && stamp(r.created_at)<=now.getTime());
  }
  if(due>=start && !find(due) && now.getTime()-due<3*HOUR){
    do due-=24*HOUR; while(due>=start && !days.includes(new Date(due).getUTCDay()));
  }
  if(due<start)return {status:"not-due",detail:"First scheduled proof due "+first+" plus 3h delivery allowance"};
  const run=find(due);
  const detail=new Date(due).toISOString()+" UTC slot, run "+(run?.id??"missing");
  if(run && run.status!=="completed" && age(run.created_at,now)<HOUR)return {status:"not-due",detail:detail+" in progress"};
  return {status:run?.conclusion==="success"?"healthy":"incident",detail,run};
}
export function hostingSizes(row){
  const {database,storage}=row??{};
  if(![database,storage].every(x=>Number.isSafeInteger(x)&&x>0))return ["incident","Invalid size inventory"];
  return [database>=250000000||storage>=650000000?"incident":"healthy",
    "Database "+database+" B / 250 MB warning, Storage "+storage+" B / 650 MB warning"];
}
