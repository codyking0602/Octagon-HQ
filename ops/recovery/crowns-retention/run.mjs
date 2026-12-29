import assert from 'node:assert/strict';
function verify(group,row){
 assert(row && row.protected===false && row.mature===true && row.source===group.source);
 assert(row.inventory.length<=3);
 for(const item of row.inventory){
  assert(group.expected.some(x=>x.name===item.name && x.version===item.version && x.id===item.id && x.bytes===item.bytes));
 }
 return row.inventory;
}
const mode=process.argv[2];
if(mode==='--test'){
 const item={name:'a',version:'b',id:'c',bytes:'4'};
 const group={source:'a',expected:[item]};
 const row={source:'a',protected:false,mature:true,inventory:[item]};
 assert.deepEqual(verify(group,row),[item]);
 for(const change of [{protected:true},{mature:false},{inventory:[{...item,id:'z'}]},{inventory:[{...item,version:'z'}]}])
  assert.throws(()=>verify(group,{...row,...change}));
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

 const groups=await sql('select g as work from private.crowns_gc_tick() g');
 assert(groups.length<=4);
 let removed=0;
 if(groups.length){
  const keys=await api('/api-keys?reveal=true');
  const key=keys.find(k=>k.type==='secret'&&!k.disabled&&k.api_key)??keys.find(k=>k.type==='legacy'&&/service[_-]?role/i.test(k.name??'')&&k.api_key);
  assert(key,'Missing storage credential');

  for(const {work} of groups){
   assert(/^(cards|variants)\/[0-9]+\/(front|back)-[a-f0-9-]{36}\.(png|jpg|webp|avif)$/.test(work.source));
   const check=()=>sql("select * from private.crowns_gc_inventory where source='"+work.source+"'");
   for(const item of work.expected){
    const [row]=await check();
    if(!row || !verify(work,row).some(x=>x.name===item.name)) continue;
    const path=item.name;
   const r=await request('https://'+project+'.supabase.co/storage/v1/object/crowns-card-assets',{method:'DELETE',headers:{apikey:key.api_key,...(key.type==='legacy'?{Authorization:'Bearer '+key.api_key}:{}),'Content-Type':'application/json'},body:JSON.stringify({prefixes:[path]})});
   assert(r.ok,'Storage deletion HTTP '+r.status);

    removed++;
   }
   assert.equal((await check()).length,0);
   await sql("update private.crowns_gc set finished=now() where source='"+work.source+"' and claimed is not null and not exists(select from private.crowns_gc_inventory where source='"+work.source+"') returning 1");
  }
 }
 const counts=await sql('select count(*)::int as families,count(*) filter(where protected)::int as referenced from private.crowns_gc_inventory');
 console.log(JSON.stringify({families:groups.length,removed,counts}));
}
