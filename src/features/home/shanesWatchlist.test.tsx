import { existsSync, readFileSync } from "node:fs";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ShanesWatchlistCard } from "./ShanesWatchlistCard";
import ShanesWatchlistPage from "./ShanesWatchlistPage";
import { shanesWatchlist, watchMovement } from "./shanesWatchlist";

describe("Shane's ranked watchlist", () => {
  it("keeps one ordered Top 15 model and the approved fight-highlight links", () => {
    expect(shanesWatchlist.capacity).toBe(15);
    expect(shanesWatchlist.lastUpdated).toBe("December 2026");
    expect(shanesWatchlist.fighters.map((fighter) => fighter.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(shanesWatchlist.fighters.map((fighter) => fighter.id)).toEqual([
      "quillan-salkilld",
      "abdul-rakhman-yakhyaev",
      "raul-rosas-jr",
      "damian-pinas",
      "fatima-kline",
      "daniil-donchenko",
      "bilal-hasan",
      "ty-miller",
      "ateba-gautier",
      "gable-steveson",
      "alice-pereira",
    ]);

    const salkilld = shanesWatchlist.fighters[0];
    expect(salkilld).toMatchObject({
      id: "quillan-salkilld",
      rank: 1,
      previousRank: 1,
      ufcRecord: "6–0",
      ufcWinStreak: "6",
      ufcFinishes: "5",
      photoUrl: "/assets/fighters/quillan-salkilld-thumb.webp",
      videoUrl: "https://youtube.com/shorts/ivb3NbPsnYg?is=y2ti4vYuCvUdFroV",
    });
    expect(watchMovement(salkilld)).toEqual({ label: "—", direction: "same" });

    const rosas = shanesWatchlist.fighters[2];
    expect(rosas).toMatchObject({
      id: "raul-rosas-jr",
      rank: 3,
      previousRank: 2,
      nickname: "El Nino Problema",
      division: "Bantamweight",
      age: 21,
      ufcRecord: "6–1",
      ufcWinStreak: "5",
      ufcFinishes: "3",
      photoUrl: "/assets/fighters/raul-rosas-jr-thumb.webp",
      videoUrl: "https://youtu.be/Nf6Kb6c3uq8?si=fN5vhUPEhtkHbBto",
    });
    expect(existsSync("public/assets/fighters/raul-rosas-jr-thumb.webp")).toBe(true);
    expect(watchMovement(rosas)).toEqual({ label: "↓1", direction: "down" });

    const yakhyaev = shanesWatchlist.fighters[1];
    expect(yakhyaev).toMatchObject({
      id: "abdul-rakhman-yakhyaev",
      rank: 2,
      previousRank: 3,
      lastReviewed: "October 2026",
      ufcRecord: "4–0",
      ufcWinStreak: "4",
      ufcFinishes: "4",
      photoUrl: "/assets/fighters/abdul-rakhman-yakhyaev-20261026-thumb.webp",
      videoUrl: "https://youtu.be/DLHnf12AAFM?is=GC_mx7BpYcnD9ZIS",
    });
    expect(yakhyaev.scoutingSnapshot).toContain("Nikita Krylov");
    expect(yakhyaev.scoutingSnapshot).toContain("UFC 333");
    expect(yakhyaev.scoutingSnapshot).toContain("D’Arce choke");
    expect(yakhyaev.scoutingSnapshot).not.toContain("latest by an eight-second knockout");
    expect(existsSync("public/assets/fighters/abdul-rakhman-yakhyaev-20261026-thumb.webp")).toBe(true);
    expect(watchMovement(yakhyaev)).toEqual({ label: "↑1", direction: "up" });

    const bilal = shanesWatchlist.fighters[6];
    expect(bilal).toMatchObject({
      id: "bilal-hasan",
      rank: 7,
      previousRank: 4,
      ufcRecord: "1–1",
      ufcWinStreak: "0",
      ufcFinishes: "1",
    });
    expect(watchMovement(bilal)).toEqual({ label: "↓3", direction: "down" });

    const fatima = shanesWatchlist.fighters[4];
    expect(fatima).toMatchObject({ id: "fatima-kline", rank: 5, previousRank: 6 });
    expect(watchMovement(fatima)).toEqual({ label: "↑1", direction: "up" });

    const daniil = shanesWatchlist.fighters[5];
    expect(daniil).toMatchObject({ id: "daniil-donchenko", rank: 6, previousRank: 7 });
    expect(watchMovement(daniil)).toEqual({ label: "↑1", direction: "up" });

    const pinas = shanesWatchlist.fighters[3];
    expect(pinas).toMatchObject({
      id: "damian-pinas",
      rank: 4,
      previousRank: 7,
      nickname: "The Baba Yaga",
      division: "Middleweight",
      age: 24,
      country: "Aruba",
      ufcRecord: "4–0",
      ufcWinStreak: "4",
      ufcFinishes: "4",
      photoUrl: "/assets/fighters/damian-pinas-thumb.webp",
      videoUrl: "https://youtu.be/R0ezmb8925I?is=YLuGZgdBomuHdQ7l",
    });
    expect(existsSync("public/assets/fighters/damian-pinas-thumb.webp")).toBe(true);
    expect(watchMovement(pinas)).toEqual({ label: "↑3", direction: "up" });

    const ty = shanesWatchlist.fighters[7];
    expect(ty).toMatchObject({ id: "ty-miller", rank: 8, previousRank: 8 });
    expect(watchMovement(ty)).toEqual({ label: "—", direction: "same" });

    const ateba = shanesWatchlist.fighters[8];
    expect(ateba).toMatchObject({
      id: "ateba-gautier",
      rank: 9,
      previousRank: 5,
      nickname: "The Storm",
      status: "Concern",
      division: "Middleweight",
      age: 24,
      country: "Cameroon",
      ufcRecord: "5–1",
      ufcWinStreak: "0",
      ufcFinishes: "4",
      photoUrl: "/assets/fighters/ateba-gautier-thumb.webp",
      videoUrl: "https://youtube.com/shorts/NwjKZahYvbw?is=PXQ2DXkjJvRt8bVm",
    });
    expect(existsSync("public/assets/fighters/ateba-gautier-thumb.webp")).toBe(true);
    expect(watchMovement(ateba)).toEqual({ label: "↓4", direction: "down" });

    const gable = shanesWatchlist.fighters[9];
    expect(gable).toMatchObject({
      id: "gable-steveson",
      rank: 10,
      previousRank: 9,
      status: "Concern",
      ufcRecord: "1–1",
      ufcWinStreak: "0",
      ufcFinishes: "1",
      photoUrl: "/assets/fighters/gable-steveson-thumb.webp",
    });
    expect(existsSync("public/assets/fighters/gable-steveson-thumb.webp")).toBe(true);
    expect(watchMovement(gable)).toEqual({ label: "↓1", direction: "down" });

    const alice = shanesWatchlist.fighters[10];
    expect(alice).toMatchObject({
      id: "alice-pereira",
      rank: 11,
      previousRank: null,
      nickname: "Golden Girl",
      division: "Women’s Bantamweight",
      status: "Rising",
      age: 20,
      country: "Brazil",
      ufcRecord: "2–1",
      ufcWinStreak: "2",
      ufcFinishes: "2",
      videoUrl: "https://youtu.be/dmy6pJde63I?is=hq9sEjQwy3VGtds4",
    });
    expect(alice.scoutingSnapshot).toContain("8–1 professional record");
    expect(alice.scoutingSnapshot).toContain("#15 Daria Zhelezniakova");
    expect(watchMovement(alice)).toEqual({ label: "NEW", direction: "new" });
  });

  it("keeps the Home preview to a compact top-three board", () => {
    const { container } = render(<MemoryRouter><ShanesWatchlistCard /></MemoryRouter>);

    expect(screen.getByText("SHANE KING’S CONTENDER SERIES")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fighters to Watch" })).toBeInTheDocument();
    expect(screen.getByText("Quillan Salkilld")).toBeInTheDocument();
    expect(screen.getByText("Raul Rosas Jr.")).toBeInTheDocument();
    expect(screen.getByText("Abdul Rakhman Yakhyaev")).toBeInTheDocument();
    expect(screen.queryByText("Bilal Hasan")).not.toBeInTheDocument();
    expect(screen.queryByText("Fatima Kline")).not.toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Quillan Salkilld/i })).toHaveAttribute("href", "/fighters-to-watch#quillan-salkilld");
    expect(screen.getByRole("link", { name: "VIEW FULL BOARD →" })).toHaveAttribute("href", "/fighters-to-watch");
    expect(screen.queryByText(shanesWatchlist.fighters[0].boardNote)).not.toBeInTheDocument();
    expect(container.querySelectorAll("blockquote")).toHaveLength(0);
  });

  it("renders one compact board without an open scouting report", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    const { container } = render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    expect(screen.getByRole("heading", { name: "Shane King’s Contender Series" })).toBeInTheDocument();
    expect(screen.getByText("A living Top 15 of UFC prospects to watch as their careers develop.")).toBeInTheDocument();
    expect(screen.getByText("11 OF 15 SPOTS FILLED")).toBeInTheDocument();
    expect(screen.getByText("Gable Steveson")).toBeInTheDocument();
    expect(screen.getByText("Quillan Salkilld")).toBeInTheDocument();
    expect(screen.getByText("Bilal Hasan")).toBeInTheDocument();
    expect(screen.getByText("4 SPOTS OPEN")).toBeInTheDocument();
    expect(screen.getByText("Nobody else has earned a place on Shane’s board yet.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(container.querySelectorAll("details")).toHaveLength(0);

    const movementSummary = screen.getByLabelText("December 2026 movement summary");
    expect(within(movementSummary).getByText("NEW")).toBeInTheDocument();
    expect(within(movementSummary).getByText("MOVED")).toBeInTheDocument();
    expect(within(movementSummary).getByText("HELD")).toBeInTheDocument();
    expect(within(movementSummary).getByText("1")).toBeInTheDocument();
    expect(within(movementSummary).getByText("8")).toBeInTheDocument();
    expect(within(movementSummary).getByText("2")).toBeInTheDocument();
  });

  it("opens the real scouting snapshot as three readable beats with UFC-only numbers", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    const { container } = render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Quillan Salkilld" }));

    const dialog = screen.getByRole("dialog", { name: "Quillan Salkilld" });
    expect(within(dialog).getByText("SCOUTING SNAPSHOT")).toBeInTheDocument();
    expect(within(dialog).getByText(/one of the most complete games among the UFC’s young lightweights/i)).toBeInTheDocument();
    expect(within(dialog).getByText("UFC RECORD")).toBeInTheDocument();
    expect(within(dialog).getByText("UFC WIN STREAK")).toBeInTheDocument();
    expect(within(dialog).getByText("UFC FINISHES")).toBeInTheDocument();
    expect(within(dialog).getByText("WHY HE’S ON THE BOARD")).toBeInTheDocument();
    expect(within(dialog).queryByText("PRO RECORD")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("STYLE COMP")).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Tracked since/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByText("SHANE’S READ")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("link", { name: /VIEW UFC PROFILE/i })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtube.com/shorts/ivb3NbPsnYg?is=y2ti4vYuCvUdFroV",
    );

    const snapshotParagraphs = Array.from(dialog.querySelectorAll(".watchlist-scouting-card__read-copy p"));
    expect(snapshotParagraphs).toHaveLength(3);
    expect(snapshotParagraphs.map((paragraph) => paragraph.textContent).join(" ")).toBe(shanesWatchlist.fighters[0].scoutingSnapshot);

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.querySelector(".watchlist-scouting-overlay")).not.toBeNull();
    expect(document.body.style.overflow).toBe("hidden");
    expect(window.location.hash).toBe("#quillan-salkilld");

    fireEvent.click(within(dialog).getByRole("button", { name: "Close scouting report" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
    expect(window.location.hash).toBe("");
  });

  it("moves Bilal Hasan to #7 after the Pinas swap", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Bilal Hasan" }));

    const dialog = screen.getByRole("dialog", { name: "Bilal Hasan" });
    expect(within(dialog).getByText("SHANE’S RANKING · #7")).toBeInTheDocument();
    expect(within(dialog).getByText("“The IndoNinja”")).toBeInTheDocument();
    expect(within(dialog).getByText(/lost a split decision to Luis Gurule/i)).toBeInTheDocument();
    expect(within(dialog).getByText("1–1")).toBeInTheDocument();
    expect(within(dialog).getByText("UFC RECORD")).toBeInTheDocument();
    expect(within(dialog).getByText("1", { selector: ".watchlist-scouting-card__stats strong" })).toBeInTheDocument();
    expect(within(dialog).getByText("0", { selector: ".watchlist-scouting-card__stats strong" })).toBeInTheDocument();
    expect(within(dialog).queryByText("PRO RECORD")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/qj6dK0cfWds?si=02KWqe1Vj2WAwbiP",
    );
  });

  it("moves Daniil to #6 and keeps Ty Miller at #8 after the UFC 332 reshuffle", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Daniil Donchenko" }));
    const daniilDialog = screen.getByRole("dialog", { name: "Daniil Donchenko" });
    expect(within(daniilDialog).getByText("SHANE’S RANKING · #6")).toBeInTheDocument();
    expect(within(daniilDialog).getByText("4–0")).toBeInTheDocument();
    expect(within(daniilDialog).getByText(/controlled Punahele Soriano over three rounds/i)).toBeInTheDocument();
    expect(within(daniilDialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/bAlhi6r7X2U?si=hI6nBaMAqJAKKB5B",
    );
    fireEvent.click(within(daniilDialog).getByRole("button", { name: "Close scouting report" }));

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Ty Miller" }));
    const tyDialog = screen.getByRole("dialog", { name: "Ty Miller" });
    expect(within(tyDialog).getByText("SHANE’S RANKING · #8")).toBeInTheDocument();
    expect(within(tyDialog).getByText("“Thriller”")).toBeInTheDocument();
    expect(within(tyDialog).getByText("2–0")).toBeInTheDocument();
    expect(within(tyDialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/wodu318-nm0?si=KYM3qd6RKriviD6U",
    );
  });

  it("promotes Abdul Yakhyaev to #2 and opens his new approved highlight", () => {
    window.history.replaceState({}, "", "/fighters-to-watch#abdul-rakhman-yakhyaev");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    const dialog = screen.getByRole("dialog", { name: "Abdul Rakhman Yakhyaev" });
    expect(within(dialog).getByText("SHANE’S RANKING · #2")).toBeInTheDocument();
    expect(within(dialog).getByText(/Four first-round UFC finishes in four starts/)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/DLHnf12AAFM?is=GC_mx7BpYcnD9ZIS",
    );
    expect(within(dialog).getByText("4–0")).toBeInTheDocument();
  });

  it("keeps Raul Rosas Jr. at #3 after Abdul moves above him", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Raul Rosas Jr." }));

    const dialog = screen.getByRole("dialog", { name: "Raul Rosas Jr." });
    expect(within(dialog).getByText("SHANE’S RANKING · #3")).toBeInTheDocument();
    expect(within(dialog).getByText("“El Nino Problema”")).toBeInTheDocument();
    expect(within(dialog).getByText("6–1")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/Nf6Kb6c3uq8?si=fN5vhUPEhtkHbBto",
    );
  });


  it("updates Ateba Gautier to #9 after the Kopylov loss", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Ateba Gautier" }));

    const dialog = screen.getByRole("dialog", { name: "Ateba Gautier" });
    expect(within(dialog).getByText("SHANE’S RANKING · #9")).toBeInTheDocument();
    expect(within(dialog).getByText("“The Storm”")).toBeInTheDocument();
    expect(within(dialog).getByText("5–1")).toBeInTheDocument();
    expect(within(dialog).getByText(/unbeaten UFC run ended at UFC 332/i)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtube.com/shorts/NwjKZahYvbw?is=PXQ2DXkjJvRt8bVm",
    );
  });

  it("promotes Damian Pinas to #4 after UFC 335 and retains his supplied highlight", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Damian Pinas" }));

    const dialog = screen.getByRole("dialog", { name: "Damian Pinas" });
    expect(within(dialog).getByText("SHANE’S RANKING · #4")).toBeInTheDocument();
    expect(within(dialog).getByText("“The Baba Yaga”")).toBeInTheDocument();
    expect(within(dialog).getByText("4–0")).toBeInTheDocument();
    expect(within(dialog).getByText(/Chris Ewert tested him early/i)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/R0ezmb8925I?is=YLuGZgdBomuHdQ7l",
    );
  });

  it("uses the correct female board label on Fatima Kline's scouting report", () => {
    window.history.replaceState({}, "", "/fighters-to-watch");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("button", { name: "Open scouting report for Fatima Kline" }));

    const dialog = screen.getByRole("dialog", { name: "Fatima Kline" });
    expect(within(dialog).getByText("SHANE’S RANKING · #5")).toBeInTheDocument();
    expect(within(dialog).getByText("WHY SHE’S ON THE BOARD")).toBeInTheDocument();
    expect(within(dialog).queryByText("WHY HE’S ON THE BOARD")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtu.be/E3Eat8_BBjM?is=69fExP5AoinR5Xdt",
    );
  });

  it("opens a Home deep link directly into Gable's post-loss scouting report", () => {
    window.history.replaceState({}, "", "/fighters-to-watch#gable-steveson");
    render(<MemoryRouter><ShanesWatchlistPage /></MemoryRouter>);

    const dialog = screen.getByRole("dialog", { name: "Gable Steveson" });
    expect(within(dialog).getByText("SHANE’S RANKING · #10")).toBeInTheDocument();
    expect(within(dialog).getByText("SCOUTING SNAPSHOT")).toBeInTheDocument();
    expect(within(dialog).getByText(/knocked him out with a left hand just 12 seconds into Round 1/i)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WATCH FIGHT HIGHLIGHT ↗" })).toHaveAttribute(
      "href",
      "https://youtube.com/shorts/2V8eGAiUZaU?is=b2fwdTJ5f9m1LVZ5",
    );
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("keeps the scouting sheet scrollable and makes the highlight action more compact", () => {
    const css = readFileSync("src/styles/watchlist-scouting.css", "utf8");
    expect(css).toContain("z-index: 1000");
    expect(css).toContain("overflow-y: auto");
    expect(css).toContain("touch-action: pan-y");
    expect(css).toContain("-webkit-overflow-scrolling: touch");
    expect(css).toContain("max-height: calc(100dvh - 24px)");
    expect(css).toContain(".watchlist-scouting-card__read-copy p + p");
    expect(css).toContain("min-height: 40px");
    expect(css).toContain("font-size: 13px");
  });
});
