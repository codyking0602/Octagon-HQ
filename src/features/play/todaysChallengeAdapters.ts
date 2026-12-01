import { playGameDefinition, type PlayGameId } from "./playRegistry";
import type { OfficialDailyGameType } from "./todaysChallengeRuntime";

export type DailyGameType = OfficialDailyGameType | "higher_lower";

export interface OfficialAttempt {
  nativeScore: number;
  normalizedScore: number;
  completedAt: string;
  publicResult: Record<string, unknown>;
}

export interface TodayChallengeAdapter {
  gameType: DailyGameType;
  gameId: PlayGameId;
  title: string;
  dailyRoute: string;
  casualRoute: string;
  cta: string;
  instructions: string;
  footballInstructions: string;
  nativeResultLabel: string;
  nativeDisplay: (attempt: Pick<OfficialAttempt, "nativeScore" | "publicResult">) => string;
}

export const TODAY_CHALLENGE_ADAPTERS = {
  find_leader: {
    gameType: "find_leader",
    gameId: "find-leader",
    title: "Find the Leader",
    dailyRoute: "/play/find-leader",
    casualRoute: "/play/find-leader?mode=replayable",
    cta: "Tap to play",
    instructions: "Eliminate nine fighters without removing the challenge’s verified stat leader.",
    footballInstructions: "Eliminate nine players without removing the challenge’s verified stat leader.",
    nativeResultLabel: "Round score",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/10`,
  },
  blind_resume: {
    gameType: "blind_resume",
    gameId: "blind-resume",
    title: "Blind Resume",
    dailyRoute: "/play/blind-resume?mode=daily",
    casualRoute: "/play/blind-resume",
    cta: "Make the challenge’s picks",
    instructions: "Choose the stronger UFC career five times without seeing either name.",
    footballInstructions: "Choose the stronger football résumé three times without seeing either name.",
    nativeResultLabel: "Correct picks",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/5`,
  },
  wavelength: {
    gameType: "wavelength",
    gameId: "wavelength",
    title: "Wavelength",
    dailyRoute: "/play/wavelength?mode=daily",
    casualRoute: "/play/wavelength",
    cta: "Guess the number",
    instructions: "Use four adaptive clues to land as close as possible to the hidden 1–100 target.",
    footballInstructions: "Use four adaptive clues to land as close as possible to the hidden 1–100 target.",
    nativeResultLabel: "Wavelength score",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/100`,
  },
  blind_rank_5: {
    gameType: "blind_rank_5",
    gameId: "blind-rank",
    title: "Blind Rank 5",
    dailyRoute: "/play/blind-rank?mode=daily",
    casualRoute: "/play/blind-rank",
    cta: "Rank the challenge’s five",
    instructions: "Place each mystery fighter before the next fighter is revealed. Every slot locks.",
    footballInstructions: "Place each mystery football subject before the next subject is revealed. Every slot locks.",
    nativeResultLabel: "Correct comparisons",
    nativeDisplay: (attempt) => `${attempt.nativeScore} of 10 comparisons`,
  },
  keep_4_cut_4: {
    gameType: "keep_4_cut_4",
    gameId: "keep-cut",
    title: "Keep 4, Cut 4",
    dailyRoute: "/play/keep-cut?mode=daily",
    casualRoute: "/play/keep-cut",
    cta: "Make the challenge’s eight calls",
    instructions: "Decide one fighter at a time. Every call locks, future fighters stay hidden, and a full tray forces the rest to the other side.",
    footballInstructions: "Decide one football subject at a time. Every call locks, future subjects stay hidden, and a full tray forces the rest to the other side.",
    nativeResultLabel: "Correct comparisons",
    nativeDisplay: (attempt) => `${attempt.nativeScore} of 16 comparisons`,
  },
  hit_the_number: {
    gameType: "hit_the_number",
    gameId: "hit-the-number",
    title: "Hit the Number",
    dailyRoute: "/play/hit-the-number?mode=daily",
    casualRoute: "/play/hit-the-number",
    cta: "Hit the challenge’s target",
    instructions: "Choose the required fighters and get as close as possible without going over. Lock only when you are ready.",
    footballInstructions: "Choose the required football subjects and get as close as possible without going over. Lock only when you are ready.",
    nativeResultLabel: "Fighter total",
    nativeDisplay: (attempt) => `${attempt.nativeScore}`,
  },
  millionaire: {
    gameType: "millionaire",
    gameId: "millionaire",
    title: "Who Wants to Be a Millionaire?",
    dailyRoute: "/play/millionaire?mode=daily",
    casualRoute: "/play/millionaire",
    cta: "Climb the ladder",
    instructions: "Eight questions. Three lifelines. Climb from $500 to $1,000,000.",
    footballInstructions: "Eight questions. Three lifelines. Climb from $500 to $1,000,000.",
    nativeResultLabel: "Millionaire score",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/100`,
  },
  sports_feud: {
    gameType: "sports_feud",
    gameId: "sports-feud",
    title: "Sports Feud",
    dailyRoute: "/play/sports-feud?mode=daily",
    casualRoute: "/play/sports-feud",
    cta: "Clear the board",
    instructions: "Clear two UFC answer boards before three strikes, then finish five Fast Money prompts in 45 seconds.",
    footballInstructions: "Clear two NFL or CFB answer boards before three strikes, then finish five Fast Money prompts in 45 seconds.",
    nativeResultLabel: "Sports Feud score",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/100`,
  },
  bar_trivia: {
    gameType: "bar_trivia",
    gameId: "bar-trivia",
    title: "Bar Trivia",
    dailyRoute: "/play/bar-trivia?mode=daily",
    casualRoute: "/play/bar-trivia",
    cta: "Pull up a stool",
    instructions: "Ten UFC questions across rising rounds, a hidden Double Round, streak heat, and Last Call.",
    footballInstructions: "Ten NFL or college football questions across rising rounds, a hidden Double Round, streak heat, and Last Call.",
    nativeResultLabel: "Bar Trivia score",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/100`,
  },
  average_fan: {
    gameType: "average_fan",
    gameId: "average-fan",
    title: "Are You Smarter Than an Average Fan?",
    dailyRoute: "/play/average-fan?mode=daily",
    casualRoute: "/play/average-fan?mode=casual",
    cta: "Pick your fan",
    instructions: "Choose a fan, work all 10 UFC grade-and-subject tiles, then decide whether to bank your HQ score or play the Final.",
    footballInstructions: "Choose a fan, work all 10 football grade-and-subject tiles, then decide whether to bank your HQ score or play the Final.",
    nativeResultLabel: "Average Fan score",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/100`,
  },
  who_am_i: {
    gameType: "who_am_i",
    gameId: "who-am-i",
    title: "Who Am I?",
    dailyRoute: "/play/who-am-i?mode=daily",
    casualRoute: "/play/who-am-i",
    cta: "Identify the challenge’s subject",
    instructions: "Solve from clue pairs before the score falls, or save the round on the Recovery Board.",
    footballInstructions: "Solve from clue pairs before the score falls, or save the round on the Recovery Board.",
    nativeResultLabel: "Who Am I score",
    nativeDisplay: (attempt) => `${attempt.nativeScore}/100`,
  },
} as const satisfies Record<Exclude<OfficialDailyGameType, "higher_lower">, TodayChallengeAdapter>;

// NBA retains its own released route. Football stays staged until a future
// coordinated calendar activates it, and UFC stays inactive.
export const FOOTBALL_HIGHER_LOWER_DAILY_ADAPTER: TodayChallengeAdapter = {
  gameType: "higher_lower",
  gameId: "higher-lower",
  title: "Higher or Lower",
  dailyRoute: "/football/today",
  casualRoute: "/football/higher-lower",
  cta: "Make the comparison",
  instructions: "Compare ten football players and teams using real stats.",
  footballInstructions: "Ten NFL and College Football comparisons. Pick higher or lower to score.",
  nativeResultLabel: "Correct comparisons",
  nativeDisplay: (attempt) => `${attempt.nativeScore}/10`,
};


export const NBA_HIGHER_LOWER_DAILY_ADAPTER: TodayChallengeAdapter = {
  gameType: "higher_lower",
  gameId: "higher-lower",
  title: "Higher or Lower",
  dailyRoute: "/nba/today",
  casualRoute: "/nba/higher-lower",
  cta: "Make the comparison",
  instructions: "Compare ten NBA seasons and legends. Make every higher or lower call count.",
  footballInstructions: "Compare ten NBA seasons and legends.",
  nativeResultLabel: "Correct comparisons",
  nativeDisplay: (attempt) => `${attempt.nativeScore}/10`,
};

export const UFC_HIGHER_LOWER_DAILY_ADAPTER: TodayChallengeAdapter = {
  gameType: "higher_lower",
  gameId: "higher-lower",
  title: "Higher or Lower",
  dailyRoute: "/play/higher-lower?mode=daily",
  casualRoute: "/play/higher-lower",
  cta: "Compare UFC fighters",
  instructions: "Ten official UFC statistical comparisons. Choose Higher or Lower.",
  footballInstructions: "Ten official UFC statistical comparisons.",
  nativeResultLabel: "Correct comparisons",
  nativeDisplay: (attempt) => `${attempt.nativeScore}/10`,
};

export function todayChallengeAdapter(gameType: DailyGameType | string | undefined, sport?: string): TodayChallengeAdapter | null {
  if (gameType === "higher_lower") {
    return sport === "football" ? FOOTBALL_HIGHER_LOWER_DAILY_ADAPTER
      : (sport === "ufc" ? UFC_HIGHER_LOWER_DAILY_ADAPTER : NBA_HIGHER_LOWER_DAILY_ADAPTER);
  }
  if (!gameType || !(gameType in TODAY_CHALLENGE_ADAPTERS)) return null;
  return TODAY_CHALLENGE_ADAPTERS[gameType as keyof typeof TODAY_CHALLENGE_ADAPTERS];
}

export function todayChallengeGameDefinition(gameType: DailyGameType | string | undefined) {
  if (gameType === "higher_lower") return null;
  const adapter = todayChallengeAdapter(gameType);
  return adapter ? playGameDefinition(adapter.gameId) : null;
}