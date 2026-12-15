import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fighterSpotlightPath, localFighterSpotlightPath } from "../features/picks/fighterSpotlightAssets";
import { shanesWatchlist } from "../features/home/shanesWatchlist";

describe("dedicated Fight Spotlight and Rankings Reveal assets", () => {
  it.each(shanesWatchlist.fighters)("resolves a local spotlight for $name", fighter => {
    const source = localFighterSpotlightPath(fighter.id);
    expect(source).toBe("/assets/fighters/" + fighter.id + "-spotlight.webp");
    expect(existsSync("public" + source)).toBe(true);
    expect(fighterSpotlightPath(fighter.id)).toBe(source);
    // SKCS must also have a real local universal headshot, independent of the cutout.
    expect(fighter.photoUrl).toMatch(new RegExp("^/assets/fighters/" + fighter.id + "(?:-[0-9]{8})?-thumb\\.webp$"));
    expect(existsSync("public" + fighter.photoUrl)).toBe(true);
  });

  it.each([
    ["ian-garry", "ian-garry"],
    ["ian-machado-garry", "ian-garry"],
    ["alex-pantoja", "alex-pantoja"],
    ["alexandre-pantoja", "alex-pantoja"],
    ["abdulrakhman-yakhyaev", "abdul-rakhman-yakhyaev"],
    ["diego-lopes", "diego-lopes"],
    ["anthony-hernandez", "anthony-hernandez"],
    ["gregory-rodrigues", "gregory-rodrigues"],
  ])("resolves %s to its dedicated cutout %s", (slug, asset) => {
    expect(localFighterSpotlightPath(slug)).toBe("/assets/fighters/" + asset + "-spotlight.webp");
  });

  it("never substitutes a profile, thumbnail or headshot for a missing spotlight", () => {
    for (const slug of ["georges-st-pierre", "frank-shamrock", "patricio-pitbull", "unknown-fighter"]) {
      expect(localFighterSpotlightPath(slug)).toBeUndefined();
      expect(fighterSpotlightPath(slug)).toBeUndefined();
    }
  });

  it("preserves the official remote full-body preview source, but not in Reveals", () => {
    expect(localFighterSpotlightPath("mauricio-ruffy")).toBeUndefined();
    expect(fighterSpotlightPath("mauricio-ruffy")).toContain("athlete_bio_full_body");
  });
});
