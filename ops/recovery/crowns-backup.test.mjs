// @vitest-environment node
import {test} from "vitest";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {backupArtwork} from "./crowns-backup.mjs";
test("owner backup resumes without refetch, restores unreferenced files and rejects drift",async()=>{
  const root=()=>mkdtemp(join(tmpdir(),"crowns-test-"));
  const backup=await root(),restore=await root();
  const data=Buffer.from("private synthetic fixture");
  const objects=[1,2].map(i=>({path:"cards/"+i+"/front-6829b897-8ec5-4a6e-9e82-dc84769e2477.png",
    version:String(i),referenced:i===1,bytes:data.length,etag:createHash("md5").update(data).digest("hex")}));
  let requests=0;
  const client={storage:{from:()=>({download:async()=>++requests===2?{error:true}:{data:new Blob([data])}})}};
  const run=(budget=100)=>backupArtwork(client,{objects},backup,restore,budget);
  await assert.rejects(run(1),/budget/);
  await assert.rejects(run(),/interrupted/);
  assert.equal((await run()).count,2);
  assert.deepEqual(await readFile(join(restore,objects[1].path)),data);
  await run();
  assert.equal(requests,3);
  await writeFile(join(restore,objects[0].path),"broken");
  await assert.rejects(run(),/Restore mismatch/);
  objects[1].version="changed";
  await assert.rejects(run(),/Snapshot changed/);
  objects[1].version="2";
  await writeFile(join(backup,objects[0].path),"broken");
  await assert.rejects(run(),/Source mismatch/);
});
