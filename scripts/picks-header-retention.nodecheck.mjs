import test from "node:test";
import assert from "node:assert/strict";
import {planRetention} from "./picks-header-retention.mjs";
const now=new Date("2026-12-29T12:00:00Z");
const base={object_id:"a",version:"v",bytes:"3000000",event_id:"football-week",status:"complete",
starts_at:"2026-11-01T00:00:00Z",completed_at:"2026-11-04T00:00:00Z",event_updated_at:"2026-11-05T00:00:00Z",
object_updated_at:"2026-11-05T00:00:00Z",future_prep:false,header_storage_path:"football-week/event-header"};
const single={...base,name:"football-week/event-header"};
const plan=(rows)=>planRetention(rows,now);
test("old completed event is eligible, not deleted",()=>assert.equal(plan([single]).summary.expired.bytes,3000000));
test("active, unknown, recent, changed or unbound event remains protected",()=>{
  for(const changes of [{status:"upcoming"},{status:"live"},{event_id:null},{future_prep:true},{future_prep:null},
    {completed_at:null},{completed_at:"2026-12-01T00:00:00Z"},{event_updated_at:"2026-12-29T10:00:00Z"},
    {object_updated_at:"2026-12-28T00:00:00Z"},{header_storage_path:null},{version:null},{bytes:null},
    {name:"football-week/spotlight"},{name:"football-week/event-header-gallery-2-4"}]) {
    assert.equal(plan([{...single,...changes}]).summary.protected.objects,1,JSON.stringify(changes));
  }
});
test("recent completed event keeps every current gallery member, redundant single is eligible",()=>{
  const common={...base,completed_at:"2026-12-10T00:00:00Z",event_updated_at:"2026-12-11T00:00:00Z",header_storage_path:"football-week/event-header-gallery-2-1"};
  const gallery=[1,2].map(i=>({...common,name:"football-week/event-header-gallery-2-"+i,object_id:String(i)}));
  const rows=[{...common,name:single.name},...gallery];
  const result=plan(rows);
  assert.equal(result.summary.superseded.objects,1);
  assert.equal(result.summary.protected.objects,2);
  assert.equal(plan(rows.slice(0,2)).summary.superseded.objects,0);
});
test("cross-event pointer and incomplete gallery fail closed",()=>{
  for(const pointer of ["other/event-header","football-week/event-header-gallery-2-1","football-week/event-header-gallery-2-2"])
    assert.equal(plan([{...single,header_storage_path:pointer}]).summary.protected.objects,1);
});
test("duplicate inventory rejected",()=>assert.throws(()=>plan([single,single])));
