import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import { snapshots } from "./ufc-ranking-history.mjs";

const vite = await createServer({ configFile: false, appType: "custom", server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { allTime } = await vite.ssrLoadModule("/src/features/rankings/rankingModel.ts");
  const { canonicalRankingInputs: inputs } = await vite.ssrLoadModule("/src/features/rankings/data/rankingInputs.ts");
  const { compareBoards } = await vite.ssrLoadModule("/src/features/rankings/reveal/history.ts");
  const receipts = JSON.parse(readFileSync("docs/rankings/ufc-event-receipts.json"));
  const args = { sha: "a".repeat(40), allTime, inputs, receipts, compareBoards };
  const pending = snapshots(args);
  assert.equal(pending[1].changes.find(c => c.slug === "kayla-harrison").event, "UFC 334");
  assert.equal(pending[2].changes[0].reasons[0], "WIN vs Charles Oliveira");
  assert.deepEqual(snapshots({ ...args, last: pending.at(-1) }), []);
  console.log(pending.map(s => [s.sha, s.event, s.changes.length]));
} finally {
  await vite.close();
}
