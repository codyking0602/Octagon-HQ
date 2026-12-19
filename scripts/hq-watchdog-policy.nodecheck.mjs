import test from "node:test";
import assert from "node:assert/strict";
import {nbaExpectation,footballExpectation,footballHealth,cronHealth,recoveryDecision,workflowHealth,latestTaskDue,editorialReceiptHealth,maintenanceSlot,latestMaintenanceDue,maintenanceReceiptHealth,watchdogIncidentAssignees} from "./hq-watchdog-policy.mjs";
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

import {probeAuthEdge} from "./hq-watchdog-auth-edge.mjs";
test("public PIN edge distinguishes a handler response, restriction and unknown health", async () => {
  const ref = "a".repeat(20);
  const request = response => async (url, options) => {
    assert.equal(url, "https://" + ref + ".supabase.co/functions/v1/pin-auth");
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers, undefined);
    return response;
  };
  const ok = await probeAuthEdge(ref, request(Response.json({message:"Method not allowed."},{status:405})));
  assert.equal(ok.status, "healthy");
  const restricted = await probeAuthEdge(ref, request(new Response(null,{status:402})));
  assert.equal(restricted.restricted, true);
  for (const response of [new Response(null,{status:200}),new Response("unexpected",{status:405})]) {
    const result = await probeAuthEdge(ref,request(response));
    assert.equal(result.status,"incident");
    assert.equal(result.restricted,false);
  }
  const offline = await probeAuthEdge(ref,async()=>{ throw Error("network"); });
  assert.equal(offline.status,"incident");
  assert.equal(offline.restricted,false);
  let calls = 0;
  const invalid = await probeAuthEdge("",async()=>{ calls++; });
  assert.equal(invalid.status,"incident");
  assert.equal(calls,0);
});

import {assessProviderQuota,REQUIRED_COUNTERS} from "./hq-watchdog-provider-quota.mjs";
test("provider quota distinguishes two egress meters, gauges, missing evidence, alerts and stale snapshots",()=>{
 const now=new Date("2026-12-18T02:00:00Z");
 const valid={provenance:"provider-usage",periodStart:"2026-12-11T02:00:00Z",periodEnd:"2027-01-11T02:00:00Z",capturedAt:now.toISOString(),counters:Object.fromEntries(REQUIRED_COUNTERS.map(k=>[k,{used:10,limit:100}]))};
 const assess=s=>assessProviderQuota(s,{now});
 assert.equal(assess(valid).status,"healthy");
 for(const [key,used,level] of [["cached_egress",120,"exceeded"],["uncached_egress",22,"forecast"],["database_size",90,"critical"],["database_size",75,"high"],["storage_size",72,"warning"]]){
  const r=assess({...valid,counters:{...valid.counters,[key]:{used,limit:100}}});
  assert.equal(r.flags.find(x=>x.key===key)?.level,level);
 }
 assert.equal(assess({...valid,counters:{...valid.counters,storage_size:{used:22,limit:100}}}).status,"healthy");
 assert.equal(assess({...valid,counters:{...valid.counters,uncached_egress:null}}).status,"unobservable");
 for(const s of [null,{...valid,provenance:"api-log-approximation"},{...valid,capturedAt:"2026-12-12T02:00:00Z"},{...valid,periodEnd:now.toISOString()}])assert.equal(assess(s).status,"unobservable");
 assert.equal(assess({...valid,counters:{...valid.counters,cached_egress:{used:130,limit:100},storage_size:null}}).status,"incident");
});

import {assessMemberPath} from "./hq-watchdog-auth-edge.mjs";
test("production member proof requires a current session and private image on this deployment",()=>{
  const now=new Date("2026-12-19T00:00:00Z");
  const deployment="a".repeat(40);
  const proof={source:"production-member",observedAt:now.toISOString(),deployment,
    loginStatus:200,sessionVerified:true,mediaStatus:200,privateImageDecoded:true,anonymousDenied:true};
  const check=patch=>assessMemberPath({...proof,...patch},now,deployment);
  assert.equal(check({}).status,"healthy");
  for(const patch of [{sessionVerified:false},{mediaStatus:403},{anonymousDenied:false},{privateImageDecoded:false},
    {deployment:"b".repeat(40)},{observedAt:"2026-12-18T12:00:00Z"},{source:"homepage"},{loginStatus:401}])
    assert.equal(check(patch).status,"incident");
  for(const patch of [{loginStatus:402},{mediaStatus:402}])assert.equal(check(patch).restricted,true);
});
