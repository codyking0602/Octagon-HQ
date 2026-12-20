import { writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const origin = (process.env.OCTAGON_PRODUCTION_ORIGIN ?? "https://octagon.hq-app.workers.dev").replace(/\/$/, "");
const expectedSha = process.env.EXPECTED_SOURCE_SHA?.trim().toLowerCase() ?? "";
const crawlerHeaders = {
  "User-Agent": "facebookexternalhit/1.1 (+https://www.facebook.com/externalhit_uatext.php)",
  "Cache-Control": "no-cache",
};
const renderSpacingMs = 11_000;

const cases = [
  { kind:"skcs-review",path:"/fighters-to-watch/review/2026",requiredText:["2026 Year in Review","/assets/skcs/2026-year-in-review.jpeg",'content="image/jpeg"','content="1405"','content="736"'],staticImage:"/assets/skcs/2026-year-in-review.jpeg",imageType:"image/jpeg",sha256:"207abf195577a7be4d09571e54db1d2112d31f629aa97c263b0a36b8e80012c9" },
  { kind:"crowns",path:"/crowns",requiredText:["CROWNS has arrived to The HQ.","/assets/share/crowns-launch-preview-v1.png"],staticImage:"/assets/share/crowns-launch-preview-v1.png",sha256:"0cefa599c260eddee46a9bbd72f18be641d9ccd9474c4e2494972438e2941cba" },
  {
    kind: "fighter",
    path: "/fighters/jon-jones",
    requiredText: ["Jon Jones", "UFC Rank #1", "/share-preview/fighter-"],
  },
  {
    kind: "comparison",
    path: "/rankings?compareLeft=jon-jones&compareRight=georges-st-pierre",
    requiredText: ["Jon Jones", "Georges St-Pierre", "/share-preview/comparison-"],
  },
  {
    kind: "challenge",
    path: "/play/blind-resume?seed=live-preview-proof",
    requiredText: ["Blind Resume challenge", "/share-preview/challenge-"],
  },
];

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function decodeHtml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function firstOpenGraphImage(html) {
  const propertyFirst = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["'][^>]*>/i);
  if (propertyFirst?.[1]) return decodeHtml(propertyFirst[1]);
  const contentFirst = html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:image["'][^>]*>/i);
  return contentFirst?.[1] ? decodeHtml(contentFirst[1]) : "";
}

function assertPng(buffer, label) {
  if (buffer.length < 24) throw new Error(`${label} preview PNG is too small.`);
  if (buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error(`${label} preview image is not a PNG.`);
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width !== 1200 || height !== 630) {
    throw new Error(`${label} preview image is ${width}x${height}, expected 1200x630.`);
  }
}

async function verifyCase(testCase, attempt) {
  const url = new URL(testCase.path, `${origin}/`);
  url.searchParams.set("share", `${expectedSha || "live"}-${attempt}`);
  const response = await fetch(url, { headers: crawlerHeaders, redirect: "follow" });
  const html = await response.text();

  if (!response.ok) throw new Error(`${testCase.kind} page returned HTTP ${response.status}.`);
  const kind = response.headers.get("x-octagon-preview")?.toLowerCase() ?? "";
  if (kind !== testCase.kind) {
    throw new Error(`${testCase.kind} page returned preview kind ${kind || "missing"}.`);
  }
  if (/property=["']og:image["'][^>]+app-icon\.png/i.test(html)) {
    throw new Error(`${testCase.kind} page returned the generic app image.`);
  }
  for (const marker of testCase.requiredText) {
    if (!html.includes(marker)) throw new Error(`${testCase.kind} page is missing ${marker}.`);
  }

  const imageUrl = firstOpenGraphImage(html);
  if (!imageUrl || (testCase.staticImage ? imageUrl !== `${origin}${testCase.staticImage}` : !imageUrl.startsWith(`${origin}/share-preview/`))) {
    throw new Error(`${testCase.kind} page did not publish its rendered card URL.`);
  }

  const imageResponse = await fetch(imageUrl, { headers: crawlerHeaders, redirect: "follow" });
  const contentType = imageResponse.headers.get("content-type")?.toLowerCase() ?? "";
  const imageKind = imageResponse.headers.get("x-octagon-preview-image")?.toLowerCase() ?? "";
  const buffer = Buffer.from(await imageResponse.arrayBuffer());

  if (!imageResponse.ok) throw new Error(`${testCase.kind} card returned HTTP ${imageResponse.status}.`);
  if (!contentType.startsWith(testCase.imageType ?? "image/png")) {
    throw new Error(`${testCase.kind} card returned ${contentType || "no content type"}.`);
  }
  if (!testCase.staticImage && imageKind !== testCase.kind) {
    throw new Error(`${testCase.kind} card returned image kind ${imageKind || "missing"}.`);
  }
  if (testCase.imageType === "image/jpeg") {
    if (buffer[0] !== 0xff || buffer[1] !== 0xd8) throw new Error("SKCS cover is not JPEG.");
  } else assertPng(buffer, testCase.kind);
  if (testCase.sha256 && createHash("sha256").update(buffer).digest("hex") !== testCase.sha256) throw new Error(`${testCase.kind} approved artwork bytes changed.`);
  console.log(`Verified ${testCase.kind} rich preview.`);
  await writeFile(`${process.env.RUNNER_TEMP ?? "/tmp"}/octagon-${testCase.kind}-preview.${testCase.imageType === "image/jpeg" ? "jpeg" : "png"}`, buffer);
}

let lastError;
for (let attempt = 1; attempt <= 12; attempt += 1) {
  try {
    for (let index = 0; index < cases.length; index += 1) {
      await verifyCase(cases[index], attempt);
      if (index < cases.length - 1) await wait(renderSpacingMs);
    }
    console.log("Verified live SKCS original JPEG, CROWNS, fighter, comparison, and challenge rich previews.");
    process.exit(0);
  } catch (error) {
    lastError = error;
    console.log(`Rich-preview verification attempt ${attempt} failed: ${error instanceof Error ? error.message : error}`);
    if (attempt < 12) await wait(renderSpacingMs);
  }
}

throw lastError instanceof Error ? lastError : new Error("Live rich-preview verification failed.");
