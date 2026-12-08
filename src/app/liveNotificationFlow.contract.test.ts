import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const proof = readFileSync("scripts/verify-live-notification-flow.mjs", "utf8");
const workflow = readFileSync(".github/workflows/verify-live-notification-flow.yml", "utf8");

describe("live notification flow proof", () => {
  it("requires exact frontend deployment evidence before testing notifications", () => {
    expect(proof).toContain('requireSuccessfulRun(runs, "Deploy Cloudflare Frontend", "push")');
    expect(proof).toContain('requireSuccessfulRun(runs, "Verify Live Frontend Delivery", "workflow_run")');
    expect(proof).toContain("verifyLiveFrontendDelivery");
    expect(proof).toContain("currentMainSha !== expectedMainSha");
    expect(workflow).toContain("actions: read");
  });

  it("accepts manual deployment evidence for exact main with verified artifact and live shell steps", () => {
    expect(proof).toContain("if (hasPushDeployment)");
    expect(proof).toContain('requireSuccessfulRun(runs, "Deploy Cloudflare Frontend", "workflow_dispatch")');
    expect(proof).toContain('manualRun.head_branch !== "main"');
    expect(proof).toContain('item.conclusion === "success"');
    expect(proof).toContain('step.conclusion === "success"');
    expect(proof).toContain('"Verify exact checked-out SHA"');
    expect(proof).toContain('"Verify downloaded artifact SHA"');
    expect(proof).toContain('"Verify exact live shell delivery"');
    expect(proof.indexOf("const liveDelivery = await verifyLiveFrontendDelivery")).toBeGreaterThan(proof.indexOf("requireSteps("));
  });

  it("allows only the explicit same-repository PR head as an alternate live deployment", () => {
    expect(workflow).toContain("EXPECTED_SYNC_SOURCE_SHA: ${{ github.event.pull_request.head.sha || '' }}");
    expect(proof).toContain('process.env.GITHUB_EVENT_NAME === "pull_request"');
    expect(proof).toContain("allowedDeployedShas");
    expect(proof).toContain("expectedSyncSourceSha");
    expect(proof).toContain("An alternate live SHA is allowed only for an exact same-repository pull-request head.");
    expect(proof).toContain("current main ${expectedMainSha}");
    expect(proof).toContain("exact live deployment ${liveDelivery.expectedSha}");
  });

  it("uses the existing service-owned publisher and proves retired challenge transitions stay suppressed", () => {
    expect(proof).toContain("/rest/v1/rpc/publish_notification");
    expect(proof).toContain("/rest/v1/rpc/create_play_challenge");
    expect(proof).toContain("/rest/v1/rpc/open_play_challenge");
    expect(proof).toContain('suppressed?.suppressed !== true');
    expect(proof).toContain("assertRetiredSuppressed");
    expect(proof).not.toContain("notification_groups");
    expect(proof).not.toContain("localStorage");
  });

  it("proves active football persistence, recipient isolation, deduplication, and exact routing", () => {
    expect(proof).toContain('publish("football_gotw_starting"');
    expect(proof).toContain("repeated?.created !== false");
    expect(proof).toContain("received.length !== 1");
    expect(proof).toContain("creatorSnapshot.items.some(matchesProof)");
    expect(proof).toContain('page.locator("article.notification-item")');
    expect(proof).toContain('url.pathname === "/football/picks"');
    expect(proof).toContain('url.searchParams.get("competition") === "cfp"');
    expect(proof).toContain("matchesProof(item) && item.is_read === false");
    expect(proof).toContain("matchesProof(item) && item.is_read === true");
  });

  it("runs after exact live delivery and cleans disposable profiles", () => {
    expect(workflow).toContain("Verify Live Frontend Delivery");
    expect(workflow).toContain("Prove active notification delivery and retired Play suppression");
    expect(workflow).toContain("live-notification-proof");
    expect(proof).toContain('/auth/v1/admin/users/${userId}');
  });
});