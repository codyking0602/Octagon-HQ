import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { allTime } from "./rankingModel";

describe("ranked profile media roles", () => {
  it("uses the canonical dedicated profile filename for every ranked fighter", () => {
    for (const fighter of allTime) {
      expect(fighter.profileUrl, fighter.slug).toBe("/assets/fighters/" + fighter.slug + ".webp");
    }
  });

  it.each([["rafael-dos-anjos.webp","bf69fcf5d2ddec3a6698c6058a3e1dd3b566710e"],["natalia-silva.webp","4dc6c27cd4f6d853cdd3c5257695d17539b67215"],["diego-lopes.webp","196e5f498b81a203046a97e71458ddcdb362e4dd"]])("preserves the selected profile bytes for %s", (name, sha) => {
    const data = readFileSync("public/assets/fighters/" + name);
    const blob = createHash("sha1").update("blob " + data.length + "\0").update(data).digest("hex");
    expect(blob).toBe(sha);
  });
});
