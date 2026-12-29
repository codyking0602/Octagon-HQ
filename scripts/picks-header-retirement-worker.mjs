// Bounded deterministic worker; no SQL deletion of Storage objects.
// Management and Storage credentials remain in the protected runner only.
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {INVENTORY_SQL,planRetention} from "./picks-header-retention.mjs";

const PATH=/^[a-z0-9][a-z0-9-]*\/event-header(?:-gallery-(?:2-[12]|3-[123]|4-[1234]))?$/;
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const ref=(row)=>{
  assert(PATH.test(row.path??row.name)&&ID.test(row.object_id)&&ID.test(row.object_version??row.version),"Invalid retirement identity");
  return [row.path??row.name,row.object_version??row.version];
};

export async function retireHeaders({sql,remove,limit=12,canary=false,now=new Date(),log=console.log}) {
  assert(Number.isInteger(limit)&&limit>=1&&limit<=12);
  const rows=await sql(INVENTORY_SQL);
  const plan=planRetention(rows,now);
  const [{installed}]=await sql("select to_regclass('private.pick_header_retention_control') is not null as installed");
  if(!installed) {
    assert(!canary,"Canary requires installed guards");
    log({mode:"dry-run",summary:plan.summary});
    return {mode:"dry-run",removed:0};
  }
  const [control]=await sql(`select c.enabled,
    (select count(*)=2 from pg_trigger t where not t.tgisinternal and t.tgenabled='O'
      and ((t.tgrelid='storage.objects'::regclass and t.tgname='hq_pick_header_retention_write_guard'
        and t.tgfoid=to_regprocedure('private.pick_header_retention_storage_guard()'))
      or (t.tgrelid='public.pick_events'::regclass and t.tgname='hq_pick_header_retention_pointer_guard'
        and t.tgfoid=to_regprocedure('private.pick_header_retention_event_guard()')))) as guarded
    from private.pick_header_retention_control c where c.singleton`);
  assert(control?.guarded===true,"Retirement guard missing or disabled");
  if(!control.enabled&&!canary) {
    log({mode:"disabled",summary:plan.summary});
    return {mode:"disabled",removed:0};
  }
  if(canary) assert(control.enabled===false&&limit===1,"Canary requires disabled schedule and one file");
  let handled=0,removed=0;
  async function process(row) {
    const [path,version]=ref(row);
    const args=quote(path)+","+quote(version);
    const state=async()=> (await sql("select private.pick_header_retention_state("+args+") as state"))[0]?.state;
    let status=await state();
    if(status==="finished") return;
    if(status==="ready") {
      // A pending receipt prevents new uploads or pointer attachment at this path.
      await remove(path);
      status=await state();
      assert.equal(status,"missing","Storage API removal did not verify in live metadata");
      removed++;
    }
    assert.equal(status,"missing","Pending retirement blocked; refusing further removals");
    assert.equal((await sql("select private.pick_header_retention_finish("+args+") as finished"))[0]?.finished,true,"Receipt could not be finalized");
    handled++;
  }
  const pending=await sql("select path,object_id::text,object_version from private.pick_header_retirement_queue where deleted_at is null order by queued_at,path limit "+limit);
  if(canary) assert(pending.length===0,"Canary must not replay an existing batch");
  for(const row of pending) await process(row);
  // Only stage one complete event/reason group at a time. Never detach part
  // of a gallery; all files must fit the remaining bound.
  const groups=new Map();
  for(const row of plan.results) {
    if(row.reason==="protected") continue;
    const key=row.event_id+"|"+row.reason;
    const group=groups.get(key)??[];
    group.push(row);
    groups.set(key,group);
  }
  for(const group of groups.values()) {
    if(handled>=limit) break;
    if(group.length>limit-handled) continue;
    if(canary&&group[0].reason!=="expired") continue;
    const first=group[0];
    assert(/^[a-z0-9][a-z0-9-]*$/.test(first.event_id)&&PATH.test(first.header_storage_path)
      &&Number.isFinite(Date.parse(first.event_updated_at)),"Invalid retirement event binding");
    const expected=group.map(row=>{
      ref(row);
      return {name:row.name,object_id:row.object_id,version:row.version};
    }).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
    const args=[first.event_id,first.header_storage_path,first.event_updated_at,first.reason,JSON.stringify(expected)].map(quote).join(",");
    const staged=await sql("select private.pick_header_retention_stage("+args+"::jsonb) as staged");
    assert.equal(Number(staged[0]?.staged),group.length,"Exact group did not stage");
    for(const row of group) await process(row);
  }
  if(canary) assert.equal(removed,1,"No verified single-file expiry canary");
  const [remaining]=await sql("select count(*)::integer as pending from private.pick_header_retirement_queue where deleted_at is null");
  const after=planRetention(await sql(INVENTORY_SQL),now);
  const result={mode:canary?"canary":"daily",handled,removed,pending:Number(remaining.pending),before:plan.summary,after:after.summary};
  log(result);
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const project=process.env.SUPABASE_PROJECT_ID;
  const token=process.env.SUPABASE_ACCESS_TOKEN;
  assert(project==="rvbspcjvebgwqzssayts"&&token,"Wrong or missing production project configuration");
  const canary=process.argv.includes("--canary");
  assert(process.argv.slice(2).every(v=>v==="--canary"),"Unknown argument");
  const root="https://api.supabase.com/v1/projects/"+project;
  const req=(url,options)=>fetch(url,{redirect:"error",signal:AbortSignal.timeout(25000),...options});
  const api=async(path,options={})=>{
    const r=await req(root+path,{headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...options});
    assert(r.ok,"Management API failed: HTTP "+r.status);
    return r.json();
  };
  const sql=query=>api("/database/query",{method:"POST",body:JSON.stringify({query})});
  let key;
  const remove=async(path)=>{
    assert(PATH.test(path),"Invalid removal path");
    if(!key) {
      const keys=await api("/api-keys?reveal=true");
      key=keys.find(k=>k.type==="secret"&&!k.disabled&&k.api_key)
        ??keys.find(k=>k.type==="legacy"&&/service[_-]?role/i.test(k.name)&&k.api_key);
      assert(key,"Storage service credential unavailable");
    }
    const r=await req("https://"+project+".supabase.co/storage/v1/object/pick-event-headers",{
      method:"DELETE",
      headers:{apikey:key.api_key,...(key.type==="legacy"?{Authorization:"Bearer "+key.api_key}:{}),"Content-Type":"application/json"},
      body:JSON.stringify({prefixes:[path]})
    });
    assert(r.ok,"Storage API deletion failed: HTTP "+r.status);
    const reply=await r.json();
    assert(Array.isArray(reply)&&reply.some(item=>item.name===path),"Storage API did not return the requested object");
  };
  await retireHeaders({sql,remove,canary,limit:canary?1:12});
}
