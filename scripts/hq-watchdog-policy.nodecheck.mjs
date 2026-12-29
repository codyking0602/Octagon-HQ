import test from "node:test";
import assert from "node:assert/strict";
import {nbaExpectation,footballExpectation,footballHealth,cronHealth,recoveryDecision,workflowHealth,latestTaskDue,editorialReceiptHealth,maintenanceSlot,latestMaintenanceDue,maintenanceReceiptHealth,watchdogIncidentAssignees,watchdogEvidence} from "./hq-watchdog-policy.mjs";
const d=s=>new Date(s);
test("Central release windows respect winter and summer, and no fabricated offseason NBA week",()=>{
  assert.equal(nbaExpectation(d("2026-12-14T14:59:00Z")),null);
  assert.equal(nbaExpectation(d("2026-12-14T15:00:00Z")),"2026-12-13");
  assert.equal(nbaExpectation(d("2026-08-17T18:00:00Z")),null);
  assert.equal(footballExpectation(d("2026-12-15T12:59:00Z")),null);
  assert.equal(footballExpectation(d("2026-12-15T13:00:00Z")),"2026-12-15");
  assert.equal(footballExpectation(d("2026-09-15T12:00:00Z")),"2026-09-15");
});
test("canonical Football receipts distinguish owner input from technical recovery",()=>{
  const week="2026-12-15";
  assert.equal(footballHealth("nfl",week,null,null),"missing-shortlist");
  const pkg={proposals:{nfl:{}},choices:{},production:{}};
  assert.equal(footballHealth("nfl",week,null,pkg),"owner-choice");
  pkg.choices.nfl={player:{id:"p"}};
  assert.equal(footballHealth("nfl",week,null,pkg),"missing-preparation");
  pkg.production.nfl={prepared_at:"now"};
  assert.equal(footballHealth("nfl",week,null,pkg),"missing-readiness");
  pkg.production.nfl.ready_at="now";
  assert.equal(footballHealth("nfl",week,null,pkg),"missing-publication");
  pkg.production.nfl.published_at="now";
  assert.equal(footballHealth("nfl",week,{week_of:week,spotlight:{name:"P",photo_asset_path:"/assets/football/weekly/"+week+"/nfl/spotlight.webp"}},pkg),"verify-photo");
});
test("recovery is bounded and never competes with existing active jobs",()=>{
  const now=d("2026-12-14T18:00:00Z");
  const r=(time,status="completed",event="schedule",conclusion="failure")=>({created_at:"2026-12-14T"+time+":00Z",status,event,conclusion});
  assert.equal(recoveryDecision([r("17:00","in_progress")],now),"pending");
  assert.equal(recoveryDecision([r("12:00","in_progress")],now),"exhausted");
  assert.equal(recoveryDecision([r("17:45")],now),"cooldown");
  assert.equal(recoveryDecision([r("16:00")],now),"dispatch");
  assert.equal(recoveryDecision([r("16:00","completed","workflow_dispatch"),r("14:00","completed","workflow_dispatch")],now),"exhausted");
  assert.equal(workflowHealth([r("17:30","completed","schedule","success")],now),"healthy");
  assert.equal(workflowHealth([r("17:30")],now),"failed");
  assert.equal(workflowHealth([r("17:30"),r("17:00","completed","schedule","success")],now),"failed");
  assert.equal(recoveryDecision([r("17:50"),r("17:40"),r("17:30")],now),"exhausted");
  assert.equal(recoveryDecision([r("16:00")],now,{dispatches:[r("16:00","completed","workflow_dispatch"),r("14:00","completed","workflow_dispatch")]}),"exhausted");
  assert.equal(cronHealth({active:true,last:"succeeded",ended:"2026-12-14T17:55:00Z"},now),true);
  assert.equal(cronHealth({active:true,last:"succeeded",ended:"2026-12-14T16:55:00Z"},now),false);
});

test("existing scheduled tasks have grace windows, no retroactive incidents and no-work receipts",()=>{
  assert.equal(latestTaskDue("ufc-picks-prep",d("2026-12-14T18:00:00Z")),null);
  assert.equal(latestTaskDue("football-weekly",d("2026-12-15T04:59:00Z")),null);
  assert.equal(latestTaskDue("football-weekly",d("2026-12-15T05:00:00Z")),"2026-12-14");
  assert.equal(latestTaskDue("bar-trivia",d("2026-12-15T15:59:00Z")),null);
  const now=d("2026-12-15T16:00:00Z");
  const due=latestTaskDue("bar-trivia",now);
  assert.equal(due,"2026-12-15");
  const receipt={version:1,task:"bar-trivia",scheduled_date:due,observed_at:"2026-12-15T14:45:00Z",outcome:"no-work",evidence:"All four sports researched; no qualifying questions."};
  assert.equal(editorialReceiptHealth("bar-trivia",due,receipt,now),"recorded");
  assert.equal(editorialReceiptHealth("bar-trivia",due,{...receipt,scheduled_date:"2026-12-08"},now),"missing");
  assert.equal(editorialReceiptHealth("bar-trivia",due,{...receipt,outcome:"blocked"},now),"blocked");
  assert.equal(editorialReceiptHealth("bar-trivia",due,{...receipt,outcome:"pending"},now),"pending");
  assert.equal(editorialReceiptHealth("bar-trivia",due,{...receipt,outcome:"pending"},d("2026-12-15T20:00:00Z")),"overdue");
});

test("a completed next occurrence inside grace is not a missed prior receipt",()=>{
  const now=d("2026-12-16T11:45:00Z");
  const due=latestTaskDue("ufc-picks-prep",now);
  assert.equal(due,"2026-12-15");
  const receipt={version:1,task:"ufc-picks-prep",scheduled_date:"2026-12-16",observed_at:"2026-12-16T11:35:00Z",outcome:"no-work",evidence:"No selected UFC event due."};
  assert.equal(editorialReceiptHealth("ufc-picks-prep",due,receipt,now),"recorded");
  assert.equal(editorialReceiptHealth("ufc-picks-prep",due,{...receipt,scheduled_date:"2026-12-17"},now),"missing");
});

test("manual editorial recovery never certifies the scheduled occurrence",()=>{
  const now=d("2026-12-28T18:51:13Z"),due=latestTaskDue("ufc-picks-prep",now);
  const receipt={version:1,task:"ufc-picks-prep",scheduled_date:due,observed_at:"2026-12-28T18:29:58Z",outcome:"completed",evidence:"Independently verified manual recovery of current card."};
  assert.equal(editorialReceiptHealth("ufc-picks-prep",due,receipt,now),"recorded");
  for(const outcome of ["completed","no-work","awaiting-owner","pending","blocked"]){
    assert.equal(editorialReceiptHealth("ufc-picks-prep",due,{...receipt,outcome,execution:"manual-recovery"},now),"manual-recovery");
    assert.equal(editorialReceiptHealth("ufc-picks-prep",due,{...receipt,outcome,counts_as_scheduled_execution:false},now),"manual-recovery");
  }
  assert.equal(editorialReceiptHealth("ufc-picks-prep",due,{...receipt,execution:"manual-recovery",scheduled_date:"2026-12-27"},now),"missing");
});

test("maintenance agent respects Central three-hour slots and two-hour grace",()=>{
  assert.equal(latestMaintenanceDue(d("2026-12-14T22:59:00Z")),null);
  assert.equal(latestMaintenanceDue(d("2026-12-14T23:00:00Z")),"2026-12-14T15:00");
  assert.equal(latestMaintenanceDue(d("2026-12-15T01:59:00Z")),"2026-12-14T15:00");
  assert.equal(latestMaintenanceDue(d("2026-12-15T02:00:00Z")),"2026-12-14T18:00");
  assert.equal(latestMaintenanceDue(d("2026-12-15T11:00:00Z")),"2026-12-15T03:00");
  assert.equal(maintenanceSlot(d("2027-07-13T08:00:00Z")),"2027-07-13T03:00");
});
test("maintenance receipt accepts current or early next slot, rejects stale/future or fabricated evidence",()=>{
  const now=d("2026-12-15T01:30:00Z"),due=latestMaintenanceDue(now);
  const receipt={version:1,task:"hq-maintenance",scheduled_slot:"2026-12-14T18:00",observed_at:"2026-12-15T00:10:00Z",outcome:"pending",evidence:"Repair PR remains in exact-head CI.",active_repair:null,incidents:[]};
  assert.equal(maintenanceReceiptHealth(due,receipt,now),"recorded");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,outcome:"blocked"},now),"recorded");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,scheduled_slot:"2026-12-14T12:00"},now),"missing");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,scheduled_slot:"2026-12-14T21:00"},now),"missing");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,observed_at:"2026-12-14T23:00:00Z"},now),"missing");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,observed_at:"2026-12-15T03:00:00Z"},now),"missing");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,evidence:""},now),"missing");
  assert.equal(maintenanceReceiptHealth(due,null,now),"missing");
});
test("only absent maintenance agent is assigned to Cody; normal operational tickets stay internal",()=>{
  assert.deepEqual(watchdogIncidentAssignees("maintenance-agent"),["codyking0602"]);
  assert.deepEqual(watchdogIncidentAssignees("nba-weekly"),[]);
  assert.deepEqual(watchdogIncidentAssignees("editorial-football-completion"),[]);
});

test("machine health never certifies missing AI or editorial evidence",()=>{
  const now=d("2026-12-26T03:31:00Z");
  const base={now,runId:123,mainSha:"a".repeat(40),liveSha:"a".repeat(40)};
  const results=[{id:"frontend",status:"healthy"},{id:"daily",status:"healthy"},{id:"maintenance-agent",status:"incident"},{id:"editorial-ufc-picks-prep",status:"incident"}];
  const evidence=watchdogEvidence({...base,results});
  assert.equal(evidence.source,"github-actions-watchdog");
  assert.equal(evidence.service_health,"healthy");
  assert.equal(evidence.maintenance_agent_evidence,"incident");
  assert.equal(evidence.editorial_evidence,"incident");
  assert.equal(watchdogEvidence({...base,results:[]}).service_health,"unknown");
  assert.equal(watchdogEvidence({...base,results:[{id:"daily",status:"recovering"}]}).service_health,"recovering");
  assert.equal(watchdogEvidence({...base,results:[{id:"daily",status:"unknown"}]}).service_health,"unknown");
  assert.equal(watchdogEvidence({...base,results:[{id:"daily",status:"incident"}]}).service_health,"incident");
  assert.equal(watchdogEvidence({...base,results:[{id:"daily",status:"not-due"}]}).service_health,"not-due");
  assert.equal(watchdogEvidence({...base,results:[{id:"frontend",status:"healthy"}]}).maintenance_agent_evidence,"unknown");
});
test("early Central invocation cannot count as the next scheduled execution",()=>{
  const now=d("2026-12-26T05:15:00Z"),due=latestMaintenanceDue(now);
  const receipt={version:1,task:"hq-maintenance",scheduled_slot:"2026-12-25T21:00",observed_at:"2026-12-26T02:56:00Z",outcome:"blocked",evidence:"Actual early invocation before intended slot",active_repair:null,incidents:[]};
  assert.equal(due,"2026-12-25T21:00");
  assert.equal(maintenanceReceiptHealth(due,receipt,now),"missing");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,observed_at:"2026-12-26T03:00:00Z"},now),"recorded");
});

import { retentionHealth, dailyProof } from "./hq-watchdog-policy.mjs";
test("native retention needs the latest UTC slot, intact configuration and protected counts",()=>{
  const now=d("2026-12-27T08:32:00Z");
  const row={configured:true,protected:73349,parts:1564,journal:1564,last:"succeeded",started:"2026-12-27T08:17:00Z",ended:"2026-12-27T08:17:04Z"};
  assert.equal(retentionHealth(row,now),"healthy");
  assert.equal(retentionHealth(null,now),"incident");
  for(const change of [{configured:false},{last:"failed"},{ended:null},{started:null},{protected:73348},{parts:1563},{journal:0},{ended:"2026-12-28T08:17:00Z"}])
    assert.equal(retentionHealth({...row,...change},now),"incident");
  assert.equal(retentionHealth(row,d("2026-12-28T08:16:59Z")),"healthy");
  assert.equal(retentionHealth(row,d("2026-12-28T08:17:02Z")),"recovering");
  assert.equal(retentionHealth(row,d("2026-12-28T08:22:00Z")),"incident");
});
test("a scheduling gap requires a real in-process probe; failures and pending checks retain recovery policy",async()=>{
  const now=d("2026-12-27T16:30:00Z");
  const stale={created_at:"2026-12-27T09:50:03Z",status:"completed",conclusion:"success"};
  const fresh={...stale,created_at:"2026-12-27T16:11:00Z"};
  let calls=0;
  const probe=async()=>{calls++};
  assert.equal(await dailyProof([fresh],now,probe),"healthy");
  assert.equal(await dailyProof([{...fresh,status:"queued"}],now,probe),"pending");
  assert.equal(await dailyProof([{...fresh,conclusion:"failure"}],now,probe),"failed");
  assert.equal(calls,0);
  assert.equal(await dailyProof([stale],now,probe),"direct");
  assert.equal(calls,1);
  assert.equal(await dailyProof([stale],now,async()=>{throw Error("Edge unavailable")}),"failed");
  assert.equal(await dailyProof([],now,probe),"missing");
});

test("maintenance receipt accepts only actual Chicago offset slots, including the Dec 27 receipt",()=>{
  const now=d("2026-12-27T22:24:00Z"),due=latestMaintenanceDue(now);
  const receipt={version:1,task:"hq-maintenance",scheduled_slot:"2026-12-27T15:00:00-06:00",observed_at:"2026-12-27T21:00:17.774Z",outcome:"blocked",evidence:"Actual receipt written and read back.",active_repair:null,incidents:[]};
  assert.equal(maintenanceReceiptHealth(due,receipt,now),"recorded");
  assert.equal(maintenanceReceiptHealth(due,{...receipt,scheduled_slot:"2026-12-27T15:00-06:00"},now),"recorded");
  for(const scheduled_slot of ["2026-12-27T15:00:00-05:00","2026-12-27T15:00:00-06:30","2026-12-27T15:00:01-06:00","2026-12-27T15:00:00Z","2026-12-27T12:00:00-06:00","2026-12-27T18:00:00-06:00","2026-12-32T15:00:00-06:00"])
    assert.equal(maintenanceReceiptHealth("2026-12-27T15:00",{...receipt,scheduled_slot},now),"missing",scheduled_slot);
  assert.equal(maintenanceReceiptHealth(due,{...receipt,observed_at:"2026-12-27T20:59:59Z"},now),"missing");
  const summer=d("2027-07-13T21:30:00Z"),summerDue=latestMaintenanceDue(summer);
  const summerReceipt={...receipt,scheduled_slot:"2027-07-13T15:00:00-05:00",observed_at:"2027-07-13T20:01:00Z"};
  assert.equal(maintenanceReceiptHealth(summerDue,summerReceipt,summer),"recorded");
  assert.equal(maintenanceReceiptHealth(summerDue,{...summerReceipt,scheduled_slot:"2027-07-13T15:00:00-06:00"},summer),"missing");
});

test("Dec 28 UTC heartbeat cannot close a blocked or unfinished execution",async()=>{
  const {maintenanceOutcome}=await import("./hq-watchdog-policy.mjs");
  const now=d("2026-12-28T18:30:00Z"),due=latestMaintenanceDue(now);
  const r={version:1,task:"hq-maintenance",scheduled_slot:"2026-12-28T18:00:00Z",observed_at:"2026-12-28T18:00:32.958Z",outcome:"blocked",evidence:"Checks incomplete",active_repair:null,incidents:[]};
  assert.equal(maintenanceReceiptHealth(due,r,now),"recorded");
  assert.equal(maintenanceOutcome(due,r,now),"blocked");
  assert.equal(maintenanceOutcome(due,{...r,outcome:"pending"},now),"incomplete");
  assert.equal(maintenanceOutcome(due,{...r,outcome:"completed",active_repair:{phase:"blocked"}},now),"blocked");
  assert.equal(maintenanceOutcome(due,{...r,outcome:"completed"},now),"completed");
  assert.equal(maintenanceOutcome(due,{...r,scheduled_slot:"2026-12-28T17:00:00Z"},now),"missing");
  assert.equal(maintenanceOutcome(due,{...r,scheduled_slot:"2026-12-28T15:00:00Z"},now),"missing");
});
test("ongoing independent failure cannot be hidden by a green collection or cancelled duplicates",()=>{
  const now=d("2026-12-28T18:00:00Z");
  const r=conclusion=>({created_at:"2026-12-28T17:55:00Z",status:"completed",event:"schedule",conclusion});
  assert.equal(recoveryDecision(["failure","success","failure","failure"].map(r),now),"exhausted");
  assert.equal(recoveryDecision(["skipped","cancelled"].map(r),now),"dispatch");
});
test("mobile proof binds both live SHA and exact active content to trusted run",async()=>{
  const {renderProof}=await import("./hq-watchdog-policy.mjs");
  const sha="a".repeat(40),digest="b".repeat(64);
  const run={event:"workflow_dispatch",head_branch:"main",run_attempt:2,status:"completed",conclusion:"success"};
  const a={name:"editorial-render-"+sha+"-"+digest+"-2",expired:false,size_in_bytes:123};
  assert(renderProof(run,[a],sha,digest));
  for (const change of [{event:"pull_request"},{head_branch:"test"},{run_attempt:1},{conclusion:"failure"}])
    assert(!renderProof({...run,...change},[a],sha,digest));
  assert(!renderProof(run,[{...a,expired:true}],sha,digest));
  assert(!renderProof(run,[a],sha,"c".repeat(64)));
  assert(!renderProof(run,[a],"d".repeat(40),digest));
});
test("a stale verified_at field never clears an unassigned selected package",async()=>{
  const {prepReady}=await import("./hq-watchdog-policy.mjs");
  const now=d("2026-12-28T18:00:00Z");
  const ready={verified_at:"2026-12-28T17:10:00Z",sections:true,selected:true,bouts:9};
  assert(prepReady(ready,now));
  for(const change of [{selected:false},{sections:false},{bouts:0},{verified_at:"2026-12-13T13:13:51Z"}])
    assert(!prepReady({...ready,...change},now));
});
test("UFC card reconciliation preserves unassigned scope and rejects raw drift",async()=>{
  const {reconcileCard}=await import("./verify-ufc-prep.mjs");
  const startsAt="2027-01-31T01:00:00Z";
  const announced=[{red_fighter_name:"A B",blue_fighter_name:"C D",red_fighter_source_id:"a-b",blue_fighter_source_id:"c-d",weight_class:"Flyweight"}];
  const card={sourceEventKey:"event/ufc-336",startsAt,announced,sections_confirmed:false};
  const row={source_event_key:card.sourceEventKey,starts_at:startsAt,payload:{announced,sections_confirmed:false,coverage:"selected",assets:["a-b","c-d"].map(fighter_slug=>({fighter_slug,thumb_ready:true}))}};
  const events=[{id:"one",competitions:[{competitors:["C D","A B"].map(displayName=>({athlete:{displayName}}))}]}];
  assert.equal(reconcileCard(row,card,events).sections,false);
  assert.throws(()=>reconcileCard(row,card,[]),/inventories/);
  assert.throws(()=>reconcileCard(row,{...card,sections_confirmed:true},events),/assignment/);
  assert.throws(()=>reconcileCard(row,{...card,announced:[{...announced[0],blue_fighter_source_id:"other"}]},events),/order/);
  row.payload.assets.pop();
  assert.throws(()=>reconcileCard(row,card,events),/thumbnail/);
});
test("watchdog heartbeat requires the actual prior observation even if the run is red",async()=>{
  const {machineHeartbeat}=await import("./hq-watchdog-policy.mjs");
  const now=d("2026-12-28T18:00:00Z");
  const run={id:45,run_attempt:2,head_branch:"main",conclusion:"failure"};
  const a={name:"hq-watchdog-machine-evidence-45-2",size_in_bytes:1100,created_at:"2026-12-28T17:55:00Z"};
  assert(machineHeartbeat(run,[a],now));
  assert(!machineHeartbeat({...run,conclusion:"success"},[],now));
  assert(!machineHeartbeat({...run,run_attempt:3},[a],now));
  assert(!machineHeartbeat(run,[a],d("2026-12-28T20:00:00Z")));
});


test("retired AI engineering is not due and never masks actual failures",async()=>{
  const {retiredMaintenanceObservation}=await import("./hq-watchdog-policy.mjs");
  const retired=retiredMaintenanceObservation();
  assert.equal(retired.id,"maintenance-agent");
  assert.equal(retired.status,"not-due");
  const base={now:d("2026-12-29T12:00:00Z"),runId:124,mainSha:"a".repeat(40),liveSha:"a".repeat(40)};
  const evidence=watchdogEvidence({...base,results:[retired,{id:"daily",status:"incident"},{id:"editorial-football-completion",status:"incident"}]});
  assert.equal(evidence.maintenance_agent_evidence,"not-due");
  assert.equal(evidence.service_health,"incident");
  assert.equal(evidence.editorial_evidence,"incident");
});

import {hostingWake,hostingSizes} from "./hq-watchdog-policy.mjs";
test("retirement needs first-attempt natural main success with bounded schedule grace",()=>{
 const run={event:"schedule",head_branch:"main",run_attempt:1,id:123,created_at:"2026-12-30T08:54Z",status:"completed",conclusion:"success"};
 const check=(changes={})=>hostingWake("headers",[{...run,...changes}],d("2026-12-30T12:00Z")).status;
 assert.equal(check(),"healthy");
 for(const change of [{run_attempt:2},{event:"issue_comment"},{head_branch:"test"},{conclusion:"skipped"},{conclusion:"failure"},{created_at:"2026-12-29T08:54Z"}])
   assert.equal(check(change),"incident");
 assert.equal(hostingWake("headers",[],d("2026-12-30T11:36Z")).status,"not-due");
 assert.equal(hostingWake("artwork",[],d("2026-12-30T12:18Z")).status,"incident");
 assert.equal(hostingWake("recovery",[{...run,created_at:"2027-01-01T11:00Z"}],d("2027-01-03T15:00Z")).status,"healthy");
 assert.equal(hostingWake("recovery",[{...run,created_at:"2027-01-01T11:00Z"}],d("2027-01-04T14:00Z")).status,"incident");
});
test("capacity thresholds fail closed on unavailable measurements",()=>{
 const base={database:153627795,storage:418051373};
 assert.equal(hostingSizes(base)[0],"healthy");
 for(const row of [null,{}, {...base,database:250000000},{...base,storage:650000000}])assert.equal(hostingSizes(row)[0],"incident");
});
