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
  const failed=current.filter(r=>r.status==="completed"&&["failure","timed_out","startup_failure","action_required"].includes(r.conclusion));
  // Busy automatic retries must not postpone escalation indefinitely.
  if(failed.length>=3&&current.every(r=>r.conclusion!=="success")) return "exhausted";
  if(runs.some(r=>r.status!=="completed"&&age(r.created_at,now)<4*HOUR)) return "pending";
  if(dispatches.filter(r=>r.event==="workflow_dispatch"&&age(r.created_at,now)<window).length>=limit) return "exhausted";
  if(runs.some(r=>age(r.created_at,now)<cooldown)) return "cooldown";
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
