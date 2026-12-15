import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { RankingsReveal } from "./RankingsReveal";
import type { BroadcastEdition } from "./history";

const mocks = vi.hoisted(() => ({
  identity: { profile: { id: "member-a", canControlPicks: false } as { id: string; canControlPicks: boolean } | undefined,
    status: "ready", busy: false, dialogOpen: false },
  history: [] as BroadcastEdition[],
  draft: undefined as { edition: BroadcastEdition; token: string } | undefined,
  seen: vi.fn(), record: vi.fn(), broadcasts: vi.fn(),
}));

vi.mock("../../identity/IdentityProvider", () => ({ useIdentity: () => mocks.identity }));
vi.mock("./repository", () => ({
  useRevealBroadcasts: (enabled: boolean) => { mocks.broadcasts(enabled); return enabled ? mocks.history : undefined; },
  useRevealDraft: (enabled: boolean) => ({ data: enabled ? mocks.draft : undefined }),
  seen: mocks.seen,
  record: mocks.record,
}));
vi.mock("./portraits", () => ({
  fighterName: (slug: string) => slug,
  portraits: async () => new Map(),
}));

const edition = (id: string): BroadcastEdition => ({
  id, event: "UFC 335", changes: [],
  skcs: [{ slug: "damian-pinas", rank: 4, previousRank: 7, event: "UFC 335", reason: "Rank change" }],
});

function open(path = "/") {
  return render(<MemoryRouter initialEntries={[path]}><RankingsReveal /></MemoryRouter>);
}

async function advance(ms = 1200) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

describe("published Rankings Reveal on Home", () => {
  const nativeShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
  const nativeClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.identity.profile = { id: "member-a", canControlPicks: false };
    mocks.history = [edition("ufc-335-v2"), edition("older")];
    mocks.draft = undefined;
    mocks.seen.mockReset().mockReturnValue(false);
    mocks.record.mockReset().mockResolvedValue(true);
    mocks.broadcasts.mockClear();
    vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } });
    Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } });
  });
  afterEach(() => {
    cleanup();
    if (nativeShowModal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", nativeShowModal);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    if (nativeClose) Object.defineProperty(HTMLDialogElement.prototype, "close", nativeClose);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("automatically plays the latest published edition for a regular signed-in member", async () => {
    open();
    await advance();
    expect(screen.getByRole("dialog", { name: "The Rankings Reveal" })).toBeTruthy();
    expect(mocks.record).toHaveBeenCalledWith("ufc-335-v2", "start", "member-a");
    expect(mocks.record).not.toHaveBeenCalledWith("older", "start", "member-a");
  });
  it("does not repeat a locally seen edition", async () => {
    mocks.seen.mockReturnValue(true);
    open();
    await advance();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.record).not.toHaveBeenCalled();
  });
  it("honors the server's existing view on a different device", async () => {
    mocks.record.mockResolvedValue(false);
    open();
    await advance();
    expect(mocks.record).toHaveBeenCalledWith("ufc-335-v2", "start", "member-a");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("still allows an explicit replay of an already watched edition", async () => {
    mocks.seen.mockReturnValue(true);
    mocks.record.mockResolvedValue(false);
    open("/?rankings-reveal=ufc-335");
    await advance();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("does not autoplay an unpublished draft, unrelated deep link, or guest Home", async () => {
    mocks.history = [];
    mocks.draft = { edition: edition("unpublished"), token: "draft" };
    const first = open();
    await advance();
    expect(screen.queryByRole("dialog")).toBeNull();
    first.unmount();
    mocks.history = [edition("ufc-335-v2")];
    const second = open("/?hq-reveal=basketball");
    await advance();
    expect(screen.queryByRole("dialog")).toBeNull();
    second.unmount();
    mocks.identity.profile = undefined;
    open();
    await advance();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.record).not.toHaveBeenCalled();
  });
  it("owner preview does not claim a member view", async () => {
    mocks.identity.profile = { id: "owner", canControlPicks: true };
    mocks.draft = { edition: edition("unpublished"), token: "draft" };
    open("/?rankings-preview=draft");
    await advance();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(mocks.record).not.toHaveBeenCalled();
  });
});
