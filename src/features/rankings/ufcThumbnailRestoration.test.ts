import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isUniversalThumbnail } from "./fighterPhotoProcessing";

describe("PR 5 thumbnail restoration", () => {
  it("serves each reviewed crop losslessly and skips legacy edge processing", () => {
    const seen = new Set<string>();
    for (let batch = 1; batch <= 15; batch++) {
      const id = String(batch).padStart(2, "0");
      const rows = JSON.parse(readFileSync(`docs/audits/ufc-media-pr5/${id}.json`, "utf8"));
      for (const row of rows) {
        if (row.status !== "upgraded") continue;
        const src = `/assets/fighters/${row.slug}-thumb.webp`;
        const file = readFileSync(`public${src}`);
        expect(seen.has(src), src).toBe(false);
        seen.add(src);
        expect(isUniversalThumbnail(src), src).toBe(true);
        expect(createHash("sha256").update(file).digest("hex"), src).toBe(row.outputSha256);
        expect(file.toString("ascii", 12, 16), src).toBe("VP8L");
        const bits = file.readUInt32LE(21);
        const width = (bits & 0x3fff) + 1;
        const height = ((bits >>> 14) & 0x3fff) + 1;
        expect(width, src).toBeGreaterThanOrEqual(320);
        expect(height, src).toBe(width);
        expect([width, height], src).toEqual(row.outputSize);
        expect((bits >>> 28) & 1, src).toBe(1);
      }
    }
    expect(seen.size).toBe(256);
  });
});
