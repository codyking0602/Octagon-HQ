import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const script = readFileSync("scripts/generate-nba-weekly-spotlight.mjs","utf8");
const flow = readFileSync(".github/workflows/nba-weekly-spotlights.yml","utf8");
const clock = readFileSync("scripts/nba-weekly-clock.mjs","utf8");
describe("NBA unattended editorial safeguards", () => {
  it("passes offline ESPN box-score and verified YouTube fixture tests", () => {
    expect(() => execFileSync("node", ["--test", "scripts/nba-weekly-clock.fixtures.mjs", "scripts/generate-nba-weekly-spotlight.fixtures.mjs"],
      { encoding: "utf8", timeout: 30_000 })).not.toThrow();
  });
  it("uses finished ESPN boxscores and official YouTube videos, never synthetic weekly winners", () => {
    expect(script).toContain("/scoreboard?dates=");
    expect(script).toContain("/summary?event=");
    expect(script).toContain("UCWJ2lWNubArHWmf3FIHbfcQ");
    expect(script).toContain("No eligible weekly player has a verified matching");
    expect(script).toContain("Missing complete boxscore");
  });
  it("runs at local Monday 8 AM with retries and merges only after exact-head green checks", () => {
    expect(flow).toContain("cron: '7 13,14,16,19 * * *'");
    expect(flow).toContain("workflow_run:");
    expect(flow).toContain("Monitor Three-Sport Daily Playability");
    expect(flow).toContain("Sync Canonical What's New Models");
    expect(flow).toContain("actions/cache/restore@v4");
    expect(flow).toContain("actions/cache/save@v4");
    expect(flow).toContain("--collect-only");
    expect(script).toContain("mergeOfficialVideos");
    expect(clock).toContain('timeZone: "America/Chicago"');
    expect(flow).toContain("node scripts/nba-weekly-clock.mjs");
    expect(flow).toContain("Reject falsely green overdue weekly content");
    expect(flow).toContain("workflow run validate.yml --ref");
    expect(flow).toContain("completed success");
    expect(flow).toContain("--match-head-commit");
    expect(flow).toContain('gh pr merge "$PR_URL" --auto --squash --match-head-commit');
    expect(flow).toContain("Resolve durable current-week package or original bot PR");
    expect(flow).toContain("Existing NBA PR has unexpected changed files");
    expect(flow).toContain("Resuming original verified NBA PR");
    expect(flow).toContain("the next run must resume this same PR");
    expect(flow).toContain("steps.durable.outputs.mode == 'generate'");
    expect(flow).not.toContain("--admin");
    expect(flow).toContain("workflow run deploy-cloudflare.yml --ref main");
    expect(flow).toContain("no unverified claims.");
    expect(flow).toContain('latest_main" != "$expected_main');
    expect(flow).toContain("git merge --no-edit origin/main");
    expect(flow).toContain("fetch-depth: 0");
  });
});
