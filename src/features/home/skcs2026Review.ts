import evidence from "../../../docs/skcs/2026-review-evidence.json";

export const review = evidence;
const { fighters, rankSnapshots, approvedAwards } = evidence;

// Deliberately freeze identity artwork with the annual snapshot. Never read
// annual ranks or statistics from the mutable live watchlist.
const portraits: Record<string, string> = {
  "quillan-salkilld": "quillan-salkilld-spotlight.webp",
  "abdul-rakhman-yakhyaev": "abdul-rakhman-yakhyaev-spotlight.webp",
  "raul-rosas-jr": "raul-rosas-jr-spotlight.webp",
  "damian-pinas": "damian-pinas-spotlight.webp",
  "fatima-kline": "fatima-kline-spotlight.webp",
  "daniil-donchenko": "daniil-donchenko-spotlight.webp",
  "bilal-hasan": "bilal-hasan-spotlight.webp",
  "ty-miller": "ty-miller-spotlight.webp",
  "ateba-gautier": "ateba-gautier-spotlight.webp",
  "gable-steveson": "gable-steveson-spotlight.webp",
  "alice-pereira": "alice-pereira-spotlight.webp",
};

export function reviewFighter(id: string) {
  const fighter = fighters.find(item => item.id === id);
  if (!fighter) throw new Error("Missing SKCS archive identity: " + id);
  const wins = fighter.fights.filter(bout => bout.result === "W");
  const losses = fighter.fights.filter(bout => bout.result === "L");
  return {
    ...fighter,
    photo: portraits[id] ? "/assets/fighters/" + portraits[id] : "",
    wins: wins.length,
    losses: losses.length,
    finishes: wins.filter(bout => bout.method === "KO/TKO" || bout.method === "SUB").length,
  };
}

export function reviewStats() {
  const appearances = fighters.flatMap(fighter => fighter.fights);
  const wins = appearances.filter(bout => bout.result === "W");
  const finishes = wins.filter(bout => bout.method === "KO/TKO" || bout.method === "SUB");
  return {
    appearances: appearances.length,
    wins: wins.length,
    losses: appearances.filter(bout => bout.result === "L").length,
    koTkoWins: finishes.filter(bout => bout.method === "KO/TKO").length,
    submissionWins: finishes.filter(bout => bout.method === "SUB").length,
    firstRoundWins: finishes.filter(bout => bout.round === 1).length,
    undefeatedFighters: fighters.filter(f => f.fights.length > 0 && f.fights.every(b => b.result === "W")).length,
    officialRankedFighters: fighters.filter(f => f.officialRankObserved !== null).length,
    winRate: appearances.length ? (100 * wins.length / appearances.length).toFixed(1) + "%" : "—",
    finishRate: wins.length ? (100 * finishes.length / wins.length).toFixed(1) + "%" : "—",
    finishes: finishes.length,
    prospects: fighters.length,
  };
}

export const finalBoard = rankSnapshots[rankSnapshots.length - 1]!.order.map((id, index) => {
  const ranks = rankSnapshots.map(snapshot => snapshot.order.indexOf(id) + 1).filter(rank => rank > 0);
  const entry = ranks[0]!;
  return { ...reviewFighter(id), rank: index + 1, entry, peak: Math.min(...ranks), movement: entry - index - 1 };
});

export const timeline = rankSnapshots.map((snapshot, index) => {
  const previous = rankSnapshots[index - 1]?.order ?? [];
  const additions = snapshot.order.filter(id => !previous.includes(id));
  const moves = snapshot.order.flatMap((id, i) => {
    const old = previous.indexOf(id);
    return old >= 0 && old !== i ? [{ name: reviewFighter(id).name, from: old + 1, to: i + 1 }] : [];
  });
  return { ...snapshot, leader: reviewFighter(snapshot.order[0]!).name,
    additions: additions.map(id => reviewFighter(id).name), moves };
});

const awardCopy: Record<string, { headline: string; body: string; stat: string }> = {
  "quillan-salkilld": { headline: "The standard setter", body: "Three wins, three first-round finishes. Victories over Beneil Dariush and Mateusz Gamrot made Salkilld the clear standard on the 2026 board.", stat: "3–0 · 3 first-round finishes" },
  "damian-pinas": { headline: "Four fights. Four finishes.", body: "Pinas announced himself with four first-round stoppages in his UFC debut year, rising from #7 to #4 on Shane’s board.", stat: "4–0 · #7 → #4" },
  "gable-steveson": { headline: "A year of recalibration", body: "Shane’s inaugural #1 won his UFC debut, then suffered a knockout loss to Sean Sharaf. The Olympic champion fell to #10, with a chance to rebuild ahead.", stat: "#1 → #10 · 1–1" },
  "abdul-rakhman-yakhyaev": { headline: "Shane saw it early.", body: "Shane ranked Yakhyaev #3 on his inaugural ranked board on July 30. His October statement win over Nikita Krylov validated that early conviction. He rose to #2 on Shane’s board by the December review. His eight-second knockout of Julius Walker is another standout moment from his 2026 run.", stat: "July #3 → December #2" },
  "raul-rosas-jr": { headline: "Five rounds. One statement.", body: "Rosas stopped Raoni Barcelos in the fifth round of their September 26 main event, capping a memorable two-win year.", stat: "September 26 · Round 5 TKO" },
};
export const awards = approvedAwards.awards.map(award => ({
  ...award, fighter: reviewFighter(award.fighterId), ...awardCopy[award.fighterId]!,
}));
export const outlook = { ...approvedAwards.closingFeature, fighter: reviewFighter(approvedAwards.closingFeature.fighterId),
  body: "At just 20, Alice Pereira earned two UFC stoppage wins in 2026 and climbed into the official women’s bantamweight rankings. Her youth and finishing upside make her the prospect to follow into 2027." };
