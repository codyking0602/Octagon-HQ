import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readVerifiedNbaWeekly } from "./nbaWeeklySpotlight";
import { nbaTeamColor, nbaTeamSecondaryColor } from "./nbaTeamBranding";
const homepage = readFileSync("src/features/home/HomePage.tsx", "utf8");
const shared = readFileSync("src/features/home/HomeEntries.tsx", "utf8");
const owner = readFileSync("src/features/nba/NbaOwnerHomeHq.tsx", "utf8");
const css = readFileSync("src/styles/nba-owner-home.css", "utf8");
const router = readFileSync("src/app/router.tsx", "utf8");
const nav = readFileSync("src/components/BottomNavigation.tsx", "utf8");
describe("NBA HQ released regular-season presentation", () => {
  it("shows the same public NBA Daily state to owners and visitors on Home", () => {
    expect(homepage).not.toContain('<NbaOwnerHomeHq profileId={profileId} signedIn={signedIn} />');
    expect(homepage).toContain('<NbaOwnerHomeHq key={profileId} profileId={profileId} signedIn={signedIn}');
    expect(homepage).not.toContain("nbaHqOwnerPreview");
    expect(owner).not.toContain("allowOwnerDailyPreview");
    expect(owner).not.toContain("nba_preview");
    expect(owner).not.toContain("OWNER PREVIEW");
    expect(owner).not.toContain("Practice · Unranked");
    expect(owner).toContain('const dailyLink = dailyEnabled ? "/nba/today" : "/nba";');
    expect(owner).not.toContain('"/nba/play"');
    expect(owner).toContain('to="/nba/picks"');
    expect(owner).toContain('to="/championship/nba"');
    expect(owner).toContain('"Starts Oct 29"');
    expect(owner).toContain('nbaCanAccessReleasedGames(day)');
  });
  it("routes Home NBA Play and Picks to registered pages, including prelaunch", () => {
    expect(owner).toContain('const dailyLink = dailyEnabled ? "/nba/today" : "/nba";');
    expect(owner).toContain('title={dailyLabel} to={dailyLink}');
    expect(owner).toContain('<PicksEntry sport="nba" signedIn={signedIn} to="/nba/picks"');
    expect(owner).toContain('to="/championship/nba"');
    expect(router).toContain('path: "nba", element: <NbaPreviewGate><NbaPlayPage /></NbaPreviewGate>');
    expect(router).toContain('path: "nba/today", element: <NbaPreviewGate><NbaOfficialDailyPage /></NbaPreviewGate>');
    expect(router).toContain('path: "nba/picks", element: <NbaPreviewGate><NbaFuturesPage /></NbaPreviewGate>');
    expect(nav).toContain('playSport === "football" ? "/football" : playSport === "nba" ? "/nba" : "/play"');
    expect(nav).toContain('currentPicksSport === "football" ? "/football/picks" : currentPicksSport === "nba" ? "/nba/picks" : "/picks"');
    expect(owner).not.toContain('"/nba/play"');
  });
  it("shows NBA's unlocked rank and canonical completed score like UFC, never a made-up rank", () => {
    expect(homepage).not.toContain('const rank = todayRank(leaderboard);');
    expect(shared).toContain('completed && leaderboard?.unlocked');
    expect(shared).toContain('e.isCurrentUser && e.profileId === profileId');
    expect(owner).not.toContain('ownLeaderboardEntry?.rank ?? null');
    expect(shared).toContain('dailyOfficialDisplayScore(projection, own?.normalizedScore)');
    expect(owner).toContain("leaderboard={dailyOverview.leaderboard}");
    expect(owner).toContain('enabled: signedIn && dailyEnabled, sport: "nba"');
    expect(owner).toContain('enabled: signedIn && dailyEnabled,');
    expect(owner).toContain("loadNbaHomePicks(profileId)");
  });
  it("routes Futures and Cup entries while keeping rehearsal off public Home", () => {
    expect(owner).not.toContain("NBA_OFFICIAL_GAMES_RELEASE_READY");
    expect(owner).not.toContain("nbaOwnerPreviewDaily");
    expect(owner).toContain('sport: "nba"');
    expect(owner).toContain('to="/nba/picks"');
    expect(owner).toContain('to="/championship/nba"');
    expect(owner).toContain('NBA_FUTURES_LOCK_AT) ? "/nba/picks" : "/nba/cup"');
    expect(owner).toContain("nbaCanAccessReleasedGames(day)");
  });
  it("uses verified weekly data rather than placeholder numbers or fake videos", () => {
    expect(owner).toContain("readVerifiedNbaWeekly(raw)");
    expect(owner).toContain("weekly.player.highlightUrl");
    expect(owner).toContain("weekly.team.record");
    expect(css).toContain(".nba-hq-owner__championship");
  });
});
describe("standardized NBA two-color Spotlight branding", () => {
  it("uses secondary team hues, including purple for Lakers and blue for Knicks", () => {
    expect(nbaTeamColor("LAL")).toBe("#FDB927");
    expect(nbaTeamSecondaryColor("LAL")).toBe("#552583");
    expect(nbaTeamSecondaryColor("NYK")).toBe("#006BB6");
    expect(nbaTeamSecondaryColor("BKN")).toBe("#000000");
    expect(nbaTeamSecondaryColor("UNKNOWN")).toBe(nbaTeamColor("UNKNOWN"));
  });
});

describe("NBA weekly feed safety", () => {
  const valid = {
    weekStart:"2026-10-19", weekEnd:"2026-10-25", publishedAt:"2026-10-27T13:00:00Z",
    player: {name:"Example Player",team:"Example Team",position:"PG",gamesPlayed:2,
      headshotUrl:"https://a.espncdn.com/i/headshots/nba/players/full/1.png",
      profileUrl:"https://www.basketball-reference.com/players/e/example01.html",
      highlightUrl:"https://www.youtube.com/watch?v=ABCdefghi12",
      highlightSourceChannelId:"UCWJ2lWNubArHWmf3FIHbfcQ",
      channelUrl:"https://www.youtube.com/@NBA",
      stats:[{label:"PPG",value:"30"},{label:"APG",value:"7"},{label:"RPG",value:"4"},{label:"FG%",value:"52"}]},
    team: {name:"Example Team",teamId:"OKC",logoUrl:"https://a.espncdn.com/i/teamlogos/nba/500/okc.png",
      profileUrl:"https://www.basketball-reference.com/teams/OKC/2027.html",record:"3-0",ppg:"120",oppPpg:"105",netMargin:"+15"},
  };
  it("rejects absent data, fake photos and non-YouTube highlights", () => {
    expect(readVerifiedNbaWeekly(null)).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,player:{...valid.player,gamesPlayed:0}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,player:{...valid.player,gamesPlayed:2.5}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,player:{...valid.player,gamesPlayed:undefined}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,player:{...valid.player,highlightUrl:"https://example.com/fake"}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,player:{...valid.player,highlightSourceChannelId:"UCVSSpcmZD2PwPBqb8yKQKBA"}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,team:{...valid.team,logoUrl:"https://example.com/fake"}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,team:{...valid.team,profileUrl:"https://www.espn.com/nba/team/_/name/okc"}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,team:{...valid.team,profileUrl:"https://www.basketball-reference.com/teams/OKC/2026.html"}})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,player:{...valid.player,profileUrl:"https://www.espn.com/nba/player/_/id/1"}})).toBeNull();
  });
  it("supports a verified current owner-approved spotlight with no fabricated video", () => {
    const player={...valid.player,highlightUrl:null,highlightSourceChannelId:undefined};
    expect(readVerifiedNbaWeekly({...valid,publishedAt:"2026-10-24T00:00:00Z",player})?.player.name).toBe("Example Player");
    expect(readVerifiedNbaWeekly({...valid,publishedAt:"2026-10-24T00:00:00Z",player:{...player,channelUrl:"https://example.com"}})).toBeNull();
    expect(owner).toContain("video={weekly.player.highlightUrl}");
    expect(owner).toContain("channel={weekly.player.channelUrl}");
    expect(owner).not.toContain("weekly.team.highlightUrl");
    expect(owner).not.toContain("weekly.player.summary");
    expect(owner).not.toContain("weekly.team.summary");
    expect(owner).not.toContain('<b aria-hidden="true">›</b>');
  });
  it("uses the verified standings snapshot and preserves older packages without it", () => {
    const team = {...valid.team,seasonRecord:"23-8",conference:"EAST",conferenceSeed:1,standingsAsOf:"2026-10-27T13:00:00Z"};
    expect(readVerifiedNbaWeekly({...valid,team})?.team).toMatchObject({seasonRecord:"23-8",conference:"EAST",conferenceSeed:1});
    expect(readVerifiedNbaWeekly(valid)?.team.seasonRecord).toBeUndefined();
    expect(readVerifiedNbaWeekly({...valid,team:{...team,conferenceSeed:16}})).toBeNull();
  });
  it("accepts valid completed editorial packages only after their publication timestamp", () => {
    expect(readVerifiedNbaWeekly({...valid,publishedAt:"2999-10-27T13:00:00Z"})).toBeNull();
    expect(readVerifiedNbaWeekly({...valid,publishedAt:"2026-10-24T00:00:00Z"})?.team.name).toBe("Example Team");
  });
});

describe("locked NBA / Football Spotlight presentation parity", () => {
  it("shares the player layout with football and resolves the athlete’s own team", () => {
    expect(owner).toContain("<CenterStage");
    expect(owner).toContain("nbaTeamLogoSrc(playerTeamId");
    expect(owner).toContain("nbaTeamColor(playerTeamId");
    expect(owner).toContain("nbaTeamSecondaryColor(playerTeamId");
    expect(owner).toContain("stats={weekly.player.stats}");
  });
  it("keeps NBA weekly averages while moving season context beside the team name", () => {
    expect(owner).toContain("nbaSpotlightWeekLabel(weekly.weekStart, weekly.weekEnd)");
    expect(owner).toContain("weekly.player.gamesPlayed");
    expect(owner).toContain("WEEKLY AVG");
    expect(owner).toContain("weekly.team.name");
    expect(owner).toContain("weekly.team.netMargin");
    expect(owner).toContain("{weekly.team.record}</b><small>This week");
    expect(owner).not.toContain("AS OF");
    expect(owner).toContain("weekly.team.seasonRecord");
    expect(owner).toContain("weekly.team.conferenceSeed");
    expect(owner).toContain("weekly.team.conference");
    expect(owner).toContain('className="hn-weekly-stats"');
    expect(owner).toContain('{seasonContext && <small className="hn-season-context"');
    expect(css).toMatch(/\.hn-basketball \.hn-middle \.hn-weekly-stats,[\s\S]*?\.hn-season-context \{[^}]*white-space: nowrap;/);
    expect(css).toContain(".hn-basketball .hn-middle .hn-season-context { color: var(--hn-accent); }");
    expect(css).toMatch(/@media \(max-width: 350px\) \{\s*\.hn-basketball \{ grid-template-columns: 20% 58% 22%; \}/);
    expect(owner).toContain('{`${weekly.team.ppg} PPG · ${weekly.team.netMargin} margin`}');
  });
});
