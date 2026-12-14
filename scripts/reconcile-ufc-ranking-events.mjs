#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";

// Include the Van–Pantoja title rematch and every subsequent card. Walk to
// this boundary each time so a skipped or failed run cannot advance past a card.
const firstDate = "2026-09-19";
const receipts = JSON.parse(await readFile(
  new URL("../docs/rankings/ufc-event-receipts.json", import.meta.url), "utf8",
));

async function source(url, json = false) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return json ? response.json() : response.text();
}

async function archive(absoluteUfcEventsUrl, absoluteUfcEventUrl) {
  const events = new Set();
  for (let page = 0; page < 100; page++) {
    const url = absoluteUfcEventsUrl(`/events?page=${page}`);
    const html = await source(url);
    const past = /<details\b[^>]*\bid="events-list-past"[^>]*>([\s\S]+?)<\/details>/.exec(html)?.[1];
    if (!past) throw new Error(`Official UFC past-event listing unavailable at ${url}`);
    const rows = [...past.matchAll(/<div class="c-card-event--result__info">([\s\S]+?)<\/article>/g)];
    if (!rows.length) throw new Error(`Official UFC past-event listing has no cards at ${url}`);
    const previouslySeen = events.size;
    for (const [, row] of rows) {
      const href = /class="c-card-event--result__headline"[^>]*>\s*<a href="([^"]+)"/.exec(row)?.[1];
      const start = /data-main-card-timestamp="(\d{10})"/.exec(row)?.[1];
      const eventUrl = absoluteUfcEventUrl(href ?? "");
      if (!eventUrl || !start) throw new Error(`Incomplete official UFC archive entry at ${url}`);
      // The UTC start may be the following day, so allow a day of overlap at
      // the cutoff and use the card's local date below.
      if (new Date(Number(start) * 1000).toISOString().slice(0, 10) < firstDate) return [...events];
      events.add(eventUrl);
    }
    if (events.size === previouslySeen) throw new Error(`Official UFC archive pagination repeated at ${url}`);
    if (!/<a[^>]+rel="next"/.test(past)) return [...events];
  }
  throw new Error("Official UFC archive exceeded supported pagination before reaching the reconciliation boundary.");
}

const vite = await createServer({
  configFile: false,
  appType: "custom",
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const [
    { canonicalRankingInputs },
    { parseUfcEventPage },
    { absoluteUfcEventUrl, absoluteUfcEventsUrl },
    { ESPN_UFC_SCOREBOARD_URL, competitionState, explicitNonWinnerVerdict },
    { canonicalFightPair, fighterMatch, normalizeFighter },
  ] = await Promise.all([
    "/src/features/rankings/data/rankingInputs.ts",
    "/supabase/functions/sync-next-ufc-event/ufcEventParser.ts",
    "/supabase/functions/sync-next-ufc-event/sourceUrls.ts",
    "/src/features/picks-monitoring/espnLiveFightState.ts",
    "/supabase/functions/sync-next-ufc-event/normalization.ts",
  ].map((file) => vite.ssrLoadModule(file)));

  async function reconcile(url) {
    const html = await source(url);
    const { card, metadata } = parseUfcEventPage(html, url);
    const date = metadata.localEventDate;
    if (date < firstDate) return null;

    const dateQuery = [date, metadata.starts_at.slice(0, 10)].sort()
      .map((day) => day.replaceAll("-", "")).join("-");
    const scoreboard = await source(`${ESPN_UFC_SCOREBOARD_URL}?dates=${dateQuery}`, true);
    const aliases = new Map([
      ["zach reese", "Zachary Reese"],
      ["mehemmedeli osmanli", "Mahammadali Osmanli"],
      ["ilimbek akylbek uulu", "Ilimbek Akylbek"],
      ["matthieu letho duclos", "Matthieu Duclos"],
    ]);
    const nameOf = (competitor) => {
      const name = competitor.athlete?.displayName || competitor.athlete?.fullName;
      return aliases.get(normalizeFighter(name)) ?? name;
    };
    const pairOf = (bout) => canonicalFightPair(bout.red_fighter_name, bout.blue_fighter_name);
    const main = card.bouts[0];
    const espnCards = scoreboard.events?.filter((event) => (
      Array.isArray(event.competitions) && event.competitions.some((fight) => (
        fight.competitors?.length === 2 && canonicalFightPair(...fight.competitors.map(nameOf)) === pairOf(main)
      ))
    )) ?? [];
    if (espnCards.length !== 1 || espnCards[0].status?.type?.completed !== true) {
      throw new Error("ESPN has no unique completed card matching the official UFC main event");
    }

    const competitions = espnCards[0].competitions;
    if (competitions.length !== card.bouts.length) throw new Error("UFC and ESPN bout counts differ");
    const officialRows = html.split(/<div class="c-listing-fight"\s+data-fmid="/).slice(1);
    const ranked = [];
    const results = card.bouts.map((bout) => {
      const pair = pairOf(bout);
      const names = [bout.red_fighter_name, bout.blue_fighter_name];
      const matches = competitions.filter((competition) => (
        competition.competitors?.length === 2 && canonicalFightPair(...competition.competitors.map(nameOf)) === pair
      ));
      const rows = officialRows.filter((row) => {
        const corners = [...row.matchAll(/class="c-listing-fight__corner-name [^"]+">([\s\S]+?)<\/div>/g)]
          .map((match) => match[1].replace(/<[^>]*>/g, " ").replaceAll("&#039;", "'").trim());
        return names.every((name, index) => {
          const id = [bout.red_fighter_source_id, bout.blue_fighter_source_id][index];
          return (id && row.includes(`/athlete/${id}"`)) || (corners[index] && fighterMatch(name, corners[index]));
        });
      });
      if (matches.length !== 1 || rows.length !== 1 || competitionState(matches[0]) !== "final") {
        throw new Error(`Missing uniquely verified final bout (UFC ${rows.length}, ESPN ${matches.length}) for ${names.join(" vs ")}`);
      }
      const [row] = rows;
      const id = /^\d+/.exec(row)[0];
      const outcomes = [...row.matchAll(/class="c-listing-fight__outcome--(win|loss|draw|no-contest)"/g)]
        .map((match) => match[1]);
      const method = /class="c-listing-fight__result-text method">([^<]+)/.exec(row)?.[1].trim();
      const round = /class="c-listing-fight__result-text round">([^<]+)/.exec(row)?.[1].trim();
      const time = /class="c-listing-fight__result-text time"[^>]*>([^<]+)/.exec(row)?.[1].trim();
      const winners = matches[0].competitors.filter((fighter) => fighter.winner === true);
      const officialWinner = names[outcomes.indexOf("win")];
      const special = explicitNonWinnerVerdict(matches[0]);
      const agreed = outcomes.join() === "win,loss" || outcomes.join() === "loss,win"
        ? winners.length === 1 && fighterMatch(officialWinner, nameOf(winners[0]))
        : winners.length === 0 && ["draw,draw", "no-contest,no-contest"].includes(outcomes.join())
          && (!special || special.replace("_", "-") === outcomes[0]);
      if (!agreed || !method || !/^[1-5]$/.test(round ?? "") || !/^\d:\d{2}$/.test(time ?? "")) {
        throw new Error(`Incomplete or disputed result for ${names.join(" vs ")}`);
      }
      for (const [index, name] of names.entries()) {
        const roster = canonicalRankingInputs.fighters.filter((fighter) => (
          fighter.presentation.slug === [bout.red_fighter_source_id, bout.blue_fighter_source_id][index]
          || fighterMatch(name, fighter.fighter)
        ));
        if (roster.length > 1) throw new Error(`Ambiguous ranked identity for ${name}`);
        if (!roster.length) continue;
        const fighter = roster[0];
        const opponent = names[1 - index];
        const ledger = fighter.facts.fights.filter((fight) => fight.date === date && fighterMatch(fight.opponent, opponent));
        if (ledger.length > 1 || ledger.some((fight) => fight.officialResult !== outcomes[index])) {
          throw new Error(`Duplicate or disputed ledger entry for ${name} vs ${opponent}`);
        }
        ranked.push({ slug: fighter.presentation.slug, name: fighter.fighter, opponent, result: outcomes[index],
          division: bout.weight_class, method, round: Number(round), time, fightId: ledger[0]?.id ?? null });
      }
      return { id, pair, outcomes, winner: officialWinner ? normalizeFighter(officialWinner) : null, method, round, time };
    });
    const fingerprint = createHash("sha256").update(JSON.stringify(results.sort((a, b) => a.id.localeCompare(b.id)))).digest("hex");
    const key = metadata.source_event_key;
    const affected = Object.fromEntries(ranked.map(({ slug, fightId }) => [slug, fightId]).sort());
    const receipt = receipts[key];
    const status = !receipt ? "review"
      : receipt.fingerprint === fingerprint && JSON.stringify(receipt.fights) === JSON.stringify(affected)
        && ranked.every(({ fightId }) => fightId) ? "processed" : "conflict";
    return { key, date, url, espnId: espnCards[0].id, boutCount: results.length, status, fingerprint, ranked };
  }

  const target = process.argv[2];
  const exact = target ? absoluteUfcEventUrl(target) : null;
  if (target && !exact) throw new Error("Pass an exact UFC.com event URL or omit it for archive reconciliation.");
  const urls = exact ? [exact] : await archive(absoluteUfcEventsUrl, absoluteUfcEventUrl);
  const events = [];
  for (const url of urls) {
    try {
      const event = await reconcile(url);
      if (event) events.push(event);
    } catch (error) {
      events.push({ url, status: "blocked", reason: error.message });
    }
  }
  console.log(JSON.stringify(events, null, 2));
  if (events.some(({ status }) => status === "blocked" || status === "conflict")) process.exitCode = 1;
} finally {
  await vite.close();
}
