// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ChampionshipLeaderboardPage from "./ChampionshipLeaderboardPage";

const mocked = vi.hoisted(() => ({ load: vi.fn(), weekly: vi.fn(), monthly: vi.fn(), mlb: vi.fn() }));
vi.mock("../identity/IdentityProvider", () => ({
  useIdentity: () => ({ profile: { id: "11111111-1111-4111-8111-111111111111" } }),
}));
vi.mock("../play/sportChampionshipRepository", () => ({
  loadSportChampionship: (...args: unknown[]) => mocked.load(...args),
  loadSportChampionshipWeekly: (...args: unknown[]) => mocked.weekly(...args),
  loadUfcMonthlyChampionship: (...args: unknown[]) => mocked.monthly(...args),
}));
vi.mock("../mlb/mlbChampionship", () => ({
  loadMlbChampionship: (...args: unknown[]) => mocked.mlb(...args),
}));

const one = "11111111-1111-4111-8111-111111111111";
const two = "22222222-2222-4222-8222-222222222222";
const player = (id: string, name: string, rank: number, rating: number, picks: number, play: number) => ({
  profile_id: id, display_name: name, initials: name[0], is_current_user: id === one,
  rank, rating, picks_rating: picks, daily_rating: play, featured_rating: play,
  play_rating: play, picks_rank: picks === 95 ? 1 : 2, play_rank: play === 97 ? 1 : 2,
  daily_rank: 1, featured_rank: 1, picks_played: 4, daily_played: 7, featured_played: 1,
  event_results: [{
    type: "picks", date: "2026-10-08", label: "Football Picks", rank: 2, points: 92, played: true, raw_score: 95,
  }],
});
const entries = [
  player(one, "CODY", 1, 91.5, 95, 88),
  player(two, "TYLER", 2, 89.8, 83, 97),
];

function open(path = "/championship/football") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/championship/:sport" element={<ChampionshipLeaderboardPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Unified Championship leaderboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked.load.mockResolvedValue({
      sport: "football", season: 2026, field_size: 2, entries, own: entries[0],
      weights: { picks: 60, daily: 30, featured: 10 },
      event_counts: { picks: 4, daily: 7, featured: 1 },
    });
    mocked.weekly.mockResolvedValue({
      sport: "football", season: 2026, weeks: [], latest: null,
    });
    mocked.monthly.mockResolvedValue({
      sport: "ufc", season: 2026, months: [], latest: null,
    });
  });

  it("shows Picks standings only, even when a legacy Play tab is requested", async () => {
    open("/championship/football?tab=play");
    expect(await screen.findByText("CODY")).toBeInTheDocument();
    const table = screen.getByRole("tabpanel", { name: "picks Championship standings" });
    expect(within(table).getByText("95.0")).toBeInTheDocument();
    expect(within(table).getByText("83.0")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Play" })).not.toBeInTheDocument();
    expect(screen.getByText(/Missing an event earns last-place points/)).toBeInTheDocument();
    expect(mocked.weekly).not.toHaveBeenCalled();
    expect(mocked.monthly).not.toHaveBeenCalled();
  });

  it("expands another competitor to show transparent event placements", async () => {
    open("/championship/football?tab=picks");
    await screen.findByText("TYLER");
    fireEvent.click(screen.getByRole("button", { name: /TYLER/ }));
    expect(screen.getByText("Picks event finishes")).toBeInTheDocument();
    expect(screen.getByText("Football Picks")).toBeInTheDocument();
    expect(screen.getByText("2026-10-08 · Played")).toBeInTheDocument();
  });
});

it("opens the requested UFC year and explains dropped misses", async () => {
  mocked.load.mockResolvedValueOnce({ season: 2027, scoring: "placement-drops", event_counts: { picks: 3 },
    entries: [{ ...entries[0], wins: 2, rating: 190, picks_rating: 190,
      event_results: [{ type: "picks", date: "2027-01-30", label: "UFC 400", event_id: "ufc-400", played: false, rank: null, points: 50, dropped: true }] }] });
  open("/championship/ufc?season=2027");
  fireEvent.click(await screen.findByRole("button", { name: /CODY/ }));
  expect(mocked.load).toHaveBeenCalledWith("ufc", 2027);
  expect(screen.getByText("Jan 30, 2027 · Missed · Dropped")).toBeVisible();
  expect(screen.getByRole("link",{name:/UFC 400/})).toHaveAttribute("href","/picks?event=ufc-400&view=recap");
  const rules=screen.getByText("Scoring Rules");
  expect(rules.parentElement).not.toHaveAttribute("open");
  fireEvent.click(rules);
  expect(rules.parentElement).toHaveAttribute("open");
  expect(screen.getByText(/A miss earns 50/)).toBeInTheDocument();
});
