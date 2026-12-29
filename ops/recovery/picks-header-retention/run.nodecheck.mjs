import test from "node:test";
import assert from "node:assert/strict";
import {claimableEvents,executeRetirement,processRetirement} from "./run.mjs";
const now=new Date("2026-12-29T12:00:00Z");
const base={name:"old/event-header",object_id:"1",version:"v1",bytes:100,event_id:"old",status:"complete",
starts_at:"2026-10-01T00:00:00Z",completed_at:"2026-10-02T00:00:00Z",event_updated_at:"2026-10-03T00:00:00Z",
object_updated_at:"2026-10-03T00:00:00Z",future_prep:false,header_storage_path:"old/event-header"};
test("all event files must qualify",()=>{
  assert.equal(claimableEvents([base],now).length,1);
  assert.equal(claimableEvents([base,{...base,name:"old/unexpected"}],now).length,0);
  assert.equal(claimableEvents([{...base,future_prep:true}],now).length,0);
});
test("never delete when pending proof is invalid or crosses an event",async()=>{
  for(const bad of [null,[{name:"other/event-header",bytes:1}],[{name:"old/spotlight",bytes:1}]]) {
    await assert.rejects(()=>processRetirement("old",{pending:async()=>bad,remove:()=>assert.fail("unsafe deletion")}));
  }
});
test("interrupted removal resumes the exact remaining files and verifies absence",async()=>{
  let files=[base,{...base,name:"old/event-header-gallery-2-2",bytes:200}];
  let finished=false;
  const transport={pending:async()=>files,remove:async()=>{files=files.slice(1);throw Error("connection lost");},
    finish:async()=>{finished=true;return true;}};
  await assert.rejects(()=>processRetirement("old",transport));
  assert.equal(finished,false);
  transport.remove=async paths=>{assert.deepEqual(paths,["old/event-header-gallery-2-2"]);files=[];};
  assert.deepEqual(await processRetirement("old",transport),{objects:1,bytes:200});
  assert.equal(finished,true);
});
test("failed absence check never closes receipt",async()=>{
  await assert.rejects(()=>processRetirement("old",{pending:async()=>[base],remove:async()=>{},finish:()=>assert.fail("finish should not occur")}));
});
test("daily limit and pending-first recovery",async()=>{
  const order=[];
  const transport={listPending:async()=>["old"],pending:async()=>[],finish:async id=>{order.push(id);return true;},
    inventory:()=>assert.fail("no new claims after canary limit")};
  assert.equal((await executeRetirement(transport,{limit:1,now})).events,1);
  assert.deepEqual(order,["old"]);
});
