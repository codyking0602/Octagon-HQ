// UFC-only audit and scorecards in docs/rankings/diego-lopes-20261214.md.
import type { RankingInputFighter } from "./rankingInputs";

type Fight = RankingInputFighter["facts"]["fights"][number];
type Bout = {
  date: string;
  opponent: string;
  division?: string;
  method: "decision" | "submission" | "ko-tko";
  tier: string;
  rounds: [won: number, lost: number];
  title?: "vacant-undisputed" | "normal";
  peak?: number;
} & ({ loss: true } | { loss?: false; credit: number; note: string });

const fighter = "Diego Lopes";
const featherweight = "Featherweight";
const primeStart = "2024-04-13";
const bouts: Bout[] = [
  {
    date: "2023-05-06", opponent: "Movsar Evloev", method: "decision",
    tier: "top-ten", rounds: [1, 2], loss: true,
  },
  {
    date: "2023-08-05", opponent: "Gavin Tucker", method: "submission",
    tier: "solid", rounds: [1, 0], credit: 0.25,
    note: "Unranked and returning from more than two years away.",
  },
  {
    date: "2023-11-11", opponent: "Pat Sabatini", method: "ko-tko",
    tier: "solid", rounds: [1, 0], credit: 0.45,
    note: "Established 5-1 UFC opponent outside the rankings.",
  },
  {
    date: primeStart, opponent: "Sodiq Yusuff", method: "ko-tko",
    tier: "ranked", rounds: [1, 0], credit: 0.65,
    note: "First ranked win, a first-round finish of No. 13.",
  },
  {
    date: "2024-06-29", opponent: "Dan Ige", method: "decision", division: "Catchweight",
    tier: "ranked", rounds: [2, 1], credit: 0.45,
    note: "No. 13 featherweight took a 165-pound bout on hours of notice.",
  },
  {
    date: "2024-09-14", opponent: "Brian Ortega", method: "decision",
    tier: "top-five", rounds: [3, 0], credit: 1, peak: 9.2,
    note: "No. 3 and twice a title challenger. Lopes swept all three cards.",
  },
  {
    date: "2025-04-12", opponent: "Alexander Volkanovski", method: "decision",
    tier: "champion-level", rounds: [1, 4], loss: true, title: "vacant-undisputed",
  },
  {
    date: "2025-09-13", opponent: "Jean Silva", method: "ko-tko",
    tier: "top-ten", rounds: [2, 0], credit: 0.85,
    note: "Stopped the tenth-ranked featherweight in the second round.",
  },
  {
    date: "2026-01-31", opponent: "Alexander Volkanovski", method: "decision",
    tier: "champion-level", rounds: [1, 4], loss: true, title: "normal",
  },
  {
    date: "2026-06-14", opponent: "Steve Garcia", method: "ko-tko",
    tier: "top-ten", rounds: [1, 1], credit: 0.85,
    note: "No. 9. Lost the opening round on every card before the knockout.",
  },
  {
    date: "2026-12-12", opponent: "Charles Oliveira", method: "ko-tko", division: "Lightweight",
    tier: "top-five", rounds: [1, 0], credit: 1, peak: 9.1,
    note: "No. 3 lightweight and former champion. The BMF belt carries no divisional credit.",
  },
];

function reference({ date, opponent }: Bout) {
  return { date, opponent, fightId: date + "-" + opponent.toLowerCase().replaceAll(" ", "-") };
}

const fights = bouts.map((bout): Fight => ({
  id: reference(bout).fightId,
  date: bout.date,
  opponent: bout.opponent,
  division: bout.division ?? featherweight,
  officialResult: bout.loss ? "loss" : "win",
  scoringDisposition: bout.loss ? "count-loss" : "count-win",
  methodCategory: bout.method,
  qualityTier: bout.tier,
  championshipType: bout.title ?? "none",
  championshipEligible: true,
  championshipOpponentStrength: null,
  championshipManualCredit: bout.title ? 0 : null,
  rounds: { status: "audited", won: bout.rounds[0], lost: bout.rounds[1], drawn: 0 },
  lossClassification: {
    competitive: true,
    divisionContext: bout.division ? "upward" : "home",
    overrideRule: null,
  },
}));

export const diegoLopesRankingInput = {
  fighter,
  board: "men",
  facts: {
    identity: { primaryDivision: featherweight, secondaryDivisions: ["Lightweight", "Catchweight"] },
    primeWindow: { startFightId: "2024-04-13-sodiq-yusuff", endFightId: null, open: true },
    gapCapMonths: 18,
    fights,
  },
  era: {
    window: { start: primeStart, end: null },
    statusMultiplier: 1.03,
    divisionMultiplier: 1.04,
  },
  judgments: {
    championship: { fighter, benchmarkCredit: 14.54, inputs: [] },
    opponentQuality: {
      fighter, benchmarkCredit: 14.54, fighterAdjustment: 0,
      inputs: bouts.flatMap((bout) => bout.loss ? [] : [{
        fighter, ...reference(bout), division: bout.division ?? featherweight,
        finalCredit: bout.credit, reviewStatus: "audited", note: bout.note,
        judgmentSource: "octagon-hq-v2-diego-lopes-20261214",
        judgmentStatus: "research-verified",
        provenance: "UFC fight cards, official results and judges' scorecards",
      }]),
    },
    apex: {
      fighter,
      performances: bouts.flatMap((bout) => bout.peak === undefined ? [] : [
        { ...reference(bout), rating: bout.peak },
      ]),
      components: { twoPerformanceStrength: 1.83, proof: 0.8, bestFighterClaim: 0.25, aura: 0.65 },
      notes: "The Ortega shutout shows sustained control. The Oliveira knockout shows explosive power up a division. Two losses to Volkanovski limit the claim to divisional supremacy.",
    },
  },
  eraDepth: { fighter, depthIndex: 0.9945, approvedAdjustment: null },
  presentation: {
    slug: "diego-lopes",
    primaryDivision: featherweight,
    secondaryDivision: "Lightweight",
    divisionLabel: "FW / LW",
    resumeTag: "BMF winner • 8-3 UFC • 6 finishes",
    oneLiner: "Lopes combines sharp boxing, opportunistic submissions and relentless aggression, rising quickly through featherweight before proving his explosive finishing power could carry into the lightweight division.",
    whyRankedHere: "Six of his eight UFC wins came by finish, including Sodiq Yusuff, Jean Silva and Steve Garcia. Lopes swept Brian Ortega on the cards before moving up to lightweight and knocking out Charles Oliveira to claim the BMF belt.",
    whyNotHigher: "Two five-round defeats to Alexander Volkanovski left Lopes without a divisional championship or successful title defense. His elite run remains relatively short, and he needs more victories against top contenders and sustained success at championship level to climb.",
    finalTakeaway: "Six finishes in eight wins show how quickly Lopes can change a fight. Volkanovski twice kept the featherweight title beyond his reach.",
    keyJudgmentCalls: [
      "The open prime starts with the win over ranked featherweight Sodiq Yusuff at UFC 300.",
      "Dan Ige took the catchweight fight on hours of notice, reducing the credit for that win.",
      "The BMF win earns credit for beating Oliveira and leaves divisional championship wins at zero.",
    ],
    photoUrl: "assets/fighters/diego-lopes-spotlight.webp",
    thumbUrl: "assets/fighters/diego-lopes-thumb.webp",
    watchUrl: "https://youtube.com/shorts/_ifTsrtDYxA?si=OvlZpKEn_lHGmzmK",
    watchLabel: "Watch Moment",
    signatureFightUrl: "https://youtu.be/0FlMvfWELZ8?si=9VdI8hx1btujIFlz",
    signatureFightLabel: "Signature Fight: Diego Lopes vs. Charles Oliveira",
  },
} satisfies RankingInputFighter;
