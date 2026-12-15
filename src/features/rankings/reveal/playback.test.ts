import { expect, it, vi } from "vitest";
import { record, seen } from "./repository";
import { portraits } from "./portraits";
import type { Movement } from "./history";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/supabase", () => ({ getSupabaseClient: () => ({ rpc }) }));

it("isolates guests, editions and members, and preserves completion on replay", async () => {
  expect(await record("one", "start")).toBe(true);
  expect(await record("one", "start")).toBe(false);
  await record("one", "completed");
  await record("one", "skipped");
  expect(localStorage.getItem("hq:rankings:guest:one")).toBe("completed");
  expect(seen("two")).toBe(false);
  expect(seen("one", "member")).toBe(false);
  rpc.mockResolvedValueOnce({ data: false }).mockRejectedValueOnce(new Error("offline"));
  expect(await record("one", "start", "member")).toBe(false);
  expect(await record("two", "start", "member")).toBe(false);
  expect(seen("two", "member")).toBe(false);
  rpc.mockResolvedValueOnce({ data: true });
  expect(await record("two", "start", "member")).toBe(true);
  expect(rpc).toHaveBeenCalledWith("record_ufc_reveal", { p_edition: "two", p_action: "start" });
});

it("waits for decode and leaves failed portraits out of playback", async () => {
  const decode = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("missing"));
  vi.stubGlobal("Image", class { decode = decode; naturalWidth = 320; });
  try {
    const ready = await portraits([{ slug: "diego-lopes" }, { slug: "kayla-harrison" }] as Movement[]);
    expect([...ready.keys()]).toEqual(["diego-lopes"]);
    expect(decode).toHaveBeenCalledTimes(2);
  } finally { vi.unstubAllGlobals(); }
});

it("uses dedicated local cutouts for ranked fighters and all SKCS portraits, never a different role", async () => {
  const decode = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("Image", class { src = ""; decode = decode; naturalWidth = 626; });
  try {
    const ready = await portraits([{ slug: "bilal-hasan" }, { slug: "diego-lopes" }, { slug: "jon-jones" }, { slug: "georges-st-pierre" }]);
    expect([...ready.keys()].sort()).toEqual(["bilal-hasan", "diego-lopes", "jon-jones"]);
    for (const [slug, image] of ready) expect(image.src).toBe("/assets/fighters/" + slug + "-spotlight.webp");
    expect(decode).toHaveBeenCalledTimes(3);
  } finally { vi.unstubAllGlobals(); }
});
