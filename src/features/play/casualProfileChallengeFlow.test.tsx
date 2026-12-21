import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPlayChallenge } from "../challenges/challengeModel";
import { casualChallengeVersion, useCasualProfileChallenge } from "./casualProfileChallenge";

const provider = vi.hoisted(() => ({
  activeProfile: { id: "recipient" }, loading: false, getChallenge: vi.fn(), markOpened: vi.fn(),
  submitResult: vi.fn(), beginChallenge: vi.fn(),
}));
vi.mock("../challenges/ChallengeProvider", () => ({ useOptionalPlayChallenges: () => provider }));
function wrapper(route: string) {
  return ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>;
}
describe("Casual exact profile challenge flow", () => {
  beforeEach(() => { vi.clearAllMocks(); provider.getChallenge.mockReturnValue(null); provider.beginChallenge.mockResolvedValue("CHOOSE A PROFILE"); });
  it("sends the exact CFB questions and double round to the existing member picker", async () => {
    const { result } = renderHook(() => useCasualProfileChallenge("bar-trivia", "football", true), { wrapper: wrapper("/football/bar-trivia") });
    const setup = { run: [{ id: "original" }], doubleRound: "round3" };
    await act(async () => { await result.current.send("cfb", "Bar Trivia", setup, { score: 77 }); });
    expect(provider.beginChallenge).toHaveBeenCalledWith(expect.objectContaining({
      gameId: "bar-trivia", gameVersion: "football-bar-trivia-casual-profile-v1",
      setup: { ...setup, league: "cfb" }, creatorResult: { score: 77 }, externalShare: false,
    }));
  });
  it("restores the recipient snapshot and submits the result once", () => {
    const row = createPlayChallenge({ code: "ABC123", gameId: "bar-trivia", gameVersion: casualChallengeVersion("football", "bar-trivia"), gameTitle: "CFB Bar Trivia", summary: "", creatorId: "sender", recipientId: "recipient", playUrl: "/football/bar-trivia", setup: { league: "cfb", run: [{ id: "original" }], doubleRound: "round3" }, creatorResult: { score: 77 } });
    provider.getChallenge.mockReturnValue(row);
    const { result } = renderHook(() => useCasualProfileChallenge("bar-trivia", "football", true), { wrapper: wrapper("/football/bar-trivia?match=ABC123") });
    expect(result.current.setup).toEqual(row.setup); expect(result.current.canSend).toBe(false);
    expect(provider.markOpened).toHaveBeenCalledWith("ABC123");
    act(() => { result.current.submit({ score: 91 }); result.current.submit({ score: 91 }); });
    expect(provider.submitResult).toHaveBeenCalledTimes(1); expect(provider.submitResult).toHaveBeenCalledWith("ABC123", { score: 91 });
  });
  it("never opens a UFC invitation on the NBA route or in official preview mode", () => {
    const row = createPlayChallenge({ code: "ABC123", gameId: "millionaire", gameVersion: casualChallengeVersion("ufc", "millionaire"), gameTitle: "UFC Millionaire", summary: "", creatorId: "sender", recipientId: "recipient", playUrl: "/play/millionaire", setup: { league: "ufc" }, creatorResult: { score: 77 } });
    provider.getChallenge.mockReturnValue(row);
    const wrongSport = renderHook(() => useCasualProfileChallenge("millionaire", "nba", true), { wrapper: wrapper("/nba/millionaire?match=ABC123") });
    expect(wrongSport.result.current.setup).toBeNull();
    const preview = renderHook(() => useCasualProfileChallenge("millionaire", "ufc", false), { wrapper: wrapper("/play/millionaire?mode=daily&match=ABC123") });
    expect(preview.result.current.canSend).toBe(false); expect(preview.result.current.setup).toBeNull();
    expect(provider.markOpened).not.toHaveBeenCalled();
  });
});
