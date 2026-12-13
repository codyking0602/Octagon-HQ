// Existing poster refresh owns delivery. Prep supplies the reviewed publisher
// page, original fingerprint and crop approval. Only private prep is updated.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isPosterReleaseCandidate } from "./numbered-ufc-countdown-poster-source.mjs";

const project=process.env.SUPABASE_PROJECT_ID;
const token=process.env.SUPABASE_ACCESS_TOKEN;
if (!/^[a-z0-9]{20}$/.test(project??"") || !token) throw Error("Missing project configuration");
const management="https://api.supabase.com/v1/projects/"+project;
const bucket="https://"+project+".supabase.co/storage/v1/object/";
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const request=(url,options={})=>fetch(url,{redirect:"error",signal:AbortSignal.timeout(25000),...options});
async function api(path,options={}) {
  const result=await request(management+path,{headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...options});
  if (!result.ok) throw Error("Management request failed: "+result.status);
  return result.json();
}
const sql=query=>api("/database/query",{method:"POST",body:JSON.stringify({query})});
const query=`select prep_id,event_id,event_name,updated_at,payload->'header_source' as art,payload->'header' as header
  from public.ufc_pick_prep_packages p
  where p.starts_at>now() and p.payload->>'coverage'='selected'
    and not exists(select from public.pick_events e where e.event_id=p.event_id)
  order by starts_at limit 1`;
const [row]=await sql(query);
if (!row?.art) {
  console.log("No selected package with reviewed MMA Mania art yet.");
  process.exit(0);
}
const {art,event_id:id}=row;
if (!/^ufc-[a-z0-9-]+$/.test(id) || art.event_id!==id || art.reviewed!==true
  || !/^https:\/\/www\.mmamania\.com\/ufc-strikeforce-posters\/\d+\/[a-z0-9-]+$/.test(art.article)
  || !/^https:\/\/platform\.mmamania\.com\/wp-content\/uploads\/[\w./-]+\.(?:jpg|jpeg|png|webp)$/i.test(art.src)
  || !/^[a-f0-9]{64}$/.test(art.sha256)) throw Error("Invalid reviewed poster binding");
const path=id+"/event-header";
const object="pick-event-headers/"+path;
async function delivered() {
  const res=await request(bucket+"public/"+object+"?review="+art.sha256+"&time="+Date.now());
  if (!res.ok) {
    if ([400,404].includes(res.status)) return null;
    throw Error("Header readback unavailable");
  }
  return digest(Buffer.from(await res.arrayBuffer()));
}
const existing=await delivered();
if (existing && row.header?.verified && row.header.path===path
  && row.header.digest===existing && row.header.original===art.sha256) {
  console.log(id,"verified existing header",existing);
  process.exit(0);
}
const article=await request(art.article);
const html=await article.text();
const title=html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i)?.[1]??"";
if (!article.ok || !isPosterReleaseCandidate(art.article,title,art.src) || !html.includes(art.src))
  throw Error("Poster article no longer confirms source");
const headline=title.toLowerCase();
const number=row.event_name.match(/^UFC (\d+)\b/)?.[1];
const pair=row.event_name.split(":").at(-1).split(/\s+vs\.?\s+/i).map(part=>part.trim().split(/\s+/).at(-1).toLowerCase());
if ((number && !headline.includes("ufc "+number)) || pair.length!==2
  || !pair.every(name=>name.length>1 && (headline+" "+art.article).includes(name)))
  throw Error("Headline or article does not match both headliners");
const photo=await request(art.src);
const bytes=Buffer.from(await photo.arrayBuffer());
if (!photo.ok || digest(bytes)!==art.sha256) throw Error("Publisher original changed");
const dir=mkdtempSync(join(tmpdir(),"hq-art-"));
const src=join(dir,"source.jpg"),out=join(dir,"header.webp");
writeFileSync(src,bytes);
if (art.layout==="native-wide") {
  // Already composed by the publisher. Do not stretch, redraw or trim faces.
  const [w,h]=execFileSync("identify",["-format","%w %h",src]).toString().split(" ").map(Number);
  if (w<1200 || Math.abs(w/h-1672/941)>.01) throw Error("Reviewed layout needed");
  execFileSync("convert",[src,"-resize","1672x941^","-gravity","center","-extent","1672x941","-quality","94",out]);
} else {
  execFileSync("bash",["scripts/ufc-header.sh",src,out]);
}
const webp=readFileSync(out);
if (execFileSync("identify",["-format","%m %wx%h",out]).toString()!=="WEBP 1672x941"
  || webp.length<30000 || webp.length>2000000) throw Error("Header validation failed");
const hash=digest(webp);
if (existing && existing!==hash) throw Error("Preserving a different existing header");
if (!existing) {
  const keys=await api("/api-keys?reveal=true");
  const key=keys.find(k=>k.type==="secret" && !k.disabled && k.api_key)
    ?? keys.find(k=>k.type==="legacy" && /service[_-]?role/i.test(k.name) && k.api_key);
  if (!key) throw Error("No Storage service credentials");
  const upload=await request(bucket+object,{method:"POST",body:webp,headers:{
    apikey:key.api_key,...(key.type==="legacy"?{Authorization:"Bearer "+key.api_key}:{}),
    "Content-Type":"image/webp","x-upsert":"false",
  }});
  if (!upload.ok) throw Error("Header upload failed: "+upload.status);
}
if (await delivered()!==hash) throw Error("Public header differs from reviewed output");
const header={path,width:1672,height:941,verified:true,digest:hash,original:art.sha256};
if (!/^[0-9a-f-]{36}$/.test(row.prep_id) || !/^[\d+:. T-]+Z?$/.test(row.updated_at)) throw Error("Invalid prep revision");
const updated=await sql(`update public.ufc_pick_prep_packages set payload=jsonb_set(payload,'{header}','${JSON.stringify(header)}'::jsonb),updated_at=now()
  where prep_id='${row.prep_id}' and updated_at='${row.updated_at}' and payload->>'coverage'='selected'
  and not exists(select from public.pick_events e where e.event_id='${id}') returning prep_id`);
if (updated.length!==1 || (await sql(query))[0]?.header?.digest!==hash) throw Error("Concurrent change, retry on next refresh");
console.log(id,"header verified",hash);
