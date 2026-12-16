import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/202612310401_weekly_gm_championship_history.sql", "utf8");
const gm = readFileSync("src/features/back-room/FootballWeeklyGmPage.tsx", "utf8");
const repo = readFileSync("src/features/back-room/footballWeeklyGmRepository.ts", "utf8");
const play = readFileSync("src/features/play/PlayV2Page.tsx", "utf8");
const announcement = readFileSync("src/features/play/WeeklyGmChampionAnnouncement.tsx", "utf8");
const auction = readFileSync("src/features/back-room/FootballWeeklyAuctionCenterPage.tsx", "utf8");
const styles = readFileSync("src/styles/play-v2.css", "utf8");

describe("weekly GM champions, archive and compact Play", () => {
  it("reads only closed and complete real GM scores rather than inventing prior winners", () => {
    expect(migration).toContain("event.closes_at <= now()");
    expect(migration).toContain("having count(distinct attempt.scenario) = 2");
    expect(migration).toContain("rank() over (order by scored.total_score desc)");
    expect(migration).toContain("football_weekly_auction_is_reserved_test_profile");
    expect(migration).toContain("authenticated");
    expect(migration).toContain("attempt.week_start = p_week_start");
    expect(repo).toContain('get_football_weekly_gm_history');
    expect(repo).toContain('get_football_weekly_gm_archived_result');
  });
  it("keeps individual GM reports but removes the public competition and champion banner", () => {
    expect(gm).toContain("FootballGmFranchiseReport");
    expect(gm).toContain("repository.result(profileId, scenario)");
    expect(gm).toContain("MONTHLY GM STANDINGS");
    expect(gm).not.toContain("WEEKLY GM LEADERBOARD");
    expect(gm).not.toContain("PAST WEEKLY GM CHAMPIONSHIPS");
    expect(play).not.toContain("<WeeklyGmChampionAnnouncement");
    expect(play).toContain("Monthly NFL GM Challenge");
  });
  it("keeps Auction Center history, without the owner QA cards", () => {
    expect(auction).toContain("repository.loadHistory()");
    expect(auction).not.toContain("WEEKLY AUCTION PLAYTHROUGH LAB");
    expect(auction).not.toContain("BEST NFL TEAM-SEASONS PLAYTHROUGH");
  });
  it("orders matchups before Casual and keeps competitive wins off the landing page", () => {
    expect(play.indexOf("<MatchupsCompact sport={sport} />")).toBeGreaterThan(0);
    expect(play.indexOf("<GameRoom sport={sport} />")).toBeGreaterThan(play.indexOf("<MatchupsCompact sport={sport} />"));
    expect(play).not.toContain("function PerformancePreview");
    expect(play).not.toContain("entry.isCurrentUser)?.wins");
    expect(play).not.toContain("DAILY WINS");
    expect(play).not.toContain("PERSONAL BEST");
    expect(styles).toContain(".play-record__award");
  });
  it("shows actionable challenge badges and anchors Home to the right Play section", () => {
    expect(play).toContain('id="challenge-center"');
    expect(play).toContain('location.hash !== "#challenge-center"');
    expect(play).toContain("scrollIntoView");
    expect(play).toContain("Your turn");
    expect(play).toContain("challenge.expiresAt");
  });
});
