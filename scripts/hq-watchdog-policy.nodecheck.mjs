import test from "node:test";
import assert from "node:assert/strict";
import {nbaExpectation,footballExpectation,footballHealth,cronHealth,recoveryDecision,workflowHealth} from "./hq-watchdog-policy.mjs";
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
  assert.equal(recoveryDecision([r("17:45")],now),"cooldown");
  assert.equal(recoveryDecision([r("16:00")],now),"dispatch");
  assert.equal(recoveryDecision([r("16:00","completed","workflow_dispatch"),r("14:00","completed","workflow_dispatch")],now),"exhausted");
  assert.equal(workflowHealth([r("17:30","completed","schedule","success")],now),"healthy");
  assert.equal(workflowHealth([r("17:30")],now),"failed");
  assert.equal(cronHealth({active:true,last:"succeeded",ended:"2026-12-14T17:55:00Z"},now),true);
  assert.equal(cronHealth({active:true,last:"succeeded",ended:"2026-12-14T16:55:00Z"},now),false);
});
