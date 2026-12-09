import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { resolveRichPreview } from "./previewModel";
import { previewCardImagePath } from "./previewCard";
describe("CROWNS launch share",()=>{
  it("serves only the exact approved flattened PNG and metadata for shared CROWNS URLs",()=>{
    const catalog = {version:2 as const,fighters:[],games:[],fighterAssets:{}};
    for (const path of ["/crowns","/crowns/","/crowns?share=fresh"]) {
      const preview=resolveRichPreview(new URL(path,"https://the.hq-app.workers.dev"),catalog);
      expect(preview).toMatchObject({kind:"crowns",title:"CROWNS has arrived to The HQ.",description:"",canonicalPath:"/crowns"});
      expect(previewCardImagePath(preview)).toBe("/assets/share/crowns-launch-preview-v1.png");
    }
    const png=readFileSync("public/assets/share/crowns-launch-preview-v1.png");
    expect(png.readUInt32BE(16)).toBe(1200);expect(png.readUInt32BE(20)).toBe(630);
    expect(createHash("sha256").update(png).digest("hex")).toBe("0cefa599c260eddee46a9bbd72f18be641d9ccd9474c4e2494972438e2941cba");
    const routes=JSON.parse(readFileSync("wrangler.jsonc","utf8")).assets.run_worker_first;
    expect(routes).toContain("/crowns");expect(routes).toContain("/crowns/");
  });
});
