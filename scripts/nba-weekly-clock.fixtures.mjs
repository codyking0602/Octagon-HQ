import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nbaWeeklyGate, nbaWeeklyReleaseDelay } from "./nba-weekly-clock.mjs";

test("late Monday GitHub schedule remains eligible to publish", () => {
  assert.deepEqual(nbaWeeklyGate(new Date("2026-11-02T16:41:19Z"), "schedule"),
    { run: true, publish: true });
});
test("Monday before 8 AM Central collects but does not publish", () => {
  assert.deepEqual(nbaWeeklyGate(new Date("2026-11-02T13:00:00Z"), "schedule"),
    { run: true, publish: false });
});
test("8 AM Central works in both daylight saving and standard time", () => {
  assert.equal(nbaWeeklyGate(new Date("2026-10-26T13:00:00Z")).publish, true);
  assert.equal(nbaWeeklyGate(new Date("2026-11-02T14:00:00Z")).publish, true);
  assert.equal(nbaWeeklyGate(new Date("2026-11-02T13:00:00Z")).publish, false);
});
test("weekday collection and weekend overdue recovery remain enabled", () => {
  assert.deepEqual(nbaWeeklyGate(new Date("2026-10-26T11:26:05Z")),
    {run:true,publish:false});
  assert.equal(nbaWeeklyGate(new Date("2026-10-31T16:00:00Z")).publish, true);
  assert.equal(nbaWeeklyGate(new Date("2026-11-01T17:00:00Z")).publish, true);
});
test("manual dispatch and repair-push recover immediately", () => {
  for (const event of ["workflow_dispatch", "push"])
    assert.deepEqual(nbaWeeklyGate(new Date("2026-10-26T02:00:00Z"), event),
      { run: true, publish: true });
});

test("successful independent monitor triggers provide Monday recovery after 8 AM Central", () => {
  assert.deepEqual(nbaWeeklyGate(new Date("2026-11-09T16:22:00Z"), "workflow_run"),
    {run:true,publish:true});
  assert.deepEqual(nbaWeeklyGate(new Date("2026-11-09T13:22:00Z"), "workflow_run"),
    {run:true,publish:false});
});
test("publisher has off-hour cron plus independent existing monitor fallbacks", () => {
  const workflow = readFileSync(new URL("../.github/workflows/nba-weekly-spotlights.yml", import.meta.url), "utf8");
  assert.ok(workflow.includes("cron: '7 13,14,16,19 * * *'"));
  assert.ok(workflow.includes("workflow_run:"));
  assert.ok(workflow.includes("Monitor Three-Sport Daily Playability"));
  assert.ok(workflow.includes("Sync Canonical What's New Models"));
  assert.ok(workflow.includes("github.event.workflow_run.conclusion == 'success'"));
});

test("Monday 7:12 AM Central recovery stays alive through release, including DST", () => {
  for (const [early, release] of [
    ["2026-12-07T13:12:31.553Z", "2026-12-07T14:00:01.000Z"],
    ["2026-10-26T12:12:31.553Z", "2026-10-26T13:00:01.000Z"],
  ]) {
    for (const event of ["schedule", "workflow_run"]) {
      const start = new Date(early);
      const delay = nbaWeeklyReleaseDelay(start, event);
      assert.ok(delay > 0 && delay <= 3601000);
      assert.equal(new Date(+start + delay).toISOString(), release);
      assert.equal(nbaWeeklyGate(new Date(+start + delay), event).publish, true);
    }
    assert.equal(nbaWeeklyReleaseDelay(new Date(early), "workflow_dispatch"), 0);
    assert.equal(nbaWeeklyReleaseDelay(new Date(early), "push"), 0);
    assert.equal(nbaWeeklyReleaseDelay(new Date(release)), 0);
  }
  assert.equal(nbaWeeklyReleaseDelay(new Date("2026-12-06T13:12:31Z")), 0);
  assert.equal(nbaWeeklyReleaseDelay(new Date("2026-12-07T12:59:59Z")), 0);
});
test("Monday has staggered retries and successful no-op runs must verify production", () => {
  const workflow = readFileSync(new URL("../.github/workflows/nba-weekly-spotlights.yml", import.meta.url), "utf8");
  assert.ok(workflow.includes("cron: '23 15,17,20,22 * * 1'"));
  assert.ok(workflow.includes("cron: '37 14,16,18 * * 1'"));
  assert.ok(workflow.includes("Football Editorial Recovery"));
  assert.ok(workflow.includes("verify_live()"));
  assert.ok(workflow.includes("https://the.hq-app.workers.dev/nba-weekly/active.json"));
  assert.ok(!workflow.includes("https://octagon.hq-app.workers.dev/nba-weekly/active.json"));
  assert.ok(workflow.includes("curl -fsSL --max-redirs 3"));
  assert.ok(workflow.includes("nba-weekly-probe-{0}"));
  assert.ok(workflow.includes("Production NBA weekly package matches"));
  assert.ok(workflow.includes("Repair stale production even when main already contains the current package"));
});


test("NBA publisher App is restricted to trusted main, scoped token and exact-head protected merge", () => {
  const workflow = readFileSync(new URL("../.github/workflows/nba-weekly-spotlights.yml", import.meta.url), "utf8");
  assert.ok(workflow.includes("github.ref == 'refs/heads/main' && github.event_name != 'pull_request'"));
  const shared = readFileSync(new URL("../.github/actions/hq-publisher-token/action.yml", import.meta.url), "utf8");
  assert.equal((workflow.match(/uses: \.\/\.github\/actions\/hq-publisher-token/g) ?? []).length, 2);
  assert.equal((shared.match(/uses: actions\/create-github-app-token@v3\.5\.0/g) ?? []).length, 1);
  assert.equal((shared.match(/permission-contents: write/g) ?? []).length, 1);
  assert.equal((shared.match(/permission-pull-requests: write/g) ?? []).length, 1);
  assert.ok(!shared.includes("permission-administration"));
  assert.ok(!shared.includes("permission-workflows"));
  assert.ok(workflow.includes("persist-credentials: false"));
  assert.ok(workflow.includes("gh auth setup-git"));
  assert.ok(workflow.includes('GH_TOKEN: ${{ steps.publisher-token.outputs.token }}'));
  assert.ok(shared.includes("gh api installation/repositories"));
  assert.ok(shared.includes(".total_count == 1"));
  assert.ok(shared.includes("refusing default-token fallback."));
  assert.ok(!workflow.includes("outputs.token || github.token"));
  assert.ok(workflow.includes('GH_TOKEN="$PUBLISHER_TOKEN" git push origin "HEAD:refs/heads/$BRANCH"'));
  assert.ok(workflow.includes('.user.login == "github-actions[bot]" or ($app != "" and .user.login == ($app + "[bot]"))'));
  assert.ok(workflow.includes('gh workflow run validate.yml --ref "$BRANCH"'));
  assert.ok(workflow.includes('gh pr merge "$PR_URL" --auto --squash --match-head-commit "$head_sha"'));
  assert.ok(!workflow.includes("--admin"));
  assert.ok(shared.includes("HQ publishing App is not configured"));
  assert.ok(!workflow.split("  verified-source-probe:")[1].includes("NBA_PUBLISHER_APP_PRIVATE_KEY"));
});

test("Dec 28 last actual early wake survives a total morning schedule gap on public runners",()=>{
  for(const [wake,release] of [["2026-12-28T09:35:12.719Z","2026-12-28T14:00:01.000Z"],
    ["2027-03-22T08:04:30.000Z","2027-03-22T13:00:01.000Z"]]){
    const at=new Date(wake);
    const delay=nbaWeeklyReleaseDelay(at,"workflow_run",true);
    assert.equal(new Date(+at+delay).toISOString(),release);
    assert.equal(nbaWeeklyReleaseDelay(at,"workflow_run",false),0);
    assert.equal(nbaWeeklyReleaseDelay(at,"workflow_dispatch",true),0);
  }
  const workflow=readFileSync(new URL("../.github/workflows/nba-weekly-spotlights.yml",import.meta.url),"utf8");
  assert.match(workflow,/PUBLIC_RUNNER: .*repository.private == false/);
  assert.match(workflow,/git merge --ff-only origin\/main/);
  assert.match(workflow,/for delivery in 1 2/);
  assert.match(workflow,/\.head_sha == \$sha and \.id > \$prior/);
});
