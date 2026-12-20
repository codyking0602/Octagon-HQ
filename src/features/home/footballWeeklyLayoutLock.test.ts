import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("Football weekly editorial must not reshape approved UI next Tuesday", () => {
  it("shows existing owner-uploaded Picks header gallery first, with bare SeatGeek images as fallback", () => {
    const picks = source("../picks/FootballPicksPage.tsx");
    const home = source("./FootballHq.tsx");
    const modal = source("../picks/FootballMatchupBreakdowns.tsx");
    expect(picks).toContain("const weeklyHeroes = useMemo(() => matchupBreakdowns");
    expect(picks).toContain("const posters = useMemo(() => pickEventPosters(event)");
    expect(picks).toContain("const showOwnerGallery = usablePosters.length > 0;");
    expect(picks).toContain("const visibleWeeklyHeroes = showOwnerGallery ? [] : weeklyHeroes;");
    expect(picks).toContain("usableFootballWeeklyHeaderArtwork");
    expect(picks).toContain("football-picks-weekly-slide__art");
    expect(picks).toContain("onError={() => setFailedPosterSources");
    expect(picks).toContain("onError={() => setFailedWeeklyHeaderSources");
    const heroStart = picks.indexOf('          <section className={`football-picks-hero');
    const heroEnd = picks.indexOf("{matchupBreakdowns.length || event.canControl", heroStart);
    const hero = picks.slice(heroStart, heroEnd);
    expect(hero).toContain("showOwnerGallery && usablePosters.map");
    expect(hero).toContain("visibleWeeklyHeroes.map");
    expect(hero).not.toContain("football-picks-weekly-slide__team");
    expect(hero).not.toContain("football-picks-weekly-slide__eyebrow");
    expect(hero).not.toContain("football-picks-weekly-slide__footer");
    expect(hero).not.toContain("football-picks-weekly-slide__versus");
    expect(source("../../styles/football-picks.css")).toContain(".football-picks-hero.has-weekly-art { aspect-ratio: 16 / 9;");
    expect(source("../../styles/football-picks.css")).toContain("@media(prefers-reduced-motion:reduce)");
    expect(picks).toContain("}, 8000)");
    expect(picks).toContain("football-picks-hero__empty");
    expect(home).not.toContain("football-hq-game-row__art");
    expect(modal).not.toContain("football-matchup-breakdown-weekly-art");
    expect(source("./HomePage.tsx")).not.toContain("home-ufc-poster");
  });
  it("retains readable player measurements and team names on mobile", () => {
    const css = source("../../styles/home-football-hq.css");
    expect(css).toContain(".football-player-spotlight__meta > span");
    expect(css).toContain("-webkit-line-clamp:unset");
    expect(css).toContain("grid-template-columns:minmax(0, 1fr); gap:8px");
    expect(source("../../styles/home-challenges.css")).toContain("white-space: normal");
  });
  it("keeps the approved Home team pills independently linked to the actual season reference", () => {
    const home = source("./FootballHq.tsx");
    const css = source("../../styles/home-football-hq.css");
    const resolver = source("./footballTeamSportsReference.ts");
    expect(home).toContain('className="football-hq-game-row__team-pill"');
    expect(home).toContain('className="football-hq-game-row__breakdown-hit"');
    expect(home).toContain("footballTeamSportsReferenceUrl(team.name, level, season)");
    expect(home).toContain("season={season}");
    expect(home).toContain("const season = event?.season ?? history?.season");
    expect(home).toContain('rel="noopener noreferrer"');
    expect(css).toContain(".football-hq-game-row__team-pill[href]");
    expect(css).toContain("z-index: 2;");
    expect(resolver).toContain("footballTeamSchoolMetadata");
    // The weekly publisher must never need bespoke URL entries per chosen matchup.
    expect(source("./footballWeeklyPublication.ts")).toContain("publishedFootballMatchup");
  });

  it("keeps neutral Top Games boards while displaying solid team colors in the pills", () => {
    const home = source("./FootballHq.tsx");
    const css = source("../../styles/home-football-hq.css");
    const board = css.split(".football-hq-games {")[1]?.split("}")[0];
    const matchup = css.split(".football-hq-game-row {")[1]?.split("}")[0];
    const schedule = css.split(".football-hq-games__schedule {")[1]?.split("}")[0];
    expect(board).toContain("background: linear-gradient(145deg, #202124, #17181a)");
    expect(board).toContain("border: 1px solid #404146");
    expect(matchup).toContain("background: linear-gradient(135deg, #191a1c, #121315)");
    expect(matchup).toContain("border: 1px solid #35363b");
    expect(schedule).toContain("border: 1px solid #3c3d42");
    expect(board).not.toContain("#18212b");
    expect(matchup).not.toContain("#161e27");
    expect(css).toContain("background: var(--team-color);");
    expect(css).toContain("background: var(--team-secondary, var(--team-color));");
    // This applies to every weekly selection, without hardcoded matchup colors.
    expect(home).toContain("const primaryToken = colors[0]");
    expect(home).toContain("colors.slice(1).find");
    expect(home).toContain("logoInset={presentation.logoInset}");
    expect(css).toContain(".football-hq--compact-preview .football-hq-team-mark.has-inset-logo img");
    expect(css).toContain("max-width: 82%");
    expect(css).toContain("transform: none");
    expect(css).toContain(".football-hq-game-row__team-pill[href]");
    expect(css).toContain("color: var(--home-football-blue, #8ebce6)");
  });

  it("keeps source credits and kickoff reminders out of the short featured analysis", () => {
    const editorial = source("../picks/footballWeekOct13Featured.ts");
    expect(editorial).not.toMatch(/Game graphic:|Matchup information:|Saturday's 6:30|Sunday Night Football at/);
    expect(editorial).toContain("bottomLine");
  });
});
