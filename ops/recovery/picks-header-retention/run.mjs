// Main-only scheduled operator. Credentials are never printed or persisted.
// SQL only claims metadata and records progress; the Storage API removes bytes.
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {INVENTORY_SQL,planRetention} from "../../../scripts/picks-header-retention.mjs";

const EVENT=/^[a-z0-9][a-z0-9-]*$/;
const HEADER=/^[a-z0-9][a-z0-9-]*\/event-header(?:-gallery-(?:2-[12]|3-[123]|4-[1234]))?$/;
const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
const identity=({name,object_id,version,bytes})=>({name,object_id,version,bytes:Number(bytes)});

export function claimableEvents(rows,now) {
  const {results}=planRetention(rows,now);
  const groups=new Map();
  for(const row of results) {
    if(!EVENT.test(row.event_id??"")) continue;
    if(!groups.has(row.event_id)) groups.set(row.event_id,[]);
    groups.get(row.event_id).push(row);
  }
  // The atomic SQL claim repeats every gate; never select only a subset of a gallery.
  return [...groups.entries()].filter(([,items])=>items.length<=10&&items.every(r=>r.reason==="expired"))
    .map(([id,items])=>({id,updated:items[0].event_updated_at,path:items[0].header_storage_path,
      objects:items.map(identity).sort((a,b)=>a.name.localeCompare(b.name,"en"))}));
}

export async function processRetirement(eventId,transport) {
  assert(EVENT.test(eventId),"Invalid event identity");
  const files=await transport.pending(eventId);
  assert(Array.isArray(files)&&files.length<=10,"Retirement proof changed; no deletion");
  const paths=files.map(f=>f.name);
  assert(new Set(paths).size===paths.length&&paths.every(p=>typeof p==="string"&&HEADER.test(p)&&p.startsWith(eventId+"/")),
    "Unexpected retirement path; no deletion");
  if(paths.length) {
    // Interrupted removals are safe to replay: the DB receipt allows only the
    // exact remaining original object versions, never new or changed bytes.
    await transport.remove(paths);
  }
  const remaining=await transport.pending(eventId);
  assert(Array.isArray(remaining)&&remaining.length===0,"Removal not independently verified; retry on next wake");
  assert.equal(await transport.finish(eventId),true,"Receipt completion failed");
  return {objects:paths.length,bytes:files.reduce((sum,f)=>sum+Number(f.bytes),0)};
}

export async function executeRetirement(transport,{limit=8,now=new Date()}={}) {
  assert(Number.isInteger(limit)&&limit>=1&&limit<=8);
  const pending=await transport.listPending();
  assert(Array.isArray(pending)&&pending.every(id=>EVENT.test(id)),"Invalid pending inventory");
  const result={events:0,objects:0,bytes:0};
  const work=async id=>{
    const proof=await processRetirement(id,transport);
    result.events++;result.objects+=proof.objects;result.bytes+=proof.bytes;
  };
  for(const id of pending.slice(0,limit)) await work(id);
  if(result.events<limit) {
    const candidates=claimableEvents(await transport.inventory(),now);
    for(const candidate of candidates) {
      if(result.events>=limit) break;
      if(await transport.claim(candidate)) await work(candidate.id);
    }
  }
  return result;
}

function liveTransport() {
  const project=process.env.SUPABASE_PROJECT_ID;
  const token=process.env.SUPABASE_ACCESS_TOKEN;
  assert(project==="rvbspcjvebgwqzssayts"&&token,"Production project configuration missing");
  const root="https://api.supabase.com/v1/projects/"+project;
  const request=(url,options={})=>fetch(url,{redirect:"error",signal:AbortSignal.timeout(25000),...options});
  async function api(path,options={}) {
    const r=await request(root+path,{headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...options});
    assert(r.ok,"Management request failed: HTTP "+r.status);
    return r.json();
  }
  const sql=query=>api("/database/query",{method:"POST",body:JSON.stringify({query})});
  const single=async query=>{
    const rows=await sql(query);
    assert(Array.isArray(rows)&&rows.length===1&&Object.hasOwn(rows[0],"value"),"Unexpected DB response");
    return rows[0].value;
  };
  let storageKey;
  return {
    inventory:()=>sql(INVENTORY_SQL),
    listPending:async()=> (await sql("select event_id from private.hq_pick_header_retirements where finished_at is null order by queued_at,event_id")).map(r=>r.event_id),
    claim:({id,updated,path,objects})=>single("select private.hq_pick_header_claim("+[literal(id),literal(updated)+"::timestamptz",literal(path),literal(JSON.stringify(objects))+"::jsonb"].join(",")+") as value"),
    pending:id=>single("select private.hq_pick_header_pending("+literal(id)+") as value"),
    finish:id=>single("select private.hq_pick_header_finish("+literal(id)+") as value"),
    remove:async paths=>{
      assert(paths.length>=1&&paths.length<=10&&paths.every(p=>HEADER.test(p)),"Invalid deletion set");
      if(!storageKey) {
        const keys=await api("/api-keys?reveal=true");
        storageKey=keys.find(k=>k.type==="secret"&&!k.disabled&&k.api_key)
          ??keys.find(k=>k.type==="legacy"&&/service[_-]?role/i.test(k.name??"")&&k.api_key);
        assert(storageKey,"Missing Storage service credential");
      }
      const r=await request("https://"+project+".supabase.co/storage/v1/object/pick-event-headers",{
        method:"DELETE",headers:{apikey:storageKey.api_key,...(storageKey.type==="legacy"?{Authorization:"Bearer "+storageKey.api_key}:{}),
          "Content-Type":"application/json"},body:JSON.stringify({prefixes:paths})});
      assert(r.ok,"Storage removal failed: HTTP "+r.status);
    },
  };
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const transport=liveTransport();
  const mode=process.argv[2];
  if(mode==="--dry-run") {
    const rows=await transport.inventory();
    const plan=planRetention(rows);
    console.log(JSON.stringify({mode:"dry-run",summary:plan.summary,claimableEvents:claimableEvents(rows,new Date()).length}));
  } else {
    assert(process.env.GITHUB_ACTIONS==="true"&&process.env.GITHUB_REF==="refs/heads/main"&&["--canary","--apply"].includes(mode),
      "Production removal only from reviewed main workflow");
    const result=await executeRetirement(transport,{limit:mode==="--canary"?1:8});
    console.log(JSON.stringify({mode,observed_at:new Date().toISOString(),...result}));
  }
}
