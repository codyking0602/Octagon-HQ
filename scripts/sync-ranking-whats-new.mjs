#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { snapshots } from "./ufc-ranking-history.mjs";
import { createServer } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const supabaseUrl = process.env.SUPABASE_URL?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const sourceSha = process.env.SOURCE_SHA?.trim().toLowerCase();
const maxAttempts = Math.min(20, Math.max(1, Number(process.env.RANKING_SYNC_MAX_ATTEMPTS ?? 1)));
const retryDelayMs = Math.min(30_000, Math.max(1_000, Number(process.env.RANKING_SYNC_RETRY_DELAY_MS ?? 15_000)));
const requiredContractVersion = 3;

if (!supabaseUrl || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supabaseUrl)) {
  throw new Error("A valid production SUPABASE_URL is required.");
}
if (!serviceRoleKey) {
  throw new Error("SUPABASE_SERVICE_ROLE_KEY is required.");
}
if (!sourceSha || !/^[0-9a-f]{40}$/.test(sourceSha)) {
  throw new Error("SOURCE_SHA must be the exact 40-character deployment SHA.");
}
if (!Number.isInteger(maxAttempts) || !Number.isInteger(retryDelayMs)) {
  throw new Error("Ranking synchronization retry settings must be integers.");
}

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const vite = await createServer({
  root,
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true },
});

try {
  const [rankingModel, watchlistModel] = await Promise.all([
    vite.ssrLoadModule("/src/features/rankings/rankingModel.ts"),
    vite.ssrLoadModule("/src/features/home/shanesWatchlist.ts"),
  ]);

  const rows = rankingModel.allTime.map((fighter) => ({
    slug: fighter.slug,
    name: fighter.name,
    board: fighter.board,
    rank: fighter.rank,
  }));
  const watchlistRows = watchlistModel.shanesWatchlist.fighters.map((fighter) => ({
    id: fighter.id,
    name: fighter.name,
    note: fighter.boardNote,
  }));

  if (!rows.length || new Set(rows.map((row) => row.slug)).size !== rows.length) {
    throw new Error("The canonical ranking model did not produce one unique row per fighter.");
  }
  if (!watchlistRows.length || new Set(watchlistRows.map((row) => row.id)).size !== watchlistRows.length) {
    throw new Error("Fighters to Watch did not produce one unique row per fighter.");
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let result = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const { data, error } = await client.rpc("sync_ranking_whats_new", {
      p_source_sha: sourceSha,
      p_rows: rows,
      p_watchlist_rows: watchlistRows,
    });

    if (!error) {
      const candidate = data && typeof data === "object" ? data : {};
      if (candidate.sync_contract_version === requiredContractVersion) {
        result = candidate;
        break;
      }

      if (attempt === maxAttempts) {
        throw new Error(
          `Rankings and Fighters What's New sync contract ${requiredContractVersion} was not deployed.`,
        );
      }

      console.log(
        `Ranking sync contract ${requiredContractVersion} is not deployed yet; retrying (${attempt}/${maxAttempts}).`,
      );
      await wait(retryDelayMs);
      continue;
    }

    const migrationStillDeploying = error.code === "PGRST202"
      || /sync_ranking_whats_new/i.test(error.message ?? "");
    if (!migrationStillDeploying || attempt === maxAttempts) {
      throw new Error(`Rankings and Fighters What's New sync failed: ${error.message}`);
    }

    console.log(`Ranking sync RPC is not available yet; retrying (${attempt}/${maxAttempts}).`);
    await wait(retryDelayMs);
  }

  if (!result) throw new Error("Rankings and Fighters What's New sync returned no result.");

  const receipts = JSON.parse(await readFile(path.join(root, "docs/rankings/ufc-event-receipts.json"), "utf8"));
  const { compareBoards, highlights, headline } = await vite.ssrLoadModule("/src/features/rankings/reveal/history.ts");
  const { canonicalRankingInputs } = await vite.ssrLoadModule("/src/features/rankings/data/rankingInputs.ts");
  // Cloudflare and Supabase releases can finish in either order.
  let last;
  for (let attempt = 1; ; attempt++) {
    const response = await client.rpc("last_ufc_ranking_snapshot");
    if (!response.error) { last = response.data; break; }
    if (response.error.code !== "PGRST202" || attempt >= maxAttempts) throw new Error(response.error.message);
    await wait(retryDelayMs);
  }
  const pending = snapshots({ last, sha: sourceSha, allTime: rankingModel.allTime,
    inputs: canonicalRankingInputs, receipts, compareBoards });
  const notices = {
    p_previous: last?.sha ?? null,
    p_snapshots: pending,
    p_sha: sourceSha,
    p_ranks: Object.fromEntries(watchlistModel.shanesWatchlist.fighters.map(({ id, rank }) => [id, rank])),
    p_cards: {},
  };
  // One in-app notice for the edition. Never re-announce the imported archive.
  const current = pending.find(snapshot => snapshot.edition === sourceSha);
  if (current) {
    const name = slug => rankingModel.getFighter(slug)?.name ?? slug.replaceAll("-", " ");
    const [lead, ...others] = highlights(current);
    if (lead) {
      const key = Object.keys(receipts).find(key => receipts[key].summary
        && key.replace(/^event\//, "").replaceAll("-", " ").toUpperCase() === current.event);
      notices.p_cards[key ?? `edition/${sourceSha}`] = {
        edition: sourceSha,
        title: headline(lead, name).slice(0, 100),
        summary: [current.event, ...others.slice(0, 3).map(move => headline(move, name)),
          "Watch the Rankings Reveal"].join(" · ").slice(0, 280),
      };
    }
  }
  const live = await fetch("https://the.hq-app.workers.dev/deployment.json", { cache: "no-store" });
  if (!live.ok || (await live.json()).sha !== sourceSha) throw new Error("Production moved during ranking sync.");
  const { data: published, error: noticeError } = await client.rpc("publish_ufc_ranking_update", notices);
  if (noticeError) throw new Error(noticeError.message);
  const receipt = await client.rpc("last_ufc_ranking_snapshot");
  if (receipt.error || receipt.data?.sha !== (pending.at(-1)?.sha ?? last?.sha)) throw new Error("Snapshot receipt mismatch.");
  console.log(`Ranking snapshots appended: ${pending.length}. Latest: ${receipt.data.sha}.`);
  const replay = await client.rpc("publish_ufc_ranking_update", {
    ...notices, p_previous: receipt.data.sha, p_snapshots: [],
  });
  if (replay.error || replay.data !== 0) throw new Error("Ranking publication replay failed.");
  console.log(`UFC ranking announcements published: ${published}. Replay: ${replay.data}.`);

  console.log([
    "Rankings and Fighters What's New sync complete.",
    `Contract: v${result.sync_contract_version}.`,
    `Ranked fighters: ${result.fighter_count ?? rows.length}.`,
    `Watchlist fighters: ${result.watchlist_count ?? watchlistRows.length}.`,
    `Ranking baseline created: ${result.ranking_baseline_created === true ? "yes" : "no"}.`,
    `Watchlist baseline created: ${result.watchlist_baseline_created === true ? "yes" : "no"}.`,
    `New fighters published: ${result.new_fighters_published ?? 0}.`,
    `Meaningful movements detected: ${result.meaningful_movements_detected ?? 0}.`,
    `Movement items published: ${result.ranking_movements_published ?? 0}.`,
    `Major ranking updates published: ${result.major_ranking_updates_published ?? 0}.`,
    `Rich preview movements captured: ${result.rich_preview_movement_count ?? 0}.`,
    `Fighters to Watch published: ${result.fighters_to_watch_published ?? 0}.`,
    `Watchlist IDs seen: ${result.watchlist_seen_count ?? watchlistRows.length}.`,
  ].join(" "));
} finally {
  await vite.close();
}
