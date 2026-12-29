import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { needsLegacyFootballSpotlightPhotos, usePublishedFootballWeek, type PublishedFootballSport } from "./footballWeeklyPublication";
import { useFootballHomeSpotlightPhotos, type HomeFeatureMediaRepository } from "./homeFeatureMedia";
import { FOOTBALL_PLAYER_SPOTLIGHT_PAIRS } from "./footballPlayerSpotlightSchedule";

const { rpc, client } = vi.hoisted(() => {
  const rpc = vi.fn();
  return { rpc, client: { rpc } };
});
vi.mock("../../lib/supabase", () => ({ getSupabaseClient: () => client }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  rpc.mockReset();
  vi.useRealTimers();
});

const empty = { cfb: null, nfl: null };
const flush = async () => { await act(async () => {}); };

describe("public Football editorial request budget", () => {
  it("does not fetch legacy Football photos for a non-Football Home view", async () => {
    const repository: HomeFeatureMediaRepository = {
      loadFootballSpotlight: vi.fn(async () => null),
      saveFootballSpotlightPhoto: vi.fn(),
    };
    const hook = renderHook(({ enabled }) => useFootballHomeSpotlightPhotos(repository, enabled),
      { initialProps: { enabled: false } });
    await flush();
    expect(repository.loadFootballSpotlight).not.toHaveBeenCalled();
    hook.rerender({ enabled: true });
    await flush();
    expect(repository.loadFootballSpotlight).toHaveBeenCalledTimes(FOOTBALL_PLAYER_SPOTLIGHT_PAIRS.length * 2);
    hook.rerender({ enabled: false });
    await flush();
    expect(repository.loadFootballSpotlight).toHaveBeenCalledTimes(FOOTBALL_PLAYER_SPOTLIGHT_PAIRS.length * 2);
    hook.rerender({ enabled: true });
    await flush();
    expect(repository.loadFootballSpotlight).toHaveBeenCalledTimes(FOOTBALL_PLAYER_SPOTLIGHT_PAIRS.length * 2);
  });

  it("only enables legacy media after canonical publication resolves with missing content", () => {
    const sport = {} as PublishedFootballSport;
    expect(needsLegacyFootballSpotlightPhotos(undefined)).toBe(false);
    expect(needsLegacyFootballSpotlightPhotos(null)).toBe(true);
    expect(needsLegacyFootballSpotlightPhotos({ cfb: null, nfl: sport })).toBe(true);
    expect(needsLegacyFootballSpotlightPhotos({ cfb: sport, nfl: null })).toBe(true);
    expect(needsLegacyFootballSpotlightPhotos({ cfb: sport, nfl: sport })).toBe(false);
  });

  it("keeps publication disabled on hidden sports and on a child with an external owner", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    rpc.mockResolvedValue({ data: empty, error: null });
    const hook = renderHook(({ enabled }) => usePublishedFootballWeek(enabled), {
      initialProps: { enabled: false },
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(45_000); });
    expect(rpc).not.toHaveBeenCalled();
    hook.rerender({ enabled: true });
    await flush();
    expect(rpc).toHaveBeenCalledTimes(1);
    hook.rerender({ enabled: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(45_000); });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("shares concurrent public reads without retaining a completed response", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    rpc.mockResolvedValue({ data: empty, error: null });
    const a = renderHook(() => usePublishedFootballWeek());
    const b = renderHook(() => usePublishedFootballWeek());
    await flush();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(a.result.current).toEqual(empty);
    expect(b.result.current).toEqual(empty);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenLastCalledWith("get_live_football_weekly_editorial");
    a.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(rpc).toHaveBeenCalledTimes(3);
    b.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(rpc).toHaveBeenCalledTimes(3);
    const c = renderHook(() => usePublishedFootballWeek());
    await flush();
    expect(rpc).toHaveBeenCalledTimes(4);
    expect(c.result.current).toEqual(empty);
  });

  it("skips hidden polling and refreshes on foreground without changing visible cadence", async () => {
    vi.useFakeTimers();
    let hidden = true;
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => hidden ? "hidden" : "visible");
    rpc.mockResolvedValue({ data: empty, error: null });
    const hook = renderHook(() => usePublishedFootballWeek());
    await act(async () => { await vi.advanceTimersByTimeAsync(45_000); });
    expect(rpc).not.toHaveBeenCalled();
    hidden = false;
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toEqual(empty);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(rpc).toHaveBeenCalledTimes(2);
    hidden = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(45_000); });
    expect(rpc).toHaveBeenCalledTimes(2);
    hook.unmount();
    hidden = false;
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("does not overlap slow requests and retries after failure", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    let reject!: (reason: Error) => void;
    rpc.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    rpc.mockResolvedValue({ data: empty, error: null });
    const hook = renderHook(() => usePublishedFootballWeek());
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(rpc).toHaveBeenCalledTimes(1);
    await act(async () => { reject(new Error("temporary connection failure")); });
    expect(hook.result.current).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(hook.result.current).toEqual(empty);
  });
});
