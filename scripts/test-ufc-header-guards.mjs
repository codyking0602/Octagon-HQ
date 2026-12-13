import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const id="ufc-336-joshua-van-vs-manel-kape-2027-01-30";
const art={event_id:id,reviewed:true,article:'https://www.mmamania.com/ufc-strikeforce-posters/490633/pic-ufc-336-poster-drops-for-van-vs-kape-title-fight-in-toronto',src:"https://platform.mmamania.com/wp-content/uploads/sites/110/2026/12/336.jpg",sha256:'a'.repeat(64)};
const row={art,event_id:id,event_name:'UFC 336: Van vs Kape'};
async function run(pkg,title="UFC 336 Van vs Kape poster") {
  const priorFetch=globalThis.fetch;
  const priorEnv=process.env;
  process.env={...priorEnv,SUPABASE_PROJECT_ID:'a'.repeat(20),SUPABASE_ACCESS_TOKEN:'test-only'};
  globalThis.fetch=async(url,opts={})=>{
    if(url.endsWith('/database/query') && JSON.parse(opts.body).query.startsWith('select '))return Response.json([pkg]);
    if(url.includes('/object/public/'))return new Response('public bytes');
    if(url===art.article)return new Response('<meta property="og:title" content="'+title+'">'+art.src);
    if(url===art.src)return new Response('altered source');
    throw Error('Unexpected administrative access or network call');
  };
  try {
    await import(pathToFileURL(resolve("scripts/prepare-ufc-header.mjs")).href+'?test='+crypto.randomUUID());
  }finally{globalThis.fetch=priorFetch;process.env=priorEnv}
}
test("rejects unreviewed or substituted source before credential lookup",async()=>{
  for(const change of [{reviewed:false},{event_id:"ufc-335"},{src:"https://example.com/fake.jpg"}]){
    await assert.rejects(run({...row,art:{...art,...change}}),/Invalid reviewed poster binding/);
  }
  await assert.rejects(run(row,"Fan art UFC 336 poster"),/no longer confirms/);
  await assert.rejects(run(row,"UFC 335 poster"),/does not match/);
  await assert.rejects(run(row),/Publisher original changed/);
});
