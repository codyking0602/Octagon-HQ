import { describe, expect, it } from "vitest";
import { replayBehaviorFor } from "./lineupModel";
import { playGameDefinition, playGames, type PlayGameId } from "./playRegistry";

const expectedIds: PlayGameId[] = [
  "average-fan", "millionaire", "sports-feud",
  "higher-lower",
  "wheel-ufc",
  "auction",
  "hit-the-number",
  "who-am-i",
  "find-leader",
  "wavelength",
  "blind-resume",
  "blind-rank",
  "keep-cut",
  "bar-trivia",
];

const originalDailyIds: PlayGameId[] = [
  "hit-the-number",
  "who-am-i",
  "find-leader",
  "wavelength",
  "blind-resume",
  "blind-rank",
  "keep-cut",
];

const officialDailyIds: PlayGameId[] = ["average-fan", "millionaire", "sports-feud", ...originalDailyIds.filter(id => id !== "bar-trivia"), "bar-trivia"];
const challengeableDailyIds = originalDailyIds.filter((id) => id !== "who-am-i" && id !== "bar-trivia");

describe("Play game lineup contracts", () => {
  it("keeps retired games out of the default public registry while Who Am I is live", () => {
    expect(playGames.map((game) => game.id)).toEqual(expectedIds);
    expect(playGames.map((game) => game.id)).not.toContain("better-than");
    expect(playGames.map((game) => game.id)).not.toContain("20-questions");
    expect(playGames.map((game) => game.id)).toContain("who-am-i");
    expect(playGameDefinition("20-questions").availability).toBe("retired");
    expect(playGameDefinition("who-am-i").availability).toBeUndefined();
    expect(new Set(playGames.map((game) => game.id)).size).toBe(playGames.length);

    for (const game of playGames) {
      expect(game.lineup.supportedTypes).toContain(game.lineup.defaultType);
      expect(game.lineup.replayBehavior).toBe(replayBehaviorFor(game.lineup.defaultType));
      expect(game.lineup.lineupSize === "variable" || game.lineup.lineupSize > 0).toBe(true);
      expect(game.lineup.difficultyModel.trim()).not.toBe("");
      expect(game.lineup.completionState).toBeTruthy();
      expect(game.lineup.newLineupControl).toBeTruthy();
      expect(game.lineup.repetitionPolicy).toBeTruthy();
      expect(typeof game.lineup.streakEligible).toBe("boolean");
      expect(typeof game.lineup.reminderEligible).toBe("boolean");
    }
  });

  it("declares the seven canonical official daily, streak, and reminder-eligible games", () => {
    const dailyGames = playGames.filter((game) => game.lineup.dailyEligible);
    const streakGames = playGames.filter((game) => game.lineup.streakEligible);
    const reminderGames = playGames.filter((game) => game.lineup.reminderEligible);
    expect(dailyGames.map((game) => game.id)).toEqual(officialDailyIds);
    expect(streakGames.map((game) => game.id)).toEqual(officialDailyIds);
    expect(reminderGames.map((game) => game.id)).toEqual(officialDailyIds);

    for (const gameId of originalDailyIds.filter(id => id !== "bar-trivia")) {
      expect(playGameDefinition(gameId).lineup).toMatchObject({
        historyRecording: "official-daily-and-casual",
        dailyEligible: true,
        streakEligible: true,
        reminderEligible: true,
      });
      expect(playGameDefinition(gameId).lineup.supportedTypes).toContain("daily");
      expect(playGameDefinition(gameId).lineup.supportedTypes).toContain("replayable");
    }
  });

  it("adds official Daily ownership to Who Am I while keeping casual replay and enabling exact challenges", () => {
    expect(playGameDefinition("who-am-i").lineup).toMatchObject({
      defaultType: "replayable",
      supportedTypes: ["daily", "replayable"],
      replayBehavior: "new-lineup",
      newLineupControl: "result-replay",
      lineupSize: 1,
      completionState: "identity-guessed-or-clue-limit",
      challengeEligible: true,
      dailyEligible: true,
      streakEligible: true,
      reminderEligible: true,
      historyRecording: "official-daily-and-casual",
    });
  });

  it("declares Hit the Number as the existing replayable game plus official Daily", () => {
    expect(playGameDefinition("hit-the-number").lineup).toMatchObject({
      defaultType: "replayable",
      supportedTypes: ["daily", "replayable", "curated"],
      replayBehavior: "new-lineup",
      newLineupControl: "button-and-result-replay",
      repetitionPolicy: "recent-items-deprioritized",
      lineupSize: "variable",
      completionState: "target-selection-locked",
      challengeEligible: true,
      dailyEligible: true,
      streakEligible: true,
      reminderEligible: true,
      historyRecording: "official-daily-and-casual",
    });
  });

  it("preserves casual new-lineup play and exact direct challenges for the Daily challenge games", () => {
    for (const gameId of challengeableDailyIds) {
      const contract = playGameDefinition(gameId).lineup;
      expect(contract.defaultType).toBe("replayable");
      expect(contract.supportedTypes).toContain("curated");
      expect(contract.replayBehavior).toBe("new-lineup");
      expect(contract.challengeEligible).toBe(true);
    }
  });

  it("enables UFC Higher or Lower exact profile challenges", () => {
    expect(playGameDefinition("higher-lower").lineup.challengeEligible).toBe(true);
  });

  it("gives every registered game a defined completion state", () => {
    expect(playGameDefinition("find-leader").lineup.completionState).toBe("leader-eliminated-or-nine-safe");
    expect(playGameDefinition("wavelength").lineup.completionState).toBe("fourth-guess-locked");
    expect(playGameDefinition("blind-resume").lineup.completionState).toBe("five-picks-complete");
    expect(playGameDefinition("blind-rank").lineup.completionState).toBe("five-slots-locked");
    expect(playGameDefinition("keep-cut").lineup.completionState).toBe("eight-decisions-locked");
    expect(playGameDefinition("auction").lineup.completionState).toBe("auction-complete");
    expect(playGameDefinition("wheel-ufc").lineup.completionState).toBe("wheel-ufc-complete");
    expect(playGameDefinition("hit-the-number").lineup.completionState).toBe("target-selection-locked");
    expect(playGameDefinition("20-questions").lineup.completionState).toBe("identity-guessed-or-question-limit");
    expect(playGameDefinition("who-am-i").lineup.completionState).toBe("identity-guessed-or-clue-limit");
  });

  it("keeps Keep Cut blind and locked instead of exposing the full board", () => {
    const game = playGameDefinition("keep-cut");
    expect(game.description).toContain("one at a time");
    expect(game.description).toContain("lock four keeps and four cuts");
    expect(game.lineup.difficultyModel).toContain("revealed one fighter at a time");
    expect(game.lineup.difficultyModel).toContain("decision locked");
  });
});
