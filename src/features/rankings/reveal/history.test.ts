import { describe, expect, it } from "vitest";
import { compareBoards, highlights, type Placement } from "./history";
import baseline from "../../../../scripts/ufc-ranking-baseline.json";

const [prior, card, debut] = baseline.map(snapshot => snapshot.fighters as Placement[]);

describe("published HQ rankings", () => {
  it("reproduces the UFC 335 reconciliation and the separate debut without treating displacement as a score change", () => {
    const first = compareBoards(prior, card, "UFC 335");
    const second = compareBoards(card, debut, "UFC 335");
    const changes = [...first, ...second];
    const find = (slug: string) => changes.find(row => row.slug === slug);
    expect(find("alex-pereira")).toMatchObject({ movement: 2, rank: 14, scoreChanged: true,
      passed: ["israel-adesanya", "daniel-cormier"], milestones: ["Overtake"] });
    expect(find("daniel-cormier")).toMatchObject({ scoreChanged: false, movement: -1, passedBy: ["alex-pereira"] });
    expect(find("charles-oliveira")).toMatchObject({ previous: { rank: 18, ovr: 91 }, rank: 19, ovr: 90 });
    expect(find("kayla-harrison")?.milestones).toContain("Top 10");
    expect(find("ciryl-gane")?.milestones).toContain("Major climb");
    expect(find("diego-lopes")).toMatchObject({ previous: null, rank: 66, ovr: 85 });
    expect(find("dan-henderson")?.passedBy).toEqual(["diego-lopes"]);
    expect(highlights({ id: "proof", event: "UFC 335", changes })[0].slug).toBe("diego-lopes");
    expect(compareBoards(debut, debut, "Replay")).toEqual([]);
  });

  it("identifies every crossed threshold on the correct board", () => {
    const previous = { ...prior[0], rank: 11 };
    const next = { ...previous, rank: 1 };
    const [move] = compareBoards([previous], [next], "Review");
    expect(move.milestones).toEqual(["New No. 1", "Top 5", "Top 10", "Major climb"]);
  });
});
