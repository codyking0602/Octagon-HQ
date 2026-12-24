import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = ".github/workflows";
const read = (name: string) => readFileSync(`${dir}/${name}`, "utf8");
const action = readFileSync(".github/actions/hq-publisher-token/action.yml", "utf8");
const publishers = ["asset-ingest.yml", "nba-weekly-spotlights.yml", "refresh-mma-mania-ufc-poster.yml"].sort();

describe("shared HQ publishing identity", () => {
  it("uses one existing repository-scoped App with no elevated permission or fallback", () => {
    expect(action).toContain("actions/create-github-app-token@v3.5.0");
    expect(action).toContain("permission-contents: write");
    expect(action).toContain("permission-pull-requests: write");
    expect(action).toContain(".total_count == 1");
    expect(action).toContain(".[0].full_name == $repo");
    expect(action).not.toMatch(/permission-(administration|actions|workflows):/);
    expect(action).not.toContain("github.token");
  });
  it("requires every direct automated PR creator to use the shared identity", () => {
    const found = readdirSync(dir).filter(name => /\.ya?ml$/.test(name))
      .filter(name => /\bgh pr create\b|create-pull-request@|pulls\.create\s*\(/.test(read(name))).sort();
    expect(found).toEqual(publishers);
    for (const name of found) {
      const body = read(name);
      expect(body).toContain("uses: ./.github/actions/hq-publisher-token");
      expect(body).toContain("vars.NBA_PUBLISHER_APP_CLIENT_ID");
      expect(body).toContain("secrets.NBA_PUBLISHER_APP_PRIVATE_KEY");
      expect(body).toContain("persist-credentials: false");
    }
  });
  it("authenticates publishing writes while preserving validation, deployment and visual review", () => {
    const asset = read("asset-ingest.yml");
    expect(asset).toContain("github.actor_id == '284170760'");
    expect(asset).toMatch(/id: commit[\s\S]*?GH_TOKEN: \$\{\{ steps\.publisher-token\.outputs\.token \}\}/);
    expect(asset).toMatch(/id: pr[\s\S]*?GH_TOKEN: \$\{\{ steps\.publisher-token\.outputs\.token \}\}/);
    expect(asset).toContain("UFC visual review handoff");
    expect(asset).toContain("Validate exact generated head");
    expect(asset).toContain("--required --watch --interval 10");
    expect(asset).toContain("--match-head-commit");
    const poster = read("refresh-mma-mania-ufc-poster.yml");
    expect(poster).toContain('GH_TOKEN="$PUBLISHER_TOKEN" git push');
    expect(poster).toContain('GH_TOKEN="$PUBLISHER_TOKEN" gh pr create');
    expect(poster).toContain("--match-head-commit");
    expect(poster).toContain("--required --watch --interval 10");
    const refresh = read("refresh-ufcstats-supplemental.yml");
    expect(refresh).toContain("github.actor_id == '284170760'");
    expect(refresh).toContain("uses: ./.github/actions/hq-publisher-token");
    expect(refresh).toContain("persist-credentials: false");
    expect(refresh).toMatch(/name: Commit generated snapshot[\s\S]*?GH_TOKEN: \$\{\{ steps\.publisher-token\.outputs\.token \}\}/);
    const nba = read("nba-weekly-spotlights.yml");
    expect(nba).toContain("steps.publisher-refresh-token.outputs.token");
    expect(nba).toContain('GH_TOKEN="$PUBLISHER_TOKEN" git push');
    expect(nba).toContain("--match-head-commit");
    for (const name of publishers) expect(read(name)).not.toMatch(/gh pr merge[^\n]*--admin/);
  });
});
