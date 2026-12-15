import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PickEvent, PickHistory } from "../picks/picksModel";
import { allTime } from "../rankings/rankingModel";
import { UfcEventDaySpotlight } from "./UfcEventDaySpotlight";

// One real UFC 335 pairing and the normal off-card fallback.
const event = {
  eventId: "ufc-335", name: "UFC 335", startsAt: "2026-12-13T02:00:00Z",
  bouts: [{
    position: 1, weightClass: "Lightweight", redFighterSlug: "charles-oliveira",
    redFighterName: "Charles Oliveira", blueFighterSlug: "diego-lopes", blueFighterName: "Diego Lopes",
  }],
} as PickEvent;
const fallback = allTime.find(fighter => fighter.slug === "michael-bisping")!;
function home(card: PickEvent | null = event, history: PickHistory | null = null, fighters = allTime) {
  return (
    <StrictMode>
      <MemoryRouter>
        <UfcEventDaySpotlight event={card} history={history} fighters={fighters} fallback={fallback} />
      </MemoryRouter>
    </StrictMode>
  );
}
const picker = () => screen.getByRole("combobox", { name: "Featured fighters" });
const profile = (name: string) => screen.getByRole("link", { name });

describe("UFC Spotlight visits", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T02:00:00Z"));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    vi.useRealTimers();
  });

  it("holds one fighter across time, refreshed data and transition to history, then advances once on return", () => {
    const view = render(home(null));
    expect(profile("Michael Bisping")).toBeInTheDocument();
    view.rerender(home());
    expect(picker()).toHaveValue("charles-oliveira");
    expect(screen.getByText("UFC 335 · VS Diego Lopes")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(81_000));
    expect(picker()).toHaveValue("charles-oliveira");
    view.rerender(home({ ...event, bouts: [...event.bouts] }));
    view.rerender(home(null, { events: [event] } as unknown as PickHistory));
    expect(profile("Charles Oliveira")).toHaveAttribute("href", "/fighters/charles-oliveira");
    view.unmount();
    render(home());
    expect(picker()).toHaveValue("diego-lopes");
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });

  it("lets the reader select a different fighter and never advances on a timer", () => {
    const view = render(home());
    fireEvent.change(picker(), { target: { value: "diego-lopes" } });
    act(() => vi.advanceTimersByTime(27_000));
    expect(profile("Diego Lopes")).toHaveAttribute("href", "/fighters/diego-lopes");
    expect(screen.getByText("UFC 335 · VS Charles Oliveira")).toBeInTheDocument();
    view.rerender(home({ ...event, bouts: event.bouts.map(bout => ({ ...bout, resultStatus: "cancelled" })) }));
    expect(profile("Michael Bisping")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("omits the chooser with one eligible fighter and leaves fight day at midnight Central", () => {
    render(home(event, null, allTime.filter(fighter => fighter.slug !== "diego-lopes")));
    expect(profile("Charles Oliveira")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).toBeNull();
    vi.setSystemTime(new Date("2026-12-13T05:59:30Z"));
    act(() => vi.advanceTimersByTime(60_000));
    expect(profile("Michael Bisping")).toBeInTheDocument();
  });

  it("keeps manual access with storage disabled", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("disabled"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("disabled"); });
    render(home());
    fireEvent.change(picker(), { target: { value: "diego-lopes" } });
    expect(profile("Diego Lopes")).toBeInTheDocument();
  });
});
