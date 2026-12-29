import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const approved=JSON.parse(readFileSync(new URL('./approved.json',import.meta.url),'utf8'));
assert.equal(approved.length,26);
assert.equal(approved.reduce((s,x)=>s+Number(x.bytes),0),49252649);
assert.equal(new Set(approved.map(x=>x.name)).size,26);
for(const x of approved) assert(/^(cards|variants)\/\d+\/(front|back)-[0-9a-f-]{36}\.(png|jpg|webp)$/.test(x.name)&&x.id&&x.version);
const lit=s=>"'"+s.replaceAll("'","''")+"'";
const names=approved.map(x=>lit(x.name)).join(',');
const refs="select unnest(array[front_path,back_path]) p from public.crowns_cards union select unnest(array[front_path,back_path]) from public.crowns_variants union select unnest(array[front_path,back_path]) from public.crowns_member_cards union select unnest(array[front_path,back_path]) from public.crowns_member_variants";
const inventory="with refs as ("+refs+") select name,id,version,(metadata->>'size')::bigint bytes,exists(select 1 from refs where p=o.name or p like '%/'||o.name) referenced from storage.objects o where bucket_id='crowns-card-assets' and name in ("+names+") order by name";
export function verify(rows){
 assert(Array.isArray(rows));
 for(const row of rows){
  const x=approved.find(x=>x.name===row.name);
  assert(x&&row.id===x.id&&row.version===x.version&&Number(row.bytes)===Number(x.bytes)&&row.referenced===false,'Object changed or referenced; stop');
 }
 return rows.map(x=>x.name);
}
const mode=process.argv[2];
if(mode==='--test'){
 const rows=approved.map(x=>({...x,referenced:false}));
 assert.equal(verify(rows).length,26);
 assert.throws(()=>verify([{...rows[0],referenced:true}]));
 assert.throws(()=>verify([{...rows[0],version:'changed'}]));
 assert.throws(()=>verify([{...rows[0],name:'unknown'}]));
 assert.deepEqual(verify([]),[]);
 console.log('Offline guards passed'); 
}else{
 assert(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REF==='refs/heads/main'&&mode==='--apply');
 const project=process.env.SUPABASE_PROJECT_ID, token=process.env.SUPABASE_ACCESS_TOKEN;
 assert(project==='rvbspcjvebgwqzssayts'&&token);
 const root='https://api.supabase.com/v1/projects/'+project;
 const request=(url,options)=>fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000),...options});
 async function api(path,options={}){
  const r=await request(root+path,{headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...options});
  assert(r.ok,'Management HTTP '+r.status);return r.json();
 }
 const sql=query=>api('/database/query',{method:'POST',body:JSON.stringify({query})});
 const counts=async()=>await sql("select count(*)::int objects,coalesce(sum((metadata->>'size')::bigint),0) bytes from storage.objects where bucket_id='crowns-card-assets'");
 const before=await counts();
 const initial=verify(await sql(inventory));
 if(initial.length){
  const keys=await api('/api-keys?reveal=true');
  const key=keys.find(k=>k.type==='secret'&&!k.disabled&&k.api_key)??keys.find(k=>k.type==='legacy'&&/service[_-]?role/i.test(k.name??'')&&k.api_key);
  assert(key,'Missing storage credential');
  // Recheck each exact original immediately before removal; no wildcard deletion.
  for(const path of initial){
   const pending=verify(await sql(inventory));
   if(!pending.includes(path))continue;
   const r=await request('https://'+project+'.supabase.co/storage/v1/object/crowns-card-assets',{method:'DELETE',headers:{apikey:key.api_key,...(key.type==='legacy'?{Authorization:'Bearer '+key.api_key}:{}),'Content-Type':'application/json'},body:JSON.stringify({prefixes:[path]})});
   assert(r.ok,'Storage deletion HTTP '+r.status);
   assert(!verify(await sql(inventory)).includes(path),'Object still present');
  }
 }
 assert.equal(verify(await sql(inventory)).length,0);
 console.log(JSON.stringify({approved:26,remaining:0,bytes:49252649,before,after:await counts()}));
}
