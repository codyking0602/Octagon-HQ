import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CenterStage } from "./CenterStage";
import { SpotlightPortrait } from "./SpotlightPortrait";
import { spotlightInk, spotlightLines } from "./presentation";
import css from "./centerStage.module.css?raw";

afterEach(cleanup);

describe("Center Stage", () => {
  const props = {
    sport: "nba" as const, label: "NBA Player Spotlight", name: "Giannis Antetokounmpo",
    team: "MIA", identity: "Miami Heat · F", profile: { href: "https://www.basketball-reference.com/" },
    portraitLabel: "Open player profile",
    portrait: <SpotlightPortrait name="Giannis Antetokounmpo" src="/unavailable.png" />,
    stats: [],
  };

  it("keeps a long full name and both profile targets when a photo and stats are unavailable", () => {
    render(<CenterStage {...props} />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByText("GA")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: props.name })).toHaveAttribute("href", props.profile.href);
    expect(screen.getByRole("link", { name: props.portraitLabel })).toHaveAttribute("href", props.profile.href);
    expect(screen.getByRole("link", { name: "View profile" })).toHaveAttribute("href", props.profile.href);
    expect(screen.queryByRole("link", { name: /WATCH/ })).toBeNull();
    expect(screen.getByText("Stats unavailable")).toBeInTheDocument();
  });

  it("labels the supplied channel honestly and gives an available clip priority", () => {
    const channel = "https://www.youtube.com/@NBA";
    const video = "https://www.youtube.com/watch?v=epz4wlbMZMU";
    const view = render(<CenterStage {...props} channel={channel} />);
    expect(screen.getByRole("link", { name: "NBA Channel" })).toHaveAttribute("href", channel);
    view.rerender(<CenterStage {...props} sport="nfl" video={video} />);
    expect(screen.getByRole("link", { name: /WATCH HIGHLIGHT/ })).toHaveAttribute("href", video);
    expect(screen.queryByRole("link", { name: "NBA Channel" })).toBeNull();
  });

  it("prefers a published touchdown performance, otherwise yardage, retaining the other lines", () => {
    const yards = { label: "RUSH YDS", value: "188" };
    const touchdown = { label: "RUSH TD", value: "1" };
    const yardsFirst = spotlightLines("cfb", [touchdown, yards]);
    expect(yardsFirst.headline).toEqual({ label: "Rush yards", value: "188" });
    expect(yardsFirst.supporting).toEqual([touchdown]);
    const passing = spotlightLines("nfl", [yards, { label: "PASS TD", value: "5" }]);
    expect(passing.headline).toEqual({ label: "Passing TDs", value: "5" });
    expect(passing.supporting).toEqual([yards]);
  });

  it("keeps zero and decimal precision, skipping absent lines without synthesizing replacements", () => {
    const { headline, supporting } = spotlightLines("nba", [
      { label: "APG", value: 0 }, { label: "PPG", value: "35.0" },
      { label: "RPG", value: null }, { label: "FG%", value: "—" },
    ]);
    expect(headline).toEqual({ label: "Points / game", value: "35.0" });
    expect(supporting).toEqual([{ label: "APG", value: 0 }]);
  });

  it("uses team colors across sports without confusing Miami franchises", () => {
    expect(spotlightInk("nba", "MIA").matte).toBe("#600e28");
    expect(spotlightInk("nfl", "MIA", "#008E97").accent).toBe("#008E97");
    expect(spotlightInk("nba", "LAL", "#FDB927", "#552583").onAccent).toBe("#06080b");
    expect(spotlightInk("cfb", "", "#000000", "#ffffff").onAccent).toBe("#06080b");
  });
});


describe("Spotlight team logo treatment", () => {
  it("preserves NBA crest detail and confines the white silhouette to UFC", () => {
    const silhouette = css.match(/([^{}]+)\{\s*filter: brightness\(0\) invert\(1\);[^}]*\}/g);
    expect(silhouette).toHaveLength(1);
    expect(silhouette?.[0]).toContain('[data-spotlight="ufc"] :is(.watermark, .mark) img');
    expect(silhouette?.[0]).not.toContain('[data-spotlight="nba"]');
    expect(css).toMatch(/\.mark img\s*\{[^}]*filter: drop-shadow\(/);
    expect(css).toMatch(/\.watermark img\s*\{[^}]*filter: grayscale\(1\)/);
  });
});
