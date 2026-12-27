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
