import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { getFighter } from "../rankingModel";
import { compareBoards, headline, type Placement } from "./history";
import { FighterRankingHistory, LatestMovement, RankChange } from "./RankingMovement";
import { useRankingHistory } from "./repository";
import { fighterName } from "./portraits";
import baseline from "../../../../scripts/ufc-ranking-baseline.json";

vi.mock("./repository", () => ({ useRankingHistory: vi.fn() }));
const [start, results, debut] = baseline.map(snapshot => snapshot.fighters as Placement[]);
const edition = {
  id: "ufc-335", event: "UFC 335",
  changes: [...compareBoards(start, results, "UFC 335"), ...compareBoards(results, debut, "UFC 335")],
};
const move = (slug: string) => edition.changes.find(row => row.slug === slug)!;

it("links to the exact edition and derives different kinds of headline from its board", () => {
  render(<MemoryRouter><LatestMovement edition={edition} /></MemoryRouter>);
  expect(screen.getByRole("link", { name: /Replay Rankings Reveal/ })).toHaveAttribute("href", "/?rankings-reveal=ufc-335");
  expect(screen.getByText("Diego Lopes debuts at No. 66")).toBeVisible();
  expect(headline(move("ciryl-gane"), fighterName)).toContain("climbs 10");
  expect(headline(move("alex-pereira"), fighterName)).toContain("passes Israel Adesanya");
  expect(headline(move("kayla-harrison"), fighterName)).toContain("Top 10");
});

it("keeps direction and previous rank available without relying on color", () => {
  render(<><RankChange change={move("diego-lopes")} /><RankChange change={move("alex-pereira")} />
    <RankChange change={move("charles-oliveira")} /></>);
  expect(screen.getByText("NEW")).toBeVisible();
  expect(screen.getByText("▲2")).toHaveAttribute("title", "#16 → #14");
  expect(screen.getByText("▼1")).toHaveAttribute("title", "#18 → #19");
});

it("separates displacement from scoring and never extrapolates a debut trajectory", () => {
  vi.mocked(useRankingHistory).mockReturnValue([edition]);
  const view = render(<FighterRankingHistory fighter={getFighter("daniel-cormier")!} />);
  expect(screen.getByText("Passed by Alex Pereira")).toBeVisible();
  expect(screen.getByText("HQ score unchanged")).toBeVisible();
  expect(screen.getByRole("img")).toHaveAccessibleName(/#15, #16/);
  view.rerender(<FighterRankingHistory fighter={getFighter("diego-lopes")!} />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText("Debut at #66")).toBeVisible();
});
