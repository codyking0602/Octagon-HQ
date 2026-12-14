import { afterEach, describe, expect, it, vi } from "vitest";
import { signedCrownsImages, type CrownsData } from "./crownsData";

const sign = vi.hoisted(() => vi.fn());
vi.mock("../../lib/supabase", () => ({
  getSupabaseClient: () => ({storage: {from: () => ({createSignedUrls: sign})}}),
}));
function catalog(count: number) {
  return {cards: Array.from({length: count}, (_,i) => ({front_path: "f"+i, back_path: "b"+i})), variants: []} as unknown as CrownsData;
}
const signed = (paths: string[]) => ({data: paths.map(path => ({path, signedUrl:"url-"+path})).reverse()});
afterEach(() => { sign.mockReset(); vi.useRealTimers(); });

describe("CROWNS artwork loading", () => {
  it("prioritizes visible authorized paths, then fronts, and maps reordered results by path", async () => {
    sign.mockImplementation(signed);
    const urls = await signedCrownsImages(catalog(75), {priority: () => ["b72","f68","unrelated"]});
    const first = sign.mock.calls[0]![0];
    expect(first.slice(0,4)).toEqual(["b72","f68","f0","f1"]);
    expect(first).toHaveLength(48);
    expect(urls.b72).toBe("url-b72");
    expect(Object.keys(urls)).toHaveLength(150);
    expect(urls.unrelated).toBeUndefined();
  });
  it("publishes good links immediately, retries missing paths only and keeps partial results", async () => {
    vi.useFakeTimers();
    const batch = vi.fn();
    sign.mockResolvedValueOnce(signed(["f0"])).mockRejectedValueOnce(new Error("offline"));
    const result = signedCrownsImages(catalog(1), {onBatch:batch});
    await vi.advanceTimersByTimeAsync(1);
    expect(batch).toHaveBeenCalledWith({f0:"url-f0"},[]);
    await vi.advanceTimersByTimeAsync(400);
    expect(sign.mock.calls[1]![0]).toEqual(["b0"]);
    expect(await result).toEqual({f0:"url-f0"});
    expect(batch).toHaveBeenLastCalledWith({},["b0"]);
  });
  it("recovers from a stalled request and ignores responses after unmount", async () => {
    vi.useFakeTimers();
    sign.mockReturnValueOnce(new Promise(() => {})).mockImplementation(signed);
    const result = signedCrownsImages(catalog(1));
    await vi.advanceTimersByTimeAsync(6500);
    expect(await result).toEqual({f0:"url-f0",b0:"url-b0"});
    const controller = new AbortController();
    const batch = vi.fn();
    const stale = signedCrownsImages(catalog(1), {onBatch:batch, signal:controller.signal});
    controller.abort();
    await stale;
    expect(batch).not.toHaveBeenCalled();
  });
});
