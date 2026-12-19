// Inject an authenticated client with existing owner permissions. No credential handling here.
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {checkDerivativePair} from "../../scripts/crowns-derivative-manifest.mjs";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

export async function stagePreviews(client, directory, inventory, maxBytes, approveBatch) {
  const manifest = await readFile(join(directory,"approved-pairs.json"));
  const pairs = JSON.parse(manifest.toString("utf8"));
  const expected = new Map(inventory.objects.filter(x=>x.referenced===true).map(x=>[x.path,x.sha256]));
  let bytes=0;
  if (!expected.size || !Number.isSafeInteger(maxBytes) || maxBytes<=0) throw Error("Missing scope or budget");
  for (const row of pairs) {
    if (expected.get(row.source)!==row.sha256 || !checkDerivativePair(row.source,row.sha256,row.previews))
      throw Error("Invalid or stale source mapping");
    expected.delete(row.source);
    for (const item of row.previews) {
      const file=await readFile(join(directory,item.path));
      if (hash(file)!==item.sha256 || file.length!==item.bytes) throw Error("Local preview mismatch");
      bytes+=file.length;
    }
  }
  if (expected.size || bytes>maxBytes) throw Error("Incomplete coverage or insufficient headroom");
  const bucket=client.storage.from("crowns-card-assets");
  let created=0;
  const manifestSha256=hash(manifest);
  for (const [index,row] of pairs.entries()) {
    // One canary pair, then at most ten source faces between inventory checks.
    if (index===0 || (index-1)%10===0) {
      const next=index===0?1:Math.min(10,pairs.length-index);
      if (typeof approveBatch!=="function" ||
          await approveBatch({manifestSha256,verified:index*2,next,bytes,created})!==true)
        throw Error("Batch approval missing");
    }
    for (const item of row.previews) {
      const file=await readFile(join(directory,item.path));
      if (hash(file)!==item.sha256) throw Error("Preview changed");
      const upload=await bucket.upload(item.path,file,{contentType:item.mime,upsert:false});
      if (upload.error && Number(upload.error.statusCode)!==409 && upload.error.error!=="Duplicate")
        throw Error("Upload interrupted");
      if (!upload.error) created++;
      const {data,error}=await bucket.download(item.path);
      if (error || !data || hash(new Uint8Array(await data.arrayBuffer()))!==item.sha256)
        throw Error("Remote preview mismatch");
    }
  }
  return {created,verified:pairs.length*2,bytes,manifestSha256:hash(manifest)};
}
