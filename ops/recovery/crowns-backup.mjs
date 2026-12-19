// Owner SDK only. Both roots must be private directories on encrypted volumes.
// Never write a session, signed URL, inventory or artwork into the repository.
import {createHash,randomUUID} from "node:crypto";
import {mkdir,readFile,writeFile,link,unlink,realpath,stat} from "node:fs/promises";
import {join,resolve,dirname,sep} from "node:path";
import {derivativePath} from "../../scripts/crowns-derivative-manifest.mjs";
const digest=(b,alg="sha256")=>createHash(alg).update(b).digest("hex");
async function privateDir(path) {
  if (await realpath(path)!==path || ((await stat(path)).mode & 0o077)) throw Error("Private directory required");
}
async function save(root,path,get,check) {
  const file=join(root,path);
  let dir=root;
  for(const name of path.split("/").slice(0,-1)){
    dir=join(dir,name);
    await mkdir(dir,{recursive:true,mode:0o700});
    await privateDir(dir);
  }
  let data;
  try {
    if(await realpath(file)!==file || ((await stat(file)).mode & 0o077)) throw Error("Unsafe file");
    data=await readFile(file);
  } catch(e) {
    if(e.code!=="ENOENT") throw e;
    data=await get();
    check(data);
    const temp=join(dirname(file),randomUUID());
    await writeFile(temp,data,{flag:"wx",mode:0o600,flush:true});
    try {await link(temp,file);} finally {await unlink(temp);}
    data=await readFile(file);
  }
  check(data);
  return data;
}
export async function backupArtwork(client,snapshot,backup,restore,maxBytes) {
  backup=resolve(backup); restore=resolve(restore);
  await privateDir(backup); await privateDir(restore);
  if([backup,restore].some(p=>p.startsWith(process.cwd()+sep)||p===process.cwd()) ||
    (backup+sep).startsWith(restore+sep)||(restore+sep).startsWith(backup+sep)) throw Error("Separate external roots required");
  const rows=snapshot.objects;
  if(!rows.length || new Set(rows.map(x=>x.path)).size!==rows.length ||
     rows.some(x=>!derivativePath(x.path,"thumb") || !x.version || typeof x.referenced!=="boolean" ||
       !Number.isSafeInteger(x.bytes)||x.bytes<=0 || !/^[0-9a-f]{32}$/.test(x.etag))) throw Error("Incomplete snapshot");
  const bytes=rows.reduce((n,x)=>n+x.bytes,0);
  if(!Number.isSafeInteger(maxBytes)||bytes>maxBytes) throw Error("Backup exceeds budget");
  async function record(root,path,value){
    const data=Buffer.from(JSON.stringify(value));
    await save(root,path,async()=>data,b=>{if(!b.equals(data)) throw Error("Snapshot changed");});
  }
  await record(backup,"snapshot.json",snapshot);
  const bucket=client.storage.from("crowns-card-assets");
  const objects=[];
  for(const row of rows){
    const data=await save(backup,row.path,async()=>{
      const result=await bucket.download(row.path);
      if(result.error || !result.data) throw Error("Owner download interrupted");
      return Buffer.from(await result.data.arrayBuffer());
    },b=>{
      // Simple Storage ETag is a transfer check only. Never use it for authorization.
      if(b.length!==row.bytes || digest(b,"md5")!==row.etag) throw Error("Source mismatch");
    });
    objects.push({...row,sha256:digest(data)});
  }
  const inventory={objects};
  await record(backup,"inventory.json",inventory);
  for(const row of objects){
    const data=await readFile(join(backup,row.path));
    const check=b=>{if(b.length!==row.bytes || digest(b)!==row.sha256) throw Error("Restore mismatch");};
    check(data);
    await save(restore,row.path,async()=>data,check);
  }
  await record(restore,"inventory.json",inventory);
  return {count:objects.length,bytes,inventorySha256:digest(JSON.stringify(inventory))};
}
