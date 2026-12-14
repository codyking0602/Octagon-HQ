import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
const sha=process.env.GITHUB_SHA;
const repo=process.env.GITHUB_REPOSITORY;
assert.match(sha,/^[a-f0-9]{40}$/);
assert.equal(repo,"codyking0602/Octagon-HQ");
const ref=process.env.SUPABASE_PROJECT_ID;
assert.match(ref,/^[a-z0-9]{20}$/);
const api=async url=>{
  const r=await fetch("https://api.github.com/repos/"+repo+url,{headers:{Authorization:"Bearer "+process.env.GH_TOKEN,Accept:"application/vnd.github+json"}});
  assert.ok(r.ok,"GitHub verification unavailable: "+r.status);
  return r.json();
};
const expected=["Validate V2","Deploy Cloudflare Frontend","Deploy Supabase Backend","Verify Live Frontend Delivery","Verify Generalized Daily Backend","Sync Canonical What's New Models","Verify Live Notification Flow"];
let ready=false;
for(let i=0;i<52;i++){
  const main=await api("/branches/main");
  assert.equal(main.commit.sha,sha,"Main advanced; do not publish from a stale release");
  const marker=await fetch("https://the.hq-app.workers.dev/deployment.json?reveal="+Date.now(),{cache:"no-store"});
  const exact=marker.ok&&(await marker.json()).sha===sha;
  const runs=(await api("/actions/runs?branch=main&head_sha="+sha+"&per_page=100")).workflow_runs;
  const missing=expected.filter(name=>!runs.some(r=>r.name===name&&r.status==="completed"&&r.conclusion==="success"));
  if(exact&&!missing.length){ready=true;break;}
  console.log("Awaiting exact production proof: "+[...(!exact?["live marker"]:[]),...missing].join(", "));
  await new Promise(resolve=>setTimeout(resolve,30000));
}
assert.ok(ready,"No verified production release; no broadcast sent");
const kr=await fetch("https://api.supabase.com/v1/projects/"+ref+"/api-keys?reveal=true",{headers:{Authorization:"Bearer "+process.env.SUPABASE_ACCESS_TOKEN}});
assert.ok(kr.ok);
const keys=await kr.json();
const key=keys.find(k=>k.type==="secret"&&k.api_key&&k.disabled!==true)?.api_key??keys.find(k=>k.type==="legacy"&&/service[_-]?role/i.test(k.name??""))?.api_key;
assert.ok(key);
console.log("::add-mask::"+key);
const client=createClient("https://"+ref+".supabase.co",key,{auth:{autoRefreshToken:false,persistSession:false}});
async function rpc(name,body={}) {
  const {data,error}=await client.rpc(name,body);
  if(error)throw Error(name+": "+error.message);
  return data;
}
const existing=await rpc("ufc_reveal_broadcasts");
if(existing.some(x=>x.id==="ufc-335-v2")) {console.log("Inaugural combined edition already published; no duplicate push");process.exit(0);}
const draft=await rpc("preview_ufc_reveal");
assert.equal(draft.edition.id,"ufc-335-v2");
assert.ok(draft.edition.changes.some(x=>x.slug==="diego-lopes"&&x.rank===66&&x.ovr===85));
assert.ok(draft.edition.skcs.some(x=>x.slug==="damian-pinas"&&x.previousRank===7&&x.rank===4));
assert.ok(draft.edition.skcs.some(x=>x.slug==="bilal-hasan"&&x.previousRank===4&&x.rank===7));
assert.equal((await api("/branches/main")).commit.sha,sha);
const finalMarker=await fetch("https://the.hq-app.workers.dev/deployment.json?reveal="+Date.now(),{cache:"no-store"});
assert.ok(finalMarker.ok);assert.equal((await finalMarker.json()).sha,sha);
const result=await rpc("publish_ufc_reveal",{p_token:draft.token});
assert.equal(result.id,"ufc-335-v2");
assert.equal(result.created,true);
const replay=await rpc("publish_ufc_reveal",{p_token:draft.token});
assert.equal(replay.created,false);assert.equal(replay.notifications,0);
const published=await rpc("ufc_reveal_broadcasts");
assert.deepEqual(published.find(x=>x.id==="ufc-335-v2"),draft.edition);
console.log(JSON.stringify(result));
