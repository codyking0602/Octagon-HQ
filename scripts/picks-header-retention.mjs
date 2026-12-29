// Read-only candidate planner. No storage or event mutations are permitted here.
// Actual removal must be performed through the Storage API, never storage.objects SQL.
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";

const DAY=86_400_000;
const pathPattern=/^([a-z0-9][a-z0-9-]*)\/event-header(?:-gallery-([2-4])-([1-4]))?$/;
const date=value=>typeof value==="string"&&value.length ? Date.parse(value) : NaN;

export const INVENTORY_SQL=`select o.name, o.id::text as object_id, o.version::text as version,
  o.updated_at::text as object_updated_at,
  case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else null end as bytes,
  e.event_id,e.status,e.starts_at::text,e.completed_at::text,e.updated_at::text as event_updated_at,
  e.header_storage_path, exists(select 1 from public.ufc_pick_prep_packages p
    where p.event_id=split_part(o.name,'/',1)
      and (p.starts_at>now() or p.payload->'header'->>'path' is not null)) as future_prep
  from storage.objects o left join public.pick_events e on e.event_id=split_part(o.name,'/',1)
  where o.bucket_id='pick-event-headers' order by o.name`;

function galleryPaths(pointer,eventId) {
  const match=typeof pointer==="string"&&pathPattern.exec(pointer);
  if(!match||match[1]!==eventId) return null;
  if(!match[2]) return [pointer];
  if(match[3]!=="1") return null;
  return Array.from({length:Number(match[2])},(_,i)=>eventId+"/event-header-gallery-"+match[2]+"-"+(i+1));
}

export function planRetention(rows,now=new Date()) {
  assert(Array.isArray(rows),"Invalid inventory");
  const time=now.getTime();
  assert(Number.isFinite(time),"Invalid clock");
  assert.equal(new Set(rows.map(r=>r.name)).size,rows.length,"Duplicate paths in inventory");
  const byName=new Map(rows.map(r=>[r.name,r]));
  const validObject=r=>r&&Number.isSafeInteger(Number(r.bytes))&&Number(r.bytes)>0&&
    typeof r.object_id==="string"&&r.object_id.length>0&&typeof r.version==="string"&&r.version.length>0;
  const results=rows.map(row=>{
    const match=typeof row.name==="string"&&pathPattern.exec(row.name);
    const objectDate=date(row.object_updated_at);
    const eventDate=date(row.event_updated_at);
    const completed=date(row.completed_at);
    const starts=date(row.starts_at);
    let reason="protected";
    if(match&&(!match[2]||Number(match[3])<=Number(match[2]))&&validObject(row)&&
       row.event_id===match[1]&&row.status==="complete"&&row.future_prep===false&&
       Number.isFinite(starts)&&Number.isFinite(completed)&&starts<=completed&&completed<=time&&
       objectDate<=time-7*DAY&&eventDate<=time-DAY) {
      const active=galleryPaths(row.header_storage_path,row.event_id);
      // A missing pointer after a future verified detachment can be handled by
      // a separate deletion receipt; never treat unknown or invalid pointers as orphan proof.
      if(active&&active.every(p=>validObject(byName.get(p)))) {
        if(completed<=time-30*DAY) reason="expired";
        else if(!active.includes(row.name)) reason="superseded";
      }
    }
    return {name:row.name,object_id:row.object_id,version:row.version,bytes:Number(row.bytes)||0,
      event_id:row.event_id,event_updated_at:row.event_updated_at,object_updated_at:row.object_updated_at,
      header_storage_path:row.header_storage_path,reason};
  });
  const summary=Object.fromEntries(["expired","superseded","protected"].map(reason=>{
    const items=results.filter(r=>r.reason===reason);
    return [reason,{objects:items.length,bytes:items.reduce((a,r)=>a+r.bytes,0)}];
  }));
  return {summary,results};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const project=process.env.SUPABASE_PROJECT_ID;
  const token=process.env.SUPABASE_ACCESS_TOKEN;
  assert(/^[a-z0-9]{20}$/.test(project??"")&&token,"Inventory access is not configured");
  const response=await fetch("https://api.supabase.com/v1/projects/"+project+"/database/query",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(20000),
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({query:INVENTORY_SQL})});
  assert(response.ok,"Read-only inventory query failed: HTTP "+response.status);
  const {summary}=planRetention(await response.json());
  console.log(JSON.stringify({observed_at:new Date().toISOString(),mode:"dry-run",summary}));
}
