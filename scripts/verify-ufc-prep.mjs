// Independent read-only check inside the existing poster workflow. Never
// stage, price, approve or publish. Persist only counts and public identities.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const digest=b=>createHash("sha256").update(b).digest("hex");
const norm=v=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const pair=names=>names.map(norm).sort().join("|");
export function reconcileCard(row,card,events) {
  const {source_event_key:key,starts_at:starts,payload:p}=row;
  assert.equal(p.coverage,"selected");
  assert.equal(key,card.sourceEventKey);
  assert.equal(Date.parse(starts),Date.parse(card.startsAt));
  assert(card.announced.length>0);
  const ids=a=>a.map(b=>[b.red_fighter_source_id,b.blue_fighter_source_id,b.weight_class]);
  assert.deepEqual(ids(p.announced),ids(card.announced),"Official announcement order, identity or division changed");
  const expected=card.announced.map(b=>pair([b.red_fighter_name,b.blue_fighter_name])).sort();
  const matches=events.filter(e=>e.competitions?.length===expected.length &&
    e.competitions.map(c=>pair(c.competitors.map(a=>a.athlete.displayName))).sort().every((v,i)=>v===expected[i]));
  assert.equal(matches.length,1,"Official and ESPN bout inventories disagree");
  assert.equal(p.sections_confirmed,card.sections_confirmed,"Broadcast assignment changed");
  if(card.sections_confirmed) assert.deepEqual(p.bouts.map(b=>b.bout_id),card.bouts.map(b=>b.bout_id),"Staging order changed");
  const announced=new Set(card.announced.map(b=>b.red_fighter_source_id+"|"+b.blue_fighter_source_id));
  const previews=[...(p.spotlights??[]),...(p.candidate_editorials??[])];
  for(const item of previews)
    assert(announced.has(item.red.fighter_slug+"|"+item.blue.fighter_slug)&&item.preview?.trim(),"Preview requires review");
  assert.equal(new Set(previews.map(item=>item.red.fighter_slug)).size,previews.length);
  const roster=new Set(card.announced.flatMap(b=>[b.red_fighter_source_id,b.blue_fighter_source_id]));
  assert.equal(roster.size,expected.length*2);
  for(const slug of roster) {
    assert(/^[a-z0-9-]+$/.test(slug));
    const assets=p.assets.filter(a=>a.fighter_slug===slug);
    assert(assets.length===1&&assets[0].thumb_ready,"Missing reviewed thumbnail");
  }
  return {key,espnId:matches[0].id,announced:expected.length,sections:card.sections_confirmed,
    saved:p.spotlights?.length??0,candidates:p.candidate_editorials?.length??0};
}

async function bytes(url) {
  for(let i=0;i<2;i++) {
    try {
      const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(15000)});
      if(!r.ok) throw Error("Public source HTTP "+r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch(e) { if(i) throw e; await new Promise(resolve=>setTimeout(resolve,1500)); }
  }
}

export async function checkSelected(row,project) {
  const key=row.source_event_key;
  assert(/^event\/[a-z0-9-]+$/.test(key));
  const card=JSON.parse(execFileSync(process.execPath,["scripts/ufc-prep-snapshot.mjs","https://www.ufc.com/"+key],
    {timeout:35000,env:{PATH:process.env.PATH,NODE_EXTRA_CA_CERTS:process.env.NODE_EXTRA_CA_CERTS,
      HTTPS_PROXY:process.env.HTTPS_PROXY,NODE_USE_ENV_PROXY:process.env.NODE_USE_ENV_PROXY}}));
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Chicago"}).format(new Date(card.startsAt)).replaceAll("-","");
  const espn=JSON.parse(await bytes("https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates="+day));
  const proof=reconcileCard(row,card,espn.events);
  const {assets,header}=row.payload;
  let thumbs=0,portraits=0;
  for(const a of assets) {
    for(const role of ["thumb","spotlight"]) {
      if(!a[role+"_ready"]) continue;
      const path=a[role+"_path"];
      if(/^\/assets\/fighters\/[a-z0-9-]+-(thumb|spotlight)\.webp$/.test(path)) {
        const live=await bytes("https://the.hq-app.workers.dev"+path);
        assert(live.length>1024&&live.toString("ascii",8,12)==="WEBP"&&digest(live)===digest(readFileSync("public"+path)),"Review local media delivery");
      } else {
        assert(role==="thumb" && /^https:\/\/a\.espncdn\.com\/i\/headshots\/mma\/players\/full\/\d+\.png$/.test(path));
        const img=await bytes(path);
        assert(img.length>1024&&img.toString("hex",0,8)==="89504e470d0a1a0a","Invalid ESPN image");
      }
      if(role==="thumb") thumbs++; else portraits++;
    }
  }
  if(header?.verified) {
    assert.equal(header.path,row.event_id+"/event-header");
    assert(/^ufc-[a-z0-9-]+\/event-header$/.test(header.path));
    const body=await bytes("https://"+project+".supabase.co/storage/v1/object/public/pick-event-headers/"+header.path);
    assert.equal(digest(body),header.digest,"Header delivery mismatch");
    proof.header=header.digest;
  } else if(row.payload.header_source?.reviewed) throw Error("Approved header has no delivery proof");
  return {...proof,thumbs,portraits};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const project=process.env.SUPABASE_PROJECT_ID;
  assert(/^[a-z0-9]{20}$/.test(project));
  const query=`select source_event_key,starts_at,event_id,payload from public.ufc_pick_prep_packages p
    where starts_at>now() and payload->>'coverage'='selected' and not exists
    (select from public.pick_events e where e.event_id=p.event_id) order by starts_at limit 1`;
  const r=await fetch("https://api.supabase.com/v1/projects/"+project+"/database/query",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(20000),
    headers:{Authorization:"Bearer "+process.env.SUPABASE_ACCESS_TOKEN,"Content-Type":"application/json"},
    body:JSON.stringify({query})});
  assert(r.ok,"Selected package query failed");
  const rows=await r.json();
  assert(Array.isArray(rows));
  const proof=rows.length?await checkSelected(rows[0],project):{status:"no selected unpublished card"};
  writeFileSync("ufc-prep-evidence.json",JSON.stringify({observed:new Date().toISOString(),sha:process.env.GITHUB_SHA,...proof}));
  console.log("UFC read-only reconciliation",proof);
}
