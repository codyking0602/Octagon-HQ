import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { nbaExpectation } from "./hq-watchdog-policy.mjs";

async function picture(image, expected) {
  await image.scrollIntoViewIfNeeded();
  await image.waitFor({ state: "visible" });
  await image.evaluate(img => img.decode());
  const { url, width, height } = await image.evaluate(img => ({
    url: img.currentSrc, width: img.naturalWidth, height: img.naturalHeight,
  }));
  assert.equal(url, expected);
  assert(width > 0 && height > 0);
  return [width, height];
}

// Reuse the existing signed-in WebKit context. Only crop the two public
// features and the public countdown, never the account menu or selections.
export async function verifyEditorialRender(page, origin, signedIn, liveSha, directory) {
  const proof = { liveSha, observed: new Date().toISOString() };
  await page.goto(origin + "/", { waitUntil: "domcontentloaded" });
  await signedIn.waitFor({state:"visible"});
  const intro = page.getByRole("dialog", { name: "Basketball HQ introduction" });
  if (await intro.isVisible()) {
    await intro.locator(".nba-welcome__continue").click();
    await intro.locator(".nba-welcome__later").click();
  }
  const response = await page.request.get(origin + "/nba-weekly/active.json", {
    headers: { "Cache-Control": "no-cache" },
  });
  assert(response.ok());
  const weekly = await response.json();
  const expected = nbaExpectation(new Date());
  if (expected) assert.equal(weekly.weekEnd, expected);
  await page.getByLabel("Home sport", { exact:true }).selectOption("nba");
  const cards = page.locator('[data-home-section="nba-hq"] .hn-features');
  const player = cards.locator('[data-spotlight="nba"]');
  const team = cards.locator("a.hn-basketball");
  await player.waitFor({state:"visible"});
  await team.waitFor({state:"visible"});
  const p = weekly.player, t = weekly.team;
  assert.equal(await player.getByRole("link",{ name:p.name, exact:true }).getAttribute("href"), p.profileUrl);
  assert.equal(await player.locator('a[aria-label^="WATCH HIGHLIGHT"]').getAttribute("href"), p.highlightUrl);
  assert.equal(await team.getAttribute("href"), t.profileUrl);
  for (const stat of p.stats) assert((await player.innerText()).includes(stat.value));
  for (const value of [t.name,t.record,t.ppg,t.netMargin]) assert((await team.innerText()).toUpperCase().includes(value.toUpperCase()));
  proof.playerImage = await picture(player.locator("img[alt]:not([alt=''])"), p.headshotUrl);
  proof.teamImage = await picture(team.locator("img:not(.hn-watermark)"), t.logoUrl);
  // A PR may run against the previously deployed card. The new DOM contract
  // is checked whenever the new component is actually live.
  const stats = team.locator(".hn-weekly-stats");
  if (await stats.count()) {
    const original = page.viewportSize();
    assert(original, "Missing browser viewport");
    const standing = team.locator(".hn-season-context");
    if (t.seasonRecord && t.conference && t.conferenceSeed) {
      assert.equal((await standing.innerText()).toUpperCase(), `${t.seasonRecord} OVERALL · #${t.conferenceSeed} ${t.conference}`);
    } else assert.equal(await standing.count(), 0);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: original.height });
      for (const line of [stats, standing]) {
        if (!await line.count()) continue;
        assert(await line.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const rects = [...range.getClientRects()];
          const box = el.getBoundingClientRect();
          return getComputedStyle(el).whiteSpace === "nowrap" && rects.length === 1 &&
            rects[0].left >= box.left - 1 && rects[0].right <= box.right + 1;
        }), `Team of the Week line wraps or overflows at ${width}px`);
      }
      assert(await team.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    await page.setViewportSize(original);
    console.log("Verified NBA Team of the Week standings and no-wrap layout at 320/360/390/430px");
  }
  await cards.screenshot({path:directory+"/nba-render.png", animations:"disabled"});
  proof.nba = {weekEnd:weekly.weekEnd,player:p.name,team:t.name,record:t.record,video:p.highlightUrl,
    digest:createHash("sha256").update(JSON.stringify(weekly)).digest("hex")};
  console.log("Verified signed-in NBA render", proof.nba);

  const selected = page.waitForResponse(r => r.url().endsWith("/rpc/next_selected_ufc") &&
    r.request().method()==="POST" && r.ok(),{timeout:30000}).catch(()=>null);
  await page.goto(origin + "/picks", { waitUntil: "domcontentloaded" });
  await signedIn.waitFor({state:"visible"});
  const countdown = page.locator(".ufc-next-event");
  await page.locator(".ufc-next-event, .picks-event-hero, .p2-final").first().waitFor({state:"visible"});
  if (await countdown.isVisible()) {
    const rpc = await selected;
    assert(rpc,"Missing signed-in selected-event response");
    const event = await rpc.json();
    if (event?.headerPath && /^UFC \d+$/.test(event.name)) {
      const img = countdown.locator(".has-verified-header img.ufc-next-event__poster");
      const url = new URL(rpc.url()).origin + "/storage/v1/object/public/pick-event-headers/" + event.headerPath;
      const size = await picture(img, url);
      assert.equal(await countdown.locator("h2").textContent(), event.name);
      assert.equal(await countdown.locator(".ufc-next-event__matchup").textContent(),event.matchup);
      assert(await countdown.getByRole("timer").isVisible());
      assert(await countdown.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await countdown.screenshot({path:directory+"/ufc-render.png",animations:"disabled"});
      proof.ufc = {event:event.name, matchup:event.matchup, header:event.headerPath, size};
      console.log("Verified signed-in selected UFC render",proof.ufc);
    } else proof.ufc = {status:"no selected numbered header"};
  } else proof.ufc = {status:"countdown inactive"};
  assert.equal((await (await page.request.get(origin+"/deployment.json")).json()).sha,liveSha);
  writeFileSync(directory+"/editorial-render.json",JSON.stringify(proof));
}
