// Local build inputs only. Publish neither the build nor its source inventory here.
import {writeFile,rename,readFile} from "node:fs/promises";
import {randomUUID,createHash} from "node:crypto";
import {join} from "node:path";
export async function prepareBuild(directory, inventory, transfer, rollback=false) {
  const enabled=!rollback;
  if (enabled) {
    const manifest=await readFile(join(directory,"approved-pairs.json"));
    if (!transfer || transfer.manifestSha256!==createHash("sha256").update(manifest).digest("hex") ||
        transfer.verified!==inventory.objects.filter(x=>x.referenced).length*2 || !transfer.verified)
      throw Error("Unverified release");
  }
  const target=join(directory,"delivery.env");
  const pending=target+"."+randomUUID();
  await writeFile(pending,"VITE_CROWNS_DERIVATIVES="+enabled+"\n",{flag:"wx",mode:0o600});
  await rename(pending,target);
}
