import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getSupabaseClient } from "../../lib/supabase";
import { usePublishedFootballWeek } from "./footballWeeklyPublication";
import { useFootballHomeSpotlightPhotos, type HomeFeatureMediaRepository } from "./homeFeatureMedia";
import { FOOTBALL_PLAYER_SPOTLIGHT_PAIRS } from "./footballPlayerSpotlightSchedule";

vi.mock("../../lib/supabase", () => ({ getSupabaseClient: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Probe({ name }: { name: string }) {
  const value = usePublishedFootballWeek();
  return <div data-testid={name}>{value === undefined ? "loading" : value === null ? "unavailable" : "ready"}</div>;
}

function setClient(rpc: ReturnType<typeof vi.fn>) {
  vi.mocked(getSupabaseClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getSupabaseClient>);
}

describe("public Football editorial request efficiency", () => {
  it("shares one request and timer, pauses hidden tabs, resumes immediately, and stops after the final consumer", async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const rpc = vi.fn(async () => ({ data: { cfb: null, nfl: null }, error: null }));
    setClient(rpc);
    const view = render(<><Probe key="one" name="one" /><Probe key="two" name="two" /></>);
    await act(async () => {});
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("one")).toHaveTextContent("ready");
    expect(screen.getByTestId("two")).toHaveTextContent("ready");
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(rpc).toHaveBeenCalledTimes(2);
    visibility.mockReturnValue("hidden");
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await vi.advanceTimersByTimeAsync(60_000); });
    expect(rpc).toHaveBeenCalledTimes(2);
    visibility.mockReturnValue("visible");
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(rpc).toHaveBeenCalledTimes(3);
    view.rerender(<Probe key="two" name="two" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(rpc).toHaveBeenCalledTimes(4);
    view.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(rpc).toHaveBeenCalledTimes(4);
  });

  it("does not overlap slow reads and retries errors without replacing the last valid response", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    type Reply = { data: { cfb: null; nfl: null } | null; error: Error | null };
    let resolve!: (reply: Reply) => void;
    const rpc = vi.fn<() => Promise<Reply>>()
      .mockImplementationOnce(() => new Promise(r => { resolve = r; }))
      .mockResolvedValueOnce({ data: null, error: new Error("offline") })
      .mockResolvedValue({ data: { cfb: null, nfl: null }, error: null });
    setClient(rpc);
    render(<Probe name="one" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(45_000); });
    expect(rpc).toHaveBeenCalledTimes(1);
    await act(async () => { resolve({ data: { cfb: null, nfl: null }, error: null }); });
    expect(screen.getByTestId("one")).toHaveTextContent("ready");
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(screen.getByTestId("one")).toHaveTextContent("ready");
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it("does not load legacy Football Spotlight media for other Home sport views", async () => {
    const loadFootballSpotlight = vi.fn(async () => null);
    const repository: HomeFeatureMediaRepository = {
      loadFootballSpotlight,
      saveFootballSpotlightPhoto: vi.fn(async () => { throw new Error("not used"); }),
    };
    function Media({ enabled }: { enabled: boolean }) {
      useFootballHomeSpotlightPhotos(repository, enabled);
      return null;
    }
    const view = render(<Media enabled={false} />);
    await act(async () => {});
    expect(loadFootballSpotlight).not.toHaveBeenCalled();
    view.rerender(<Media enabled />);
    await act(async () => {});
    expect(loadFootballSpotlight).toHaveBeenCalledTimes(FOOTBALL_PLAYER_SPOTLIGHT_PAIRS.length * 2);
    view.rerender(<Media enabled={false} />);
    await act(async () => {});
    expect(loadFootballSpotlight).toHaveBeenCalledTimes(FOOTBALL_PLAYER_SPOTLIGHT_PAIRS.length * 2);
    view.rerender(<Media enabled />);
    await act(async () => {});
    expect(loadFootballSpotlight).toHaveBeenCalledTimes(FOOTBALL_PLAYER_SPOTLIGHT_PAIRS.length * 2);
  });
});
