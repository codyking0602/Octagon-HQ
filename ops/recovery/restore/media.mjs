// File names on disk are hashes. Never interpret an object name as a local path.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,copyFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function identity(row){
 assert(row.bucket_id && row.name && row.id && row.version && Number.isSafeInteger(row.bytes) && row.bytes>0);
 return hash(JSON.stringify([row.bucket_id,row.name,row.id,row.version,row.bytes,row.etag]));
}
export function check(row,bytes){
 assert.equal(bytes.length,row.bytes);
 assert.equal(hash(bytes),row.sha256);
}
async function sync(){
 const rows=JSON.parse(readFileSync('new/objects.json'));
 const old=new Map((existsSync('previous/manifest.json')?JSON.parse(readFileSync('previous/manifest.json')):[]).map(x=>[identity(x),x]));
 const needed=rows.filter(x=>!old.has(identity(x)));
 const total=items=>items.reduce((n,r)=>n+r.bytes,0);
 assert(rows.length && total(rows)<650000000);
 assert(total(needed)<(process.env.SEED==='yes'?460000000:65000000),'Incremental budget exceeded');
 mkdirSync('new/media');
 let headers;
 if(needed.length){
  const r=await fetch('https://api.supabase.com/v1/projects/rvbspcjvebgwqzssayts/api-keys?reveal=true',
   {headers:{Authorization:'Bearer '+process.env.SUPABASE_ACCESS_TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)});
  assert(r.ok);
  const keys=await r.json();
  const key=keys.find(k=>k.type==='secret'&&!k.disabled&&k.api_key)??keys.find(k=>k.type==='legacy'&&/service[_-]?role/i.test(k.name??'')&&k.api_key);
  assert(key);
  headers={apikey:key.api_key,...(key.type==='legacy'?{Authorization:'Bearer '+key.api_key}:{})};
 }
 const queue=[...rows];
 async function worker(){
  while(queue.length){
   const x=queue.pop(), id=identity(x),dest='new/media/'+id;
   if(old.has(id)){
    x.sha256=old.get(id).sha256;
    copyFileSync('previous/media/'+id,dest);
   }else{
    const parts=[x.bucket_id,...x.name.split('/')];
    assert(parts.every(p=>p && p!=='.' && p!=='..'));
    const r=await fetch('https://rvbspcjvebgwqzssayts.supabase.co/storage/v1/object/authenticated/'+parts.map(encodeURIComponent).join('/'),
     {headers,redirect:'error',signal:AbortSignal.timeout(30000)});
    assert(r.ok,'Media HTTP '+r.status);
    const bytes=Buffer.from(await r.arrayBuffer());
    const expected=x.etag.replaceAll('"','');
    const observed=r.headers.get('etag')?.replace(/^W\//,'').replaceAll('"','');
    assert(observed===expected,'Storage ETag mismatch');
    if(/^[0-9a-f]{32}$/.test(expected))assert(createHash('md5').update(bytes).digest('hex')===expected,'Invalid media content');
    x.sha256=hash(bytes);
    writeFileSync(dest,bytes);
   }
   check(x,readFileSync(dest));
  }
 }
 await Promise.all(Array.from({length:4},worker));
 writeFileSync('new/manifest.json',JSON.stringify(rows));
 console.log(JSON.stringify({objects:rows.length,bytes:total(rows),newBytes:total(needed)}));
}
if(process.argv[2]==='sync')await sync();
if(process.argv[2]==='verify'){
 const rows=JSON.parse(readFileSync('restored/manifest.json'));
 assert.deepEqual(rows.map(({sha256,...x})=>x),JSON.parse(readFileSync('restored/objects.json')));
 for(const row of rows)check(row,readFileSync('restored/media/'+identity(row)));
}
if(process.argv[2]==='test'){
 const r={bucket_id:'a',name:'../b',id:'u',version:'v',bytes:1,etag:'a',sha256:hash('a')};
 assert.match(identity(r),/^[0-9a-f]{64}$/);
 assert.notEqual(identity(r),identity({...r,version:'v2'}));
 assert.throws(()=>check(r,Buffer.from('b')));
 check(r,Buffer.from('a'));
}
