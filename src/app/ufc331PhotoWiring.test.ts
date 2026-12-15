import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fighterSpotlightPath } from "../features/picks/fighterSpotlightAssets";

const thumbnails = readFileSync("src/features/picks/FighterThumbnail.tsx", "utf8");


describe("UFC 331 fight-week photo wiring", () => {
  it("wires Ryan Gandra and Ozzy Diaz into the Picks fighter thumbnails", () => {
    expect(thumbnails).toContain('["ryan-gandra", "https://a.espncdn.com/i/headshots/mma/players/full/5291085.png"]');
    expect(thumbnails).toContain('["ozzy-diaz", "https://a.espncdn.com/i/headshots/mma/players/full/4944080.png"]');
  });

  it("uses the reviewed Steveson cutout and never substitutes a headshot for Sharaf", () => {
    expect(fighterSpotlightPath("gable-steveson")).toBe("/assets/fighters/gable-steveson-spotlight.webp");
    expect(fighterSpotlightPath("sean-sharaf")).toBeUndefined();

  });
});
