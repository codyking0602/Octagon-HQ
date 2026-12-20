import { existsSync } from "node:fs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { awards, finalBoard, outlook, review, reviewStats, timeline } from "./skcs2026Review";
import { Skcs2026Reveal, skcsChapterDurations } from "./Skcs2026ReviewPage";
import { skcs2026Released, skcs2026ReviewPath } from "./skcsReviewRelease";

describe("SKCS 2026 annual review", () => {
  it("derives totals from calendar-year bout evidence and preserves the historic board", () => {
    expect(reviewStats()).toMatchObject(review.totals);
    expect(reviewStats()).toMatchObject({ wins: 24, losses: 3, finishes: 19, winRate: "88.9%", finishRate: "79.2%" });
    expect(timeline).toHaveLength(12);
    expect(finalBoard).toHaveLength(11);
    expect(finalBoard.find(f => f.id === "gable-steveson")).toMatchObject({ rank: 10, entry: 1, movement: -9 });
    expect(finalBoard.find(f => f.id === "damian-pinas")).toMatchObject({ rank: 4, entry: 7, movement: 3 });
    expect(finalBoard.every(f => f.photo.endsWith("-spotlight.webp") && existsSync("public" + f.photo))).toBe(true);
    expect(existsSync("public/assets/fighters/raoni-barcelos-spotlight.webp")).toBe(true);
  });
  it("retains five owner-approved distinct recipients and a separate outlook", () => {
    expect(awards.map(a => a.fighterId)).toEqual(["quillan-salkilld","damian-pinas","gable-steveson","abdul-rakhman-yakhyaev","raul-rosas-jr"]);
    expect(new Set(awards.map(a => a.fighterId)).size).toBe(5);
    expect(outlook).toMatchObject({ fighterId: "alice-pereira", isAward: false });
    expect(skcs2026ReviewPath).toBe("/fighters-to-watch/review/2026");
    expect(skcs2026Released).toBe(true);
    expect(existsSync("public/assets/skcs/2026-year-in-review.jpeg")).toBe(true);
  });
  it("reveals chapters sequentially, retains Shane’s early #3 scouting call, and replays", () => {
    render(<MemoryRouter><Skcs2026Reveal released={false} /></MemoryRouter>);
    expect(screen.getByText(/Preview · data through/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /11 prospects, 24 wins, 3 losses/i })).toHaveAttribute("src", "/assets/skcs/2026-year-in-review.jpeg");
    expect(screen.getByRole("button", { name: "Go to Scouting Call of the Year" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(screen.getByText("24–3")).toBeInTheDocument();
    const next = () => fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    next();
    expect(screen.getByRole("heading", { name: "The year in motion" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Four names. One vision." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "An early call pays off." })).toBeInTheDocument();
    const history = screen.getByText("View all 12 ranking updates").closest("details");
    expect(history).not.toHaveAttribute("open");
    expect(history?.querySelectorAll("li")).toHaveLength(12);
    for (let i = 0; i < 4; i++) next();
    expect(screen.getByRole("heading", { name: "Scouting Call of the Year" })).toBeInTheDocument();
    expect(screen.getByText(/ranked Yakhyaev #3 on his inaugural ranked board on July 30/)).toBeInTheDocument();
    next();
    expect(screen.getByRole("link", { name: /Watch Fight of the Year/ })).toHaveAttribute("href", "https://youtu.be/pRLv9tnvbRA?is=l04QSmMZJsQMMTzM");
    next();
    expect(screen.getByRole("heading", { name: "The 2026 board" })).toBeInTheDocument();
    expect(screen.getByText("Gable Steveson")).toBeInTheDocument();
    next();
    expect(screen.getByRole("heading", { name: "Alice Pereira" })).toBeInTheDocument();
    next();
    expect(screen.getByText("Spot the talent. Follow the rise.")).toBeInTheDocument();
    expect(screen.getByText("THE ANNUAL ARCHIVE · VOL. 01")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return to the board" })).toHaveAttribute("href", "/fighters-to-watch");
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    expect(screen.getByRole("heading", { name: "2026 Year in Review" })).toBeInTheDocument();
  });
  it("shares a permanent annual review link through native sharing and pauses the film", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share });
    const view = render(<MemoryRouter><Skcs2026Reveal /></MemoryRouter>);
    try {
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Share review" })); });
      expect(share).toHaveBeenCalledOnce();
      expect(share.mock.calls[0][0].url).toContain("/fighters-to-watch/review/2026?share=");
      expect(screen.getByRole("button", { name: "Resume" })).toBeEnabled();
    } finally { view.unmount(); vi.unstubAllGlobals(); }
  });
  it("automatically advances and lets the viewer pause or go back", () => {
    vi.useFakeTimers();
    try {
      const view = render(<MemoryRouter><Skcs2026Reveal /></MemoryRouter>);
      expect(screen.getByRole("dialog")).toHaveAttribute("open");
      act(() => vi.advanceTimersByTime(skcsChapterDurations[0] + 200));
      expect(screen.getByRole("heading", { name: "By the numbers" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Pause" }));
      act(() => vi.advanceTimersByTime(skcsChapterDurations[1] + 200));
      expect(screen.getByRole("heading", { name: "By the numbers" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Back/ }));
      expect(screen.getByRole("heading", { name: "2026 Year in Review" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Share review" })).toBeInTheDocument();
      view.unmount();
    } finally { vi.useRealTimers(); }
  });
});
