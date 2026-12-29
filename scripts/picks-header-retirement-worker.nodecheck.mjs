import test from "node:test";
import assert from "node:assert/strict";
import {retireHeaders} from "./picks-header-retirement-worker.mjs";
import {INVENTORY_SQL} from "./picks-header-retention.mjs";

const now=new Date("2026-12-29T12:00:00Z");
const old={name:"old/event-header",object_id:"00000000-0000-0000-0000-000000000001",
  version:"00000000-0000-0000-0000-000000000002",bytes:"100",event_id:"old",status:"complete",
  starts_at:"2026-10-01T00:00:00Z",completed_at:"2026-10-02T00:00:00Z",
  event_updated_at:"2026-10-02T00:00:00Z",object_updated_at:"2026-10-01T00:00:00Z",
  header_storage_path:"old/event-header",future_prep:false};
function harness({installed=true,enabled=false,guarded=true,blocked=false}={}) {
  let present=true,staged=false,finished=false;
  const calls=[];
  const sql=async query=>{
    calls.push(query);
    if(query===INVENTORY_SQL)return present?[old]:[];
    if(query.includes("to_regclass("))return [{installed}];
    if(query.includes("as guarded"))return [{enabled,guarded}];
    if(query.startsWith("select path,object_id"))return [];
    if(query.includes("retention_stage(")){staged=true;return [{staged:1}];}
    if(query.includes("retention_state("))return [{state:blocked?"blocked":present?"ready":"missing"}];
    if(query.includes("retention_finish(")){finished=true;return [{finished:true}];}
    if(query.includes("as pending"))return [{pending:finished?0:1}];
    throw Error("Unexpected query: "+query);
  };
  const remove=async path=>{
    assert(staged,"Cannot remove before durable staging");
    assert.equal(path,old.name);
    calls.push("remove:"+path);present=false;
  };
  return {sql,remove,calls,log:()=>{}};
}
test("missing install is read-only",async()=>{
  const h=harness({installed:false});
  assert.equal((await retireHeaders({...h,now})).mode,"dry-run");
  assert.equal(h.calls.length,2);
});
test("disabled schedule performs no mutation",async()=>{
  const h=harness();
  assert.equal((await retireHeaders({...h,now})).mode,"disabled");
  assert.equal(h.calls.length,3);
});
test("canary stages, rechecks, deletes and verifies",async()=>{
  const h=harness();
  const r=await retireHeaders({...h,now,canary:true,limit:1});
  assert.equal(r.removed,1);assert.equal(r.pending,0);
  assert.equal(r.after.expired.objects,0);
});
test("missing guards or changed pending receipt fail before removal",async()=>{
  for(const h of [harness({guarded:false}),harness({blocked:true})]){
    await assert.rejects(retireHeaders({...h,now,canary:true,limit:1}));
    assert(!h.calls.some(x=>x.startsWith("remove:")));
  }
});
