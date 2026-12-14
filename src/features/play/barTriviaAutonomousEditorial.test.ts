import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { barTriviaDifficultyForRound, isBarTriviaQuestionActive, type BarTriviaQuestion } from "../games/barTriviaEngine";
import { NBA_BAR_TRIVIA_CURRENT_EVENTS } from "../nba/nbaBarTriviaCurrentEvents";
import { NBA_BAR_TRIVIA_QUESTION_BANK } from "../nba/nbaBarTriviaQuestionBank";
import { BAR_TRIVIA_CURRENT_EVENT_QUESTIONS } from "./barTriviaCurrentEvents";
import { BAR_TRIVIA_QUESTION_BANK } from "./barTriviaQuestionBank";

const sports = ["cfb", "nba", "nfl", "ufc"] as const;
const auditAreas = ["bar-trivia-active-expired-retired", "average-fan", "millionaire", "sports-feud", "higher-lower", "find-the-leader", "who-am-i", "published-daily-and-other-equivalents"] as const;
type NewsSport = (typeof sports)[number];
type Source = { url: string; publisher: string; publishedAt: string };
type Evidence = {
  id: string; storyKey: string; eventDate: string;
  primary: Source; corroboration: Source; fact: string;
  duplicateAudit: Record<(typeof auditAreas)[number], string>;
};
type Batch = {
  reviewedAt: string; baseSha: string;
  research: Record<NewsSport, string>;
  exceptionalVolumeReason?: string;
  questions: Evidence[];
};
type ReceiptLedger = { version: number; legacyCurrentEventIds: string[]; batches: Batch[] };

const DAY = 86_400_000;
const normalized = (value: string) => value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const dateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const https = (value: string) => { try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password && url.pathname.length > 1; } catch { return false; } };

function verifyReceipt(q: BarTriviaQuestion, e: Evidence, batch: Batch) {
  expect(q.id).toBe(e.id);
  expect(sports).toContain(q.league);
  expect(q.contentType).toBe("current-event");
  expect(q.difficulty).toBe(barTriviaDifficultyForRound(q.round));
  expect(q.prompt.trim().length).toBeGreaterThan(20);
  expect(q.explanation.trim().length).toBeGreaterThan(20);
  expect(q.choices).toHaveLength(4);
  expect(q.choices.every(choice => normalized(choice).length > 0)).toBe(true);
  expect(new Set(q.choices.map(normalized)).size).toBe(4);
  expect(q.choices.filter(choice => choice === q.answer)).toHaveLength(1);
  expect((" " + normalized(q.prompt) + " ").includes(" " + normalized(q.answer) + " ")).toBe(false);
  expect(q.sourceId?.trim()).toBeTruthy();
  expect(q.sourceUrl).toBe(e.primary.url);
  expect(q.verifiedAt).toBe(batch.reviewedAt);
  expect(dateOnly(e.eventDate)).toBe(true);
  expect(e.eventDate <= batch.reviewedAt).toBe(true);
  expect(e.storyKey.trim().length).toBeGreaterThan(8);
  expect(e.fact.trim().length).toBeGreaterThan(20);
  expect(e.primary.url).not.toBe(e.corroboration.url);
  expect(normalized(e.primary.publisher)).not.toBe(normalized(e.corroboration.publisher));
  for (const source of [e.primary, e.corroboration]) {
    expect(https(source.url)).toBe(true);
    expect(source.publisher.trim()).toBeTruthy();
    expect(dateOnly(source.publishedAt)).toBe(true);
    expect(source.publishedAt >= e.eventDate && source.publishedAt <= batch.reviewedAt).toBe(true);
  }
  expect(Object.keys(e.duplicateAudit).sort()).toEqual([...auditAreas].sort());
  for (const area of auditAreas) expect(e.duplicateAudit[area].trim().length, area).toBeGreaterThan(20);
  const start = Date.parse(q.activeFrom ?? "");
  const end = Date.parse(q.expiresAt ?? "");
  expect(Number.isFinite(start) && Number.isFinite(end)).toBe(true);
  expect(q.activeFrom!.slice(0, 10) >= batch.reviewedAt).toBe(true);
  expect(end).toBeGreaterThan(start);
  if (q.league === "nba") expect(end - start).toBeLessThanOrEqual(21 * DAY);
  expect(isBarTriviaQuestionActive(q, new Date(start - 1))).toBe(false);
  expect(isBarTriviaQuestionActive(q, new Date(start))).toBe(true);
  expect(isBarTriviaQuestionActive(q, new Date(end + 1))).toBe(false);
}

describe("Phase 5.2 autonomous news publication receipts", () => {
  it("retains the legacy inventory and requires one evidence receipt for every subsequent addition", () => {
    const ledger = JSON.parse(readFileSync("docs/bar-trivia-autonomous-receipts.json", "utf8")) as ReceiptLedger;
    const current = [...BAR_TRIVIA_CURRENT_EVENT_QUESTIONS, ...NBA_BAR_TRIVIA_CURRENT_EVENTS];
    const allIds = current.map(q => q.id);
    const legacy = new Set(ledger.legacyCurrentEventIds);
    expect(ledger.version).toBe(1);
    expect(legacy.size).toBe(78);
    expect(new Set(allIds).size).toBe(allIds.length);
    for (const id of legacy) expect(allIds, id).toContain(id);
    const newRows = current.filter(q => !legacy.has(q.id));
    const records = ledger.batches.flatMap(batch => batch.questions.map(e => ({ e, batch })));
    expect(records.map(({ e }) => e.id).sort()).toEqual(newRows.map(q => q.id).sort());
    expect(new Set(records.map(({ e }) => normalized(e.storyKey))).size).toBe(records.length);
    const batchDates = new Set<string>();
    const prior = [...current, ...BAR_TRIVIA_QUESTION_BANK, ...NBA_BAR_TRIVIA_QUESTION_BANK];
    for (const batch of ledger.batches) {
      expect(dateOnly(batch.reviewedAt)).toBe(true);
      expect(batch.reviewedAt >= "2026-12-14").toBe(true);
      expect(batch.baseSha).toMatch(/^[a-f0-9]{40}$/);
      expect(batchDates.has(batch.reviewedAt)).toBe(false);
      batchDates.add(batch.reviewedAt);
      expect(Object.keys(batch.research).sort()).toEqual([...sports]);
      for (const sport of sports) expect(batch.research[sport].trim().length).toBeGreaterThan(20);
      expect(batch.questions.length).toBeGreaterThan(0);
      if (batch.questions.length > 4) expect(batch.exceptionalVolumeReason?.trim().length ?? 0).toBeGreaterThan(30);
    }
    for (const { e, batch } of records) {
      const q = newRows.find(row => row.id === e.id)!;
      verifyReceipt(q, e, batch);
      const collisions = prior.filter(other => other.id !== q.id &&
        (normalized(other.prompt) === normalized(q.prompt) ||
         (q.factKey && other.factKey === q.factKey) ||
         (q.sourceId && other.sourceId === q.sourceId)));
      expect(collisions.map(other => other.id), q.id + " duplicates an existing question").toEqual([]);
      const bank = q.league === "nba" ? NBA_BAR_TRIVIA_CURRENT_EVENTS : BAR_TRIVIA_QUESTION_BANK;
      expect(bank.filter(row => row.id === q.id), q.id + " must be eligible inventory").toHaveLength(1);
    }
  });

  it("rejects answer leaks, duplicate choices, stale windows and incomplete corroboration", () => {
    const q: BarTriviaQuestion = {
      id: "nba-current-fixture", league: "nba", round: "round1", difficulty: "easy",
      category: "Championships", prompt: "Which team won the fictional exhibition championship?",
      choices: ["Alpha", "Beta", "Gamma", "Delta"], answer: "Alpha",
      explanation: "Alpha won the fictional exhibition championship.", contentType: "current-event",
      sourceId: "nba-fixture", sourceUrl: "https://example.com/primary", verifiedAt: "2026-12-14",
      activeFrom: "2026-12-14T00:00:00-06:00", expiresAt: "2026-12-27T23:59:59-06:00",
    };
    const audit = Object.fromEntries(auditAreas.map(area => [area, "Fixture-only evidence, no production content."])) as Evidence["duplicateAudit"];
    const e: Evidence = { id: q.id, storyKey: "fixture-exhibition-result", eventDate: "2026-12-13",
      primary: { url: q.sourceUrl!, publisher: "Official example", publishedAt: "2026-12-13" },
      corroboration: { url: "https://example.org/secondary", publisher: "Independent example", publishedAt: "2026-12-14" },
      fact: "Alpha won the fictional exhibition championship.", duplicateAudit: audit };
    const batch: Batch = { reviewedAt: "2026-12-14", baseSha: "a".repeat(40),
      research: { nfl: "fixture", cfb: "fixture", ufc: "fixture", nba: "fixture" }, questions: [e] };
    expect(() => verifyReceipt(q, e, batch)).not.toThrow();
    expect(() => verifyReceipt({ ...q, prompt: "Did Alpha win the fictional exhibition championship?" }, e, batch)).toThrow();
    expect(() => verifyReceipt({ ...q, choices: ["Alpha", "alpha", "Gamma", "Delta"] }, e, batch)).toThrow();
    expect(() => verifyReceipt({ ...q, expiresAt: "2027-02-01T00:00:00Z" }, e, batch)).toThrow();
    expect(() => verifyReceipt(q, { ...e, eventDate: "2026-12-15" }, batch)).toThrow();
    expect(() => verifyReceipt(q, { ...e, corroboration: e.primary }, batch)).toThrow();
    expect(() => verifyReceipt(q, { ...e, duplicateAudit: { ...audit, "who-am-i": "" } }, batch)).toThrow();
  });
});
