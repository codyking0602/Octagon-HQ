import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { nbaSpotlightWeekLabel, readVerifiedNbaWeekly } from "./nbaWeeklySpotlight";

const css = readFileSync("src/styles/home-native.css", "utf8");
const shared = readFileSync("src/features/home/spotlight/centerStage.module.css", "utf8");
const component = readFileSync("src/features/nba/NbaOwnerHomeHq.tsx", "utf8");
const current = JSON.parse(readFileSync("public/nba-weekly/active.json", "utf8")) as {
  player: { profileUrl: string; highlightUrl: string; gamesPlayed: number; summary?: string };
  team: { profileUrl: string; highlightUrl?: string; summary?: string };
};

describe("Basketball HQ locked Football mobile sizing", () => {
  it("matches Football's compact picks, Daily, and player spotlight geometry", () => {
    expect(component).toContain("<CenterStage");
    expect(component).toContain("<PicksEntry");
    expect(component).toContain("<WeeklyRow");
    expect(css).toContain("--hn-row:86px");
    expect(css).toContain("--hn-row: 94px");
    expect(css).toContain("--hn-row:102px");
    expect(shared).toContain("height: 176px;");
    expect(shared).toContain(":global(.home-native) .card { height: 167px; }");
    expect(shared).toContain("height: 35px;");
  });
  it("never renders player or team summaries and retains Football-sized cards", () => {
    expect(component).not.toContain("weekly.player.summary");
    expect(component).not.toContain("weekly.team.summary");
    expect(current.player.summary).toBeUndefined();
    expect(current.player.gamesPlayed).toBeGreaterThanOrEqual(2);
    expect(current.player.gamesPlayed).toBeLessThanOrEqual(7);
    expect(component).toContain("weekly.player.gamesPlayed");
    expect(shared).toContain(".context");
    expect(current.team.summary).toBeUndefined();
    expect(component).not.toContain('<b aria-hidden="true">›</b>');
    expect(readVerifiedNbaWeekly(current)).not.toBeNull();
    expect(current.player.profileUrl).toContain("https://www.basketball-reference.com/");
    expect(current.team.profileUrl).toMatch(/^https:\/\/www\.basketball-reference\.com\/teams\/[A-Z]{3}\/2027\.html$/);
  });
  it("uses Basketball's orange accent within the shared Home layout", () => {
    expect(css).toContain('.hn-sport[data-sport="nba"] { --hn-accent: #ffb462');
    expect(component).toContain('className="hn-sport" data-sport="nba"');
    expect(component).toContain('className="hn-feature hn-basketball"');
    expect(readFileSync("src/features/home/HomePage.tsx", "utf8")).toContain('aria-label="Home sport" value={ownerSport}');
  });
  it("avoids raw dates, owner testing clutter, fabricated rankings, and team videos", () => {
    expect(nbaSpotlightWeekLabel("2026-10-20", "2026-10-23")).toBe("OPENING WEEK");
    expect(nbaSpotlightWeekLabel("2026-11-02", "2026-11-08")).toBe("NOV 2–8");
    expect(nbaSpotlightWeekLabel("2026-10-26", "2026-11-01")).toBe("OCT 26–NOV 1");
    expect(component).not.toContain("PLAYER SPOTLIGHT · {weekly.weekStart}");
    expect(component).not.toContain("OWNER PREVIEW");
    expect(component).not.toContain("Practice · Unranked");
    expect(component).not.toContain("Official score locked");
    expect(component).toContain("Starts Oct 29");
    expect(component).toContain('<WeeklyRow sport="nba"');
    expect(component).toContain("RANK UNAVAILABLE");
    expect(component).toContain("SCORING PENDING");
    expect(component).not.toContain("weekly.team.highlightUrl");
    expect(current.team.highlightUrl).toBeUndefined();
    expect(current.player.highlightUrl).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
  });
});
