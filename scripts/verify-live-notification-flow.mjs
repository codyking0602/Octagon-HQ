import fs from "node:fs";
import { webkit } from "playwright";
import { verifyLiveFrontendDelivery } from "./verify-live-frontend-delivery.mjs";

const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
const projectId = process.env.SUPABASE_PROJECT_ID;
const githubToken = process.env.GITHUB_TOKEN;
const repository = process.env.GITHUB_REPOSITORY ?? "codyking0602/Octagon-HQ";
const expectedMainSha = process.env.EXPECTED_LIVE_MAIN_SHA?.trim().toLowerCase() ?? "";
const expectedSyncSourceSha = process.env.EXPECTED_SYNC_SOURCE_SHA?.trim().toLowerCase() ?? "";
const isPullRequest = process.env.GITHUB_EVENT_NAME === "pull_request";
const frontendOrigin = (process.env.FRONTEND_PRODUCTION_ORIGIN
  ?? "https://the.hq-app.workers.dev").replace(/\/$/, "");
const productionOrigin = (process.env.OCTAGON_PRODUCTION_ORIGIN
  ?? "https://octagon.hq-app.workers.dev").replace(/\/$/, "");

if (!accessToken || !projectId || !githubToken) {
  throw new Error("Live notification verification is not configured.");
}
if (!/^[0-9a-f]{40}$/.test(expectedMainSha)) {
  throw new Error("An exact current-main SHA is required for live notification verification.");
}
if (expectedSyncSourceSha && (!isPullRequest || !/^[0-9a-f]{40}$/.test(expectedSyncSourceSha))) {
  throw new Error("An alternate live SHA is allowed only for an exact same-repository pull-request head.");
}
const allowedDeployedShas = isPullRequest && expectedSyncSourceSha
  ? [expectedSyncSourceSha]
  : [];

const supabaseOrigin = `https://${projectId}.supabase.co`;

async function readBody(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return text;
  }
}

function safeMessage(body) {
  const value = typeof body === "string"
    ? body
    : body?.message ?? body?.msg ?? body?.error_description ?? body?.error ?? "No response message.";
  return String(value).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]");
}

async function request(stage, url, options = {}, acceptedStatuses = [200]) {
  const response = await fetch(url, options);
  const body = await readBody(response);
  if (!acceptedStatuses.includes(response.status)) {
    throw new Error(`${stage}: HTTP ${response.status}; ${safeMessage(body)}`);
  }
  return { response, body };
}

async function githubRequest(path) {
  return request(
    `GitHub ${path}`,
    `https://api.github.com${path}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${githubToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "octagon-hq-live-notification-proof/1",
      },
    },
  );
}

function requireSuccessfulRun(runs, name, expectedEvent) {
  const candidates = runs
    .filter((run) => run?.name === name && run?.head_sha?.toLowerCase() === expectedMainSha)
    .sort((left, right) => new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime());
  const successful = candidates.find((run) => (
    run.status === "completed"
    && run.conclusion === "success"
    && (!expectedEvent || run.event === expectedEvent)
  ));
  if (!successful) {
    const state = candidates.map((run) => `${run.status}/${run.conclusion ?? "none"}/${run.event}`).join(", ") || "missing";
    throw new Error(`${name} has not passed for ${expectedMainSha}; exact-SHA runs: ${state}.`);
  }
  return successful;
}

async function loadSnapshot(token, publishableKey) {
  const result = await request(
    "Notification snapshot",
    `${supabaseOrigin}/rest/v1/rpc/get_notification_snapshot`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: publishableKey,
        "Content-Type": "application/json",
        Origin: productionOrigin,
      },
      body: JSON.stringify({ p_limit: 50 }),
    },
  );
  return result.body;
}

async function waitForSnapshot(token, publishableKey, predicate, label, timeoutMs = 15_000) {
  const started = Date.now();
  let snapshot;
  while (Date.now() - started < timeoutMs) {
    snapshot = await loadSnapshot(token, publishableKey);
    if (predicate(snapshot)) return snapshot;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${label}: timed out with snapshot ${JSON.stringify(snapshot)}`);
}

const branch = await githubRequest(`/repos/${repository}/branches/main`);
const currentMainSha = branch.body?.commit?.sha?.toLowerCase() ?? "";
if (currentMainSha !== expectedMainSha) {
  throw new Error(`Current main moved: expected ${expectedMainSha}, received ${currentMainSha || "missing"}.`);
}

const workflowRuns = await githubRequest(
  `/repos/${repository}/actions/runs?head_sha=${expectedMainSha}&per_page=100`,
);
const runs = Array.isArray(workflowRuns.body?.workflow_runs) ? workflowRuns.body.workflow_runs : [];
// A GitHub App merge can require a trusted manual production deployment rather
// than a push-triggered run. Preserve the regular independent proof for pushes;
// for a manually deployed main, require the exact successful
// artifact and live-shell steps from that deployment, then re-prove delivery below.
const hasPushDeployment = runs.some((run) => run.name === "Deploy Cloudflare Frontend"
  && run.head_sha?.toLowerCase() === expectedMainSha && run.event === "push");
if (hasPushDeployment) {
  const deployRun = requireSuccessfulRun(runs, "Deploy Cloudflare Frontend", "push");
  const deliveryRun = requireSuccessfulRun(runs, "Verify Live Frontend Delivery", "workflow_run");
  if (new Date(deliveryRun.created_at).getTime() < new Date(deployRun.updated_at).getTime()) {
    throw new Error("Verify Live Frontend Delivery completed before the exact frontend deployment it should prove.");
  }
} else {
  const manualRun = requireSuccessfulRun(runs, "Deploy Cloudflare Frontend", "workflow_dispatch");
  if (manualRun.head_branch !== "main") throw new Error("Manual deployment must be from main.");
  const result = await githubRequest(`/repos/${repository}/actions/runs/${manualRun.id}/jobs?filter=latest&per_page=100`);
  const jobs = Array.isArray(result.body?.jobs) ? result.body.jobs : [];
  const requireSteps = (jobName, requiredSteps) => {
    const job = jobs.find((item) => item.name === jobName && item.conclusion === "success");
    if (!job || !requiredSteps.every((name) => job.steps?.some((step) => step.name === name && step.conclusion === "success"))) {
      throw new Error(`Manual deployment lacks exact successful ${jobName} evidence.`);
    }
  };
  requireSteps("build-production-artifact", ["Verify exact checked-out SHA", "Stamp exact deployment SHA", "Upload exact production artifact"]);
  requireSteps("deploy-production-artifact", ["Verify trusted deployment configuration source", "Verify downloaded artifact SHA", "Deploy exact artifact with trusted configuration", "Verify exact live shell delivery"]);
}

const liveDelivery = await verifyLiveFrontendDelivery({
  origin: frontendOrigin,
  expectedSha: expectedMainSha,
  allowedDeployedShas,
});

const keysResult = await request(
  "Project key lookup",
  `https://api.supabase.com/v1/projects/${projectId}/api-keys?reveal=true`,
  { headers: { Authorization: `Bearer ${accessToken}` } },
);
const keys = Array.isArray(keysResult.body) ? keysResult.body : [];
const publishableKey = keys.find((item) => item.type === "publishable")?.api_key
  ?? keys.find((item) => item.type === "legacy" && /anon/i.test(item.name ?? ""))?.api_key;
const secretKey = keys.find((item) => item.type === "secret")?.api_key
  ?? keys.find((item) => item.type === "legacy" && /service.role/i.test(item.name ?? ""))?.api_key;
if (!publishableKey || !secretKey) throw new Error("Project keys are unavailable.");

const serviceHeaders = {
  Authorization: `Bearer ${secretKey}`,
  apikey: secretKey,
  "Content-Type": "application/json",
};
const suffix = `${process.env.GITHUB_RUN_ID ?? Date.now()}${process.env.GITHUB_RUN_ATTEMPT ?? "1"}`;
const creatorName = `HQNC${suffix}`.slice(0, 24);
const recipientName = `HQNR${suffix}`.slice(0, 24);
const creatorEmail = `hqnc-${suffix}@login.octagon-hq.app`;
const recipientEmail = `hqnr-${suffix}@login.octagon-hq.app`;
const password = `Notification-${suffix}!Aa1`;
const creatorPin = "4831";
const recipientPin = "4832";
let creatorId = "";
let recipientId = "";
let browser;

async function createProfile(email, displayName, initials, pin) {
  const created = await request(
    `Create ${displayName}`,
    `${supabaseOrigin}/auth/v1/admin/users`,
    {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      }),
    },
  );
  const id = created.body?.id;
  if (!id) throw new Error(`${displayName} creation did not return a user ID.`);
  await request(
    `Register ${displayName}`,
    `${supabaseOrigin}/rest/v1/rpc/register_pin_profile`,
    {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        p_profile_id: id,
        p_display_name: displayName,
        p_initials: initials,
        p_internal_email: email,
        p_pin: pin,
      }),
    },
  );
  return id;
}

async function passwordToken(email) {
  const result = await request(
    `Authenticate ${email}`,
    `${supabaseOrigin}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    },
  );
  const token = result.body?.access_token;
  if (!token) throw new Error("Password authentication did not return an access token.");
  return token;
}

try {
  creatorId = await createProfile(creatorEmail, creatorName, "NC", creatorPin);
  recipientId = await createProfile(recipientEmail, recipientName, "NR", recipientPin);
  const creatorToken = await passwordToken(creatorEmail);
  const recipientToken = await passwordToken(recipientEmail);

  const challenge = await request(
    "Create canonical Find the Leader challenge",
    `${supabaseOrigin}/rest/v1/rpc/create_play_challenge`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creatorToken}`,
        apikey: publishableKey,
        "Content-Type": "application/json",
        Origin: productionOrigin,
      },
      body: JSON.stringify({
        p_recipient_id: recipientId,
        p_game_id: "find-leader",
        p_game_version: "v1",
        p_game_title: "Find the Leader",
        p_summary: "Live notification proof",
        p_play_url: "/play/find-leader",
        p_setup: {},
        p_creator_result: {},
      }),
    },
  );
  const code = String(challenge.body ?? "").replace(/^"|"$/g, "").trim();
  if (!/^[A-Z0-9]{8}$/.test(code)) {
    throw new Error(`Challenge creation returned an invalid code: ${code || "missing"}.`);
  }

  const retiredRoute = `/play/find-leader?challenge=${code}`;
  await request("Open retired Play challenge", `${supabaseOrigin}/rest/v1/rpc/open_play_challenge`, {
    method: "POST",
    headers: { Authorization: `Bearer ${recipientToken}`, apikey: publishableKey, "Content-Type": "application/json", Origin: productionOrigin },
    body: JSON.stringify({ p_code: code }),
  });
  const expectedRoute = "/football/picks?competition=cfp";
  const proofKey = `live-notification-proof:${suffix}`;
  const proofTitle = "CFP kickoff proof";
  const proofSummary = "A playoff game kicks off in under one hour.";
  const occurredAt = new Date().toISOString();
  async function publish(kind, route, key, title, summary, action) {
    const result = await request("Publish through canonical notification RPC", `${supabaseOrigin}/rest/v1/rpc/publish_notification`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        p_recipient_profile_id: recipientId, p_source_key: key, p_aggregation_key: key,
        p_kind: kind, p_title: title, p_summary: summary, p_route: route,
        p_action_label: action, p_occurred_at: occurredAt,
      }),
    });
    return result.body;
  }
  const suppressed = await publish("game_challenge_received", retiredRoute, proofKey + ":retired", "Retired challenge proof", "Must remain suppressed", "VIEW CHALLENGE");
  if (suppressed?.suppressed !== true || suppressed?.created !== false || suppressed?.id !== null) {
    throw new Error("Retired Play publisher did not explicitly suppress the notification.");
  }
  const published = await publish("football_gotw_starting", expectedRoute, proofKey, proofTitle, proofSummary, "VIEW PICKS");
  const repeated = await publish("football_gotw_starting", expectedRoute, proofKey, proofTitle, proofSummary, "VIEW PICKS");
  if (published?.created !== true || !published?.id || repeated?.created !== false || repeated?.id !== published.id || Number(repeated.aggregate_count) !== 1) {
    throw new Error("Canonical football notification persistence/deduplication receipt was incorrect.");
  }
  const matchesProof = (item) => item?.id === published.id && item?.aggregation_key === proofKey;
  const assertRetiredSuppressed = (snapshot) => {
    if (!Array.isArray(snapshot?.items) || snapshot.items.some((item) =>
      item.route === retiredRoute || item.aggregation_key === proofKey + ":retired" ||
      ["game_challenge_received", "game_challenge_accepted"].includes(item.kind))) {
      throw new Error("Retired Play notification unexpectedly visible.");
    }
  };
  const recipientSnapshot = await waitForSnapshot(recipientToken, publishableKey,
    (snapshot) => snapshot?.items?.some((item) => matchesProof(item) && item.is_read === false),
    "Recipient football notification persistence");
  const received = recipientSnapshot.items.filter(matchesProof);
  if (received.length !== 1 || received[0].kind !== "football_gotw_starting" ||
      received[0].title !== proofTitle || received[0].summary !== proofSummary ||
      received[0].route !== expectedRoute || received[0].action_label !== "VIEW PICKS" ||
      Number(received[0].aggregate_count) !== 1 || Number(recipientSnapshot.unread_count) < 1) {
    throw new Error("Recipient notification copy, route, deduplication or unread state was incorrect.");
  }
  assertRetiredSuppressed(recipientSnapshot);
  const creatorSnapshot = await loadSnapshot(creatorToken, publishableKey);
  assertRetiredSuppressed(creatorSnapshot);
  if (creatorSnapshot.items.some(matchesProof)) throw new Error("Football notification leaked to another profile.");

  browser = await webkit.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "en-US",
  });
  const page = await context.newPage();
  const diagnostics = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      diagnostics.push(`console:${message.type()}: ${message.text()}`);
    }
  });
  page.on("requestfailed", (request) => {
    diagnostics.push(`requestfailed: ${request.method()} ${request.url()} ${request.failure()?.errorText ?? "unknown"}`);
  });

  await page.goto(`${productionOrigin}/notifications?live-notification-proof=${suffix}`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  await page.getByRole("heading", { name: "Notifications", exact: true }).waitFor({
    state: "visible",
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Sign in to The HQ" }).click();
  await page.getByLabel("YOUR NAME").fill(recipientName);
  await page.getByLabel("YOUR 4-DIGIT PIN").fill(recipientPin);
  await page.getByRole("button", { name: "ENTER HQ" }).click();

  await page.getByRole("button", { name: `Open ${recipientName} profile menu` }).waitFor({
    state: "visible",
    timeout: 15_000,
  });
  await page.waitForURL((url) => url.pathname === "/notifications", { timeout: 15_000 });

  const notification = page.locator("article.notification-item").filter({ hasText: proofTitle }).first();
  try {
    await notification.waitFor({ state: "visible", timeout: 15_000 });
  } catch {
    throw new Error([
      "Live Notification Center did not render the persisted football kickoff notification.",
      ...diagnostics,
    ].join("\n"));
  }
  const visibleNotification = (await notification.innerText()).replace(/\s+/g, " ").trim();
  for (const expected of [proofTitle, proofSummary, "VIEW PICKS", "NEW"]) {
    if (!visibleNotification.includes(expected)) {
      throw new Error(`Live notification is missing ${expected}: ${visibleNotification}`);
    }
  }

  const screenshotPath = process.env.NOTIFICATION_E2E_SCREENSHOT_PATH
    ?? `${process.env.RUNNER_TEMP ?? "/tmp"}/notification-e2e.png`;
  await page.screenshot({ path: screenshotPath, fullPage: true });

  const notificationLink = notification.locator("a.notification-item__main");
  await notificationLink.click();
  await page.waitForURL((url) => (
    url.pathname === "/football/picks" && url.searchParams.get("competition") === "cfp"
  ), { timeout: 15_000 });


  const readSnapshot = await waitForSnapshot(recipientToken, publishableKey,
    (snapshot) => snapshot?.items?.some((item) => matchesProof(item) && item.is_read === true),
    "Notification read state after deep-link open");
  assertRetiredSuppressed(readSnapshot);
  const otherSnapshot = await loadSnapshot(creatorToken, publishableKey);
  assertRetiredSuppressed(otherSnapshot);
  if (otherSnapshot.items.some(matchesProof)) throw new Error("Football notification leaked after opening.");

  console.log(
    `PASS: current main ${expectedMainSha}; exact live deployment ${liveDelivery.expectedSha} loads ${liveDelivery.javascriptAssets} JavaScript and ${liveDelivery.stylesheetAssets} CSS assets; canonical football notification published once, isolated to recipient, rendered, deep-linked to ${expectedRoute}, and marked read; retired Play challenge creation, opening, and direct publishing remained suppressed.`,
  );
} finally {
  if (browser) await browser.close().catch(() => undefined);
  for (const userId of [recipientId, creatorId]) {
    if (!userId) continue;
    await fetch(`${supabaseOrigin}/auth/v1/admin/users/${userId}`, {
      method: "DELETE",
      headers: serviceHeaders,
    }).catch(() => undefined);
  }
}
