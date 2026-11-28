// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  PLAY_LANDING_FOOTBALL_GAME_ORDER,
  PLAY_LANDING_UFC_GAME_ORDER,
  PlayLandingGameLibrary,
  PlayLandingHeader,
  playLandingDestination,
  playLandingGameIds,
} from "./PlayLandingPresentation";
import { playGameDefinition } from "./playRegistry";

describe("Play landing presentation", () => {
  it("locks the public Casual libraries to the approved game order", () => {
    expect(PLAY_LANDING_FOOTBALL_GAME_ORDER).toEqual([
      "gm-football",
      "wheel-football",
      "draft-room",
      "find-leader",
      "who-am-i",
      "higher-lower",
      "wavelength",
      "hit-the-number",
      "average-fan",
      "sports-feud",
      "millionaire",
      "bar-trivia",
    ]);
    expect(PLAY_LANDING_UFC_GAME_ORDER).toEqual([
      "wheel-ufc",
      "auction",
      "find-leader",
      "who-am-i",
      "higher-lower",
      "wavelength",
      "hit-the-number",
      "average-fan",
      "sports-feud",
      "millionaire",
      "bar-trivia",
      "blind-resume",
    ]);
    expect(playLandingGameIds("football")).toEqual(PLAY_LANDING_FOOTBALL_GAME_ORDER);
    expect(playLandingGameIds("ufc")).toEqual(PLAY_LANDING_UFC_GAME_ORDER);
  });

  it("shows public Who Am I in both sports without reviving retired 20 Questions or preview treatment", () => {
    const navigate = vi.fn();
    const { rerender } = render(<PlayLandingGameLibrary sport="ufc" onNavigate={navigate} />);
    expect(screen.queryByRole("button", { name: /20 questions/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /who am i/i })).toBeInTheDocument();
    expect(screen.queryByText("OWNER PREVIEW")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /who am i/i }));
    expect(navigate).toHaveBeenCalledWith("/play/who-am-i");

    rerender(<PlayLandingGameLibrary sport="football" onNavigate={navigate} />);
    expect(screen.queryByRole("button", { name: /20 questions/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /who am i/i })).toBeInTheDocument();
    expect(screen.queryByText("OWNER PREVIEW")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /who am i/i }));
    expect(navigate).toHaveBeenCalledWith("/football/who-am-i");
  });

  it("keeps Average Fan out of Casual Play libraries now that it is Daily-only", () => {
    const { rerender } = render(<PlayLandingGameLibrary sport="ufc" onNavigate={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /average fan/i })).toBeInTheDocument();

    rerender(<PlayLandingGameLibrary sport="football" onNavigate={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /average fan/i })).toBeInTheDocument();
  });

  it("opens Millionaire while keeping Build a QB owner previews out", () => {
    const navigate = vi.fn();
    const { rerender } = render(<PlayLandingGameLibrary sport="ufc" onNavigate={navigate} />);
    expect(screen.queryByRole("button", { name: /millionaire/i })).toBeInTheDocument();

    rerender(<PlayLandingGameLibrary sport="football" onNavigate={navigate} />);
    expect(screen.queryByRole("button", { name: /millionaire/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /next week.*nfl build a qb/i })).not.toBeInTheDocument();
  });

  it("shows only the approved Football Casual games in the approved order", () => {
    const navigate = vi.fn();
    render(<PlayLandingGameLibrary sport="football" onNavigate={navigate} />);
    const library = screen.getByRole("region", { name: /pick a game/i });
    const cards = within(library).getAllByRole("button");
    expect(cards).toHaveLength(12);
    expect(cards.at(0)).toHaveTextContent("The GM");
    expect(cards.at(1)).toHaveTextContent("Wheel of Football");
    expect(cards.at(2)).toHaveTextContent("Draft Room");
    expect(cards.at(3)).toHaveTextContent("Find the Leader");
    expect(cards.at(4)).toHaveTextContent("Who Am I?");
    expect(cards.at(5)).toHaveTextContent("Higher or Lower");
    expect(screen.queryByRole("button", { name: /wavelength/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /hit the number/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /blind resume/i })).not.toBeInTheDocument();
  });

  it("keeps Daily-only games out of normal Football Play while Draft Room is public", () => {
    const navigate = vi.fn();
    render(<PlayLandingGameLibrary sport="football" onNavigate={navigate} />);
    expect(screen.queryByRole("button", { name: /blind rank 5/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /keep 4, cut 4/i })).not.toBeInTheDocument();
    expect(screen.queryByText("TEMP CASUAL")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /blind resume/i })).not.toBeInTheDocument();

    const wheel = screen.getByRole("button", { name: /wheel of football/i });
    expect(wheel).toBeInTheDocument();
    expect(within(wheel).getByText("CHALLENGE")).toBeInTheDocument();
    fireEvent.click(wheel);
    expect(navigate).toHaveBeenCalledWith("/football/wheel");

    const higherLower = screen.getByRole("button", { name: /higher or lower/i });
    expect(higherLower).toBeInTheDocument();
    expect(within(higherLower).getByText("CHALLENGE")).toBeInTheDocument();
    fireEvent.click(higherLower);
    expect(navigate).toHaveBeenCalledWith("/football/higher-lower");

    const draftRoom = screen.getByRole("button", { name: /draft room/i });
    expect(draftRoom).toBeInTheDocument();
    expect(screen.queryByText("OWNER PREVIEW")).not.toBeInTheDocument();
    expect(screen.queryByText("STRATEGY")).not.toBeInTheDocument();
    expect(within(draftRoom).getByText("PLAY NOW")).toBeInTheDocument();
    fireEvent.click(draftRoom);
    expect(navigate).toHaveBeenCalledWith("/football/draft-room");
  });

  it("shows only the approved UFC Casual games in the approved order", () => {
    const navigate = vi.fn();
    render(<PlayLandingGameLibrary sport="ufc" onNavigate={navigate} />);
    const library = screen.getByRole("region", { name: /pick a game/i });
    const cards = within(library).getAllByRole("button");
    expect(cards).toHaveLength(12);
    expect(cards.at(0)).toHaveTextContent("Wheel of UFC");
    expect(cards.at(1)).toHaveTextContent("Auction");
    expect(cards.at(2)).toHaveTextContent("Find the Leader");
    expect(cards.at(3)).toHaveTextContent("Who Am I?");
    expect(cards.at(4)).toHaveTextContent("Higher or Lower");
    fireEvent.click(cards.at(4)!);
    expect(navigate).toHaveBeenCalledWith("/play/higher-lower");
    expect(screen.queryByRole("button", { name: /wavelength/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /blind resume/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /hit the number/i })).toBeInTheDocument();
  });

  it("opens UFC Find the Leader replayable while preserving its canonical route owner", () => {
    expect(playGameDefinition("find-leader", "ufc").route).toBe("/play/find-leader");
    expect(playLandingDestination("ufc", "find-leader")).toBe("/play/find-leader?mode=replayable");
    const navigate = vi.fn();
    render(<PlayLandingGameLibrary sport="ufc" onNavigate={navigate} />);
    const library = screen.getByRole("region", { name: /pick a game/i });
    fireEvent.click(within(library).getByRole("button", { name: /find the leader/i }));
    expect(navigate).toHaveBeenCalledWith("/play/find-leader?mode=replayable");
  });

  it("routes public Who Am I through its canonical sport routes", () => {
    expect(playGameDefinition("20-questions", "ufc").availability).toBe("retired");
    expect(playGameDefinition("20-questions", "football").availability).toBe("retired");
    expect(playGameDefinition("who-am-i", "ufc").route).toBe("/play/who-am-i");
    expect(playGameDefinition("who-am-i", "football").route).toBe("/football/who-am-i");
    const navigate = vi.fn();
    render(<PlayLandingGameLibrary sport="ufc" onNavigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /who am i/i }));
    expect(navigate).toHaveBeenCalledWith("/play/who-am-i");
  });

  it("uses the compact shared header without repeating sport context", () => {
    const { rerender } = render(<PlayLandingHeader sport="ufc" />);
    expect(screen.getByRole("heading", { name: "Play" })).toBeInTheDocument();
    expect(screen.getByText("Daily games.")).toBeInTheDocument();
    expect(screen.queryByText("UFC · PLAY")).not.toBeInTheDocument();
    rerender(<PlayLandingHeader sport="football" />);
    expect(screen.getByText("Daily games.")).toBeInTheDocument();
    expect(screen.queryByText("FOOTBALL · PLAY")).not.toBeInTheDocument();
  });
});
