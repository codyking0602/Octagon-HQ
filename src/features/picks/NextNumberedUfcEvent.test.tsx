import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { NextNumberedUfcEvent, countdownUnits } from "./NextNumberedUfcEvent";

vi.mock("../../lib/supabase", () => ({
  getSupabaseClient: () => ({
    storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: "https://example.test/" + path } }) }) },
    rpc: (name: string) => ({
      abortSignal: async () => {
        expect(name).toBe("next_selected_ufc");
        return { data: (await (await fetch("/selection-fixture")).json()).event };
      },
    }),
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("NextNumberedUfcEvent", () => {
  it("keeps selected numbered art visible when both fighter portraits resolve", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-27T18:00:00Z"));
    try {
      vi.stubGlobal("fetch", vi.fn(async () => ({
        json: async () => ({ event: {
          name: "UFC 336", matchup: "Van vs Kape", startsAt: "2027-01-31T01:00:00Z",
          venue: "Scotiabank Arena", location: "Toronto", imageUrl: null,
          headerPath: "ufc-336-joshua-van-vs-manel-kape-2027-01-30/event-header",
        } }),
      })));
      const { container } = render(<MemoryRouter><NextNumberedUfcEvent canControl={false} /></MemoryRouter>);
      await screen.findByRole("heading", { name: "UFC 336" });
      const poster = () => container.querySelector<HTMLImageElement>(".ufc-next-event__poster");
      expect(poster()?.src).toContain("ufc-336-joshua-van-vs-manel-kape-2027-01-30/event-header");
      expect(container.querySelector(".p2-next")).toBeNull();
      fireEvent.error(poster()!);
      await waitFor(() => expect(poster()?.src).toContain("platform.mmamania.com/"));
      expect(container.querySelector(".p2-next")).toBeNull();
      fireEvent.error(poster()!);
      await waitFor(() => expect(container.querySelectorAll(".p2-next img")).toHaveLength(2));
      expect(screen.getAllByRole("timer")).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders official matchup, date, countdown, and quiet status without a dead CTA", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ event: {
        name: "UFC 334", matchup: "Ciryl Gane vs. Josh Hokit",
        startsAt: "2099-11-15T02:00:00.000Z",
        venue: "Madison Square Garden", location: "New York",
        imageUrl: null,
      } }),
    })));
    render(<MemoryRouter><NextNumberedUfcEvent canControl={false} /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "UFC 334" })).toBeInTheDocument();
    expect(screen.getByText("Ciryl Gane vs. Josh Hokit")).toBeInTheDocument();
    expect(screen.getByText(/Madison Square Garden/)).toBeInTheDocument();
    expect(screen.getByText("COUNTDOWN TO FIGHT NIGHT")).toBeInTheDocument();
    expect(screen.getByRole("timer")).toBeInTheDocument();
    expect(screen.getByText("Picks open closer to fight night")).toBeInTheDocument();
    expect(screen.queryByText("EVENT DETAILS")).not.toBeInTheDocument();
    expect(screen.queryByText("STAGE NEXT UFC EVENT")).not.toBeInTheDocument();
    expect(screen.queryByText("NO ACTIVE CARD")).not.toBeInTheDocument();
  });

  it("displays the approved current-event poster and survives image CDN failures", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-10-31T23:00:00Z"));
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ event: {
        name: "UFC 334", matchup: "Ciryl Gane vs. Josh Hokit",
        startsAt: "2026-11-15T02:00:00.000Z",
        venue: "Madison Square Garden", location: "New York",
        imageUrl: null,
      } }),
    })));
    const { container } = render(<MemoryRouter><NextNumberedUfcEvent canControl={false} /></MemoryRouter>);
    await screen.findByRole("heading", { name: "UFC 334" });
    const first = container.querySelector<HTMLImageElement>(".ufc-next-event__poster");
    expect(first?.src).toContain("fighttime.ru/media/");
    expect(container.querySelector(".ufc-next-event__art")).toHaveClass("has-artwork");
    fireEvent.error(first!);
    await waitFor(() => expect(container.querySelector<HTMLImageElement>(".ufc-next-event__poster")?.src).toContain("ringside24.com/media/"));
    fireEvent.error(container.querySelector(".ufc-next-event__poster")!);
    await waitFor(() => expect(container.querySelector(".ufc-next-event__poster")).not.toBeInTheDocument());
    expect(container.querySelector(".ufc-next-event__art")).not.toHaveClass("has-artwork");
    expect(container.querySelector(".ufc-next-event__arena")).toBeInTheDocument();
    expect(screen.getByText("COUNTDOWN TO FIGHT NIGHT")).toBeInTheDocument();
  });

  it("displays the UFC 335 photo with a second image fallback rather than a generic arena", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-15T13:00:00Z"));
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ event: {
        name: "UFC 335", matchup: "Oliveira vs. Lopes",
        startsAt: "2026-12-13T02:00:00.000Z",
        venue: "T-Mobile Arena", location: "Las Vegas",
        imageUrl: null,
      } }),
    })));
    const { container } = render(<MemoryRouter><NextNumberedUfcEvent canControl={false} /></MemoryRouter>);
    await screen.findByRole("heading", { name: "UFC 335" });
    expect(screen.getByText("Oliveira vs. Lopes")).toBeInTheDocument();
    const poster = container.querySelector<HTMLImageElement>(".ufc-next-event__poster");
    expect(poster?.src).toContain("d6isf1yxni2j5.cloudfront.net");
    expect(container.querySelector(".ufc-next-event__art")).toHaveClass("has-artwork");
    fireEvent.error(poster!);
    await waitFor(() => expect(container.querySelector<HTMLImageElement>(".ufc-next-event__poster")?.src).toContain("s.yimg.com/"));
  });

  it("uses the full native aspect of a verified header and restores the legacy ratio on failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ event: {
        name: "UFC 335", matchup: "Oliveira vs. Lopes",
        startsAt: "2099-12-13T02:00:00.000Z",
        venue: "T-Mobile Arena", location: "Las Vegas", imageUrl: null,
        headerPath: "ufc-335-test/event-header",
      } }),
    })));
    const { container } = render(<MemoryRouter><NextNumberedUfcEvent canControl={false} /></MemoryRouter>);
    await screen.findByRole("heading", { name: "UFC 335" });
    const art = container.querySelector(".ufc-next-event__art");
    expect(art).toHaveClass("has-verified-header");
    const poster = container.querySelector<HTMLImageElement>(".ufc-next-event__poster");
    expect(poster?.src).toBe("https://example.test/ufc-335-test/event-header");
    fireEvent.error(poster!);
    await waitFor(() => expect(art).not.toHaveClass("has-verified-header"));
    expect(screen.getByRole("timer")).toBeInTheDocument();
  });

  it("keeps owner controls discreet and handles missing official data without fictional dates", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ event: null }) })));
    render(<MemoryRouter><NextNumberedUfcEvent canControl /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Event details are being updated. Check back soon.")).toBeInTheDocument());
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage Picks event setup" })).toHaveAttribute("href", "/picks/control#setup");
  });

  it("uses integer days, hours and minutes without going negative", () => {
    expect(countdownUnits("2026-11-14T03:02:00Z", Date.parse("2026-11-13T02:00:00Z"))).toEqual({
      days: "01", hours: "01", minutes: "02",
    });
    expect(countdownUnits("2026-11-13T02:00:00Z", Date.parse("2026-11-14T03:02:00Z"))).toEqual({
      days: "00", hours: "00", minutes: "00",
    });
    expect(countdownUnits("invalid", Date.now())).toBeNull();
  });
});
