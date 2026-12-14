import { describe, expect, it } from "vitest";
import { isBarTriviaQuestionActive } from "../games/barTriviaEngine";
import { NBA_BAR_TRIVIA_QUESTION_BANK } from "./nbaBarTriviaQuestionBank";
import { NBA_BAR_TRIVIA_CURRENT_EVENTS, validateNbaBarTriviaCurrentEvents } from "./nbaBarTriviaCurrentEvents";
import { buildNbaBarTriviaDailyBoard, NBA_BAR_TRIVIA_UNIQUE_APPEARANCES, scheduledBarTriviaDate } from "./nbaBarTriviaDailyRotation";

const questions = NBA_BAR_TRIVIA_QUESTION_BANK;
const stems = questions.map(q => q.prompt.toLowerCase());

describe("NBA Bar Trivia semantic duplicates and difficulty calibration", () => {
  it("retires recognized cross-game fact collisions, not just verbatim matching", () => {
    const bannedCrossGameMoments = [
      /what is it called when the defense illegally touches a descending shot/,
      /kobe bryant scored 81|kobe bryant scored 81|opponent when kobe bryant scored 81/,
      /1976 nba finals.*triple.overtime/,
      /allan houston.*1999.*series.winner/,
      /winning three.pointer in game 5 of the 2005 finals for the spurs/,
      /nicknamed ['"]the klaw['"]/,
    ];
    for (const banned of bannedCrossGameMoments) {
      expect(stems.some(prompt => banned.test(prompt)), `NBA Bar Trivia repeated fact: ${banned}`).toBe(false);
    }
    // The Phoenix Suns offensive era is only used for ONE prompt, not a second
    // Mike D'Antoni variant whose answer is different but fact is the same.
    expect(stems.filter(prompt => prompt.includes("seven seconds or less"))).toHaveLength(1);
  });

  it("keeps the tough rounds recognizable but not answer-leaking", () => {
    const allIds = new Set(questions.map(q => q.id));
    expect(allIds.size).toBe(200);
    const gradeCorrections = [
      "nba-bt-h-001", "nba-bt-h-036", "nba-bt-f-010", "nba-bt-f-011",
      "nba-bt-200-h-01", "nba-bt-200-h-18", "nba-bt-200-f-04",
    ];
    for (const id of gradeCorrections) {
      const q = questions.find(row => row.id === id);
      expect(q, `Missing reviewed fact: ${id}`).toBeDefined();
      expect(q!.prompt.toLowerCase()).not.toContain(q!.answer.toLowerCase());
      expect(q!.sourceUrl).toMatch(/^https:\/\/www\.nba\.com\//);
      expect(q!.explanation.length).toBeGreaterThan(70);
    }
  });
});

describe("NBA Bar Trivia current-event editorial publishing", () => {
  it("only stages verified, bounded and sourced NBA current events", () => {
    expect(NBA_BAR_TRIVIA_CURRENT_EVENTS.filter(q => q.verifiedAt! <= "2026-12-08")).toHaveLength(12);
    expect(() => validateNbaBarTriviaCurrentEvents(NBA_BAR_TRIVIA_CURRENT_EVENTS)).not.toThrow();
    for (const q of NBA_BAR_TRIVIA_CURRENT_EVENTS) {
      expect(q.contentType).toBe("current-event");
      expect(q.sourceUrl).toMatch(/^https:\/\/www\.nba\.com\//);
      expect(q.activeFrom).toBeTruthy();
      expect(q.expiresAt).toBeTruthy();
      expect(q.verifiedAt).toBeTruthy();
      expect(isBarTriviaQuestionActive(q, new Date(Date.parse(q.activeFrom!) - 60_000))).toBe(false);
      expect(isBarTriviaQuestionActive(q, new Date(Date.parse(q.activeFrom!) + 60_000))).toBe(true);
      expect(isBarTriviaQuestionActive(q, new Date(Date.parse(q.expiresAt!) + 60_000))).toBe(false);
    }
    expect(() => validateNbaBarTriviaCurrentEvents([
      { ...NBA_BAR_TRIVIA_CURRENT_EVENTS[0]!, expiresAt: "2028-01-01T00:00:00Z" },
    ])).toThrow();
  });

  it("uses at most two eligible stories on each scheduled board and never resurrects expired launch-week news", () => {
    const seen = new Set<string>();
    let newsCount = 0;
    for (let slot = 0; slot < NBA_BAR_TRIVIA_UNIQUE_APPEARANCES; slot++) {
      const board = buildNbaBarTriviaDailyBoard(slot, "2026-10-23");
      const news = board.questions.filter(q => q.contentType === "current-event");
      expect(news.length).toBeLessThanOrEqual(2);
      newsCount += news.length;
      for (const q of news) expect(isBarTriviaQuestionActive(q, scheduledBarTriviaDate(slot)), q.id).toBe(true);
      for (const q of board.questions) {
        expect(seen.has(q.id), `Repeated at appearance ${slot}: ${q.id}`).toBe(false);
        seen.add(q.id);
      }
    }
    // Two Nov 4–7 stories qualify on Nov 19; two of the three Nov 24
    // editorial additions qualify on Dec 3; one Dec 8 addition qualifies on Dec 23.
    expect(newsCount).toBeGreaterThanOrEqual(5);
    expect(seen.size).toBe(200);
  });

  it("keeps all 20 appearances unique even when their caller as-of dates change", () => {
    const seen = new Set<string>();
    const news = new Set<string>();
    for (let slot = 0; slot < NBA_BAR_TRIVIA_UNIQUE_APPEARANCES; slot++) {
      const board = buildNbaBarTriviaDailyBoard(slot, "2026-10-27");
      expect(board.questions.filter(q => q.contentType === "current-event").length).toBeLessThanOrEqual(2);
      for (const q of board.questions) {
        expect(seen.has(q.id), `Repeated at appearance ${slot}: ${q.id}`).toBe(false);
        seen.add(q.id);
        if (q.contentType === "current-event") news.add(q.id);
      }
    }
    expect(seen.size).toBe(200);
    expect(news.size).toBeGreaterThanOrEqual(5);
    expect(news.has("nba-current-2026-11-04-wembanyama-52-24")).toBe(true);
    expect(news.has("nba-current-2026-11-07-warriors-seven-straight")).toBe(true);
    const nov24 = NBA_BAR_TRIVIA_CURRENT_EVENTS.filter(q => q.verifiedAt === "2026-11-24");
    expect(nov24).toHaveLength(3);
    expect(nov24.filter(q => news.has(q.id))).toHaveLength(2);
    const dec3 = buildNbaBarTriviaDailyBoard(1, "2026-12-03").questions.filter(q => q.contentType === "current-event");
    expect(dec3).toHaveLength(2);
    for (const q of dec3) {
      expect(nov24.some(row => row.id === q.id)).toBe(true);
      expect(isBarTriviaQuestionActive(q, "2026-12-03T18:00:00Z")).toBe(true);
    }
    const dec23 = buildNbaBarTriviaDailyBoard(2, "2026-12-23").questions.filter(q => q.contentType === "current-event");
    // Dec 23 is a future appearance; later verified news may share or replace its optional slot.
    expect(dec23.length).toBeGreaterThanOrEqual(1);
    expect(dec23.length).toBeLessThanOrEqual(2);
    for (const q of dec23) expect(isBarTriviaQuestionActive(q, scheduledBarTriviaDate(2))).toBe(true);
    if (!NBA_BAR_TRIVIA_CURRENT_EVENTS.some(q => q.verifiedAt! > "2026-12-08" && isBarTriviaQuestionActive(q, scheduledBarTriviaDate(2)))) {
      expect(dec23.map(q => q.id)).toEqual(["nba-current-2026-12-03-thompson-three-point-milestone"]);
    }
    expect(NBA_BAR_TRIVIA_QUESTION_BANK).toHaveLength(200);
  });

  it("keeps all 200 evergreen questions available while maintaining 20 unique mixed boards", () => {
    const seen = new Set<string>();
    const seenEvergreen = new Set<string>();
    const news = new Set<string>();
    for (let slot = 0; slot < NBA_BAR_TRIVIA_UNIQUE_APPEARANCES; slot++) {
      const board = buildNbaBarTriviaDailyBoard(slot, "2026-11-15");
      const dated = board.questions.filter(q => q.contentType === "current-event");
      expect(dated.length).toBeLessThanOrEqual(2);
      for (const q of board.questions) {
        expect(seen.has(q.id)).toBe(false);
        seen.add(q.id);
        if (q.contentType === "current-event") news.add(q.id);
        else seenEvergreen.add(q.id);
      }
    }
    expect(NBA_BAR_TRIVIA_QUESTION_BANK).toHaveLength(200);
    expect([...seenEvergreen].every(id => questions.some(q => q.id === id))).toBe(true);
    expect(seenEvergreen.size + news.size).toBe(200);
    expect(news.size).toBeGreaterThanOrEqual(5);
    expect(seen.size).toBe(200);
    expect(() => buildNbaBarTriviaDailyBoard(0, "not-a-date")).toThrow();
  });
});
