import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { cupRecord } from "../nba/nbaHomePicks";
import type { PickBout, PickEvent, PickHistory } from "../picks/picksModel";
import { eventScorecard, performance, type EventInput } from "./homePicks";
import { SkcsHome, skcsCandidates, skcsVisit } from "./SkcsHome";
import { shanesWatchlist } from "./shanesWatchlist";
import { centralCalendarDay } from "./homeUfcEventSpotlightModel";
import { WeeklyRow } from "./HomeEntries";
import type { TodayChallengeLeaderboard, TodayChallengeProjection, TodayChallengeStandings } from "../play/todayChallengeRepository";

afterEach(cleanup);

const member = {
  isCurrentUser: true, profileId: "me", displayName: "Me", completed: 6, total: 6,
  hasUnderdogLock: false, underdogLockBoutId: null, underdogLockFighterSlug: null,
};
const record = {
  correct: 9, incorrect: 1, missing: 5, excluded: 3, basePoints: 36, lockBonus: 3, totalPoints: 39,
};
const season = { ...record, ...member, rank: 2, eventsEntered: 1 };
const history: PickHistory = {
  season: 2026, events: [], summary: season,
  seasonStandings: [season, { ...season, profileId: "other", isCurrentUser: false }],
};
const input: EventInput = {
  sport: "mma", history, summary: { ...season, pending: 3 },
  members: [member], event: null, selections: { 0: "a", 1: "a", 2: "a", 3: "a", 4: "a", 5: "a" },
};
const bout: PickBout = {
  boutId: "0", position: 1, weightClass: "LW", redFighterSlug: "a", blueFighterSlug: "b",
  redFighterName: "A", blueFighterName: "B", redAmericanOdds: null, blueAmericanOdds: null,
  winnerFighterSlug: "a", resultStatus: "red_win", isLocked: true,
};
const event: PickEvent = {
  name: "UFC 300", eventId: "card", season: 2026, status: "locked", location: "", venue: "", subtitle: "",
  startsAt: "2026-01-02T15:00:00Z", locksAt: "2026-01-02T14:00:00Z",
  bouts: [bout, { ...bout, boutId: "1", winnerFighterSlug: "b", resultStatus: "blue_win" },
    { ...bout, boutId: "2", resultStatus: "cancelled" }, { ...bout, boutId: "3", resultStatus: "no_contest" },
    { ...bout, boutId: "4", resultStatus: "pending" }, { ...bout, boutId: "5", includedInPicks: false }],
};

describe("Home competition scope", () => {
  it("uses season totals and official ties only when graded", () => {
    expect(eventScorecard(input)).toMatchObject({value: "90% win rate", standing: "Season T-2"});
    expect(performance("Picks", "Season", {correct:0, incorrect:0}, "#1"))
      .toMatchObject({value:undefined,standing:"Unranked"});
    expect(performance("Picks", "Live", {correct:0,incorrect:2})).toMatchObject({value:"0% win rate"});
  });

  it("labels completion separately and uses the next open lock", () => {
    const open = { ...event, status:"upcoming" as const, bouts:[{...bout, resultStatus:"pending" as const, isLocked:false}] };
    expect(eventScorecard({ ...input, event:open }, Date.parse("2026-01-01")))
      .toMatchObject({value:"1/1 saved", detail:expect.stringMatching(/^Locks .*CT$/),standing:"Season T-2"});
  });

  it("uses only graded eligible UFC bouts, respecting the manual-open override", () => {
    expect(eventScorecard({...input,event})).toMatchObject({value:"50% win rate",standing:"Live est. #1"});
    const reopened = { ...event, status:"upcoming" as const, bouts:[{...bout,isLocked:false}] };
    expect(eventScorecard({...input,event:reopened}).value).not.toContain("win rate");
  });

  it("grades NFL and college ATS picks through the live board, excluding pushes", () => {
    const game = { ...bout, homeFinalScore:20, awayFinalScore:10, frozenSpreadHome:-6,
      groupPicks:[{displayName:"Me",isCurrentUser:true,pickedFighterSlug:"a",isLock:true}] };
    const slate = { ...event, sport:"football" as const, bouts:[game,
      {...game,boutId:"2",resultStatus:"no_contest" as const},
      {...game,boutId:"1",weightClass:"COLLEGE-FOOTBALL ATS",frozenSpreadHome:-10}] };
    expect(eventScorecard({...input,sport:"football",event:slate}))
      .toMatchObject({detail:"1 of 1 correct",value:"100% win rate",standing:"Live #1"});
  });

  it("shows the server result for this event only, never promoting an estimate", () => {
    const completed = { ...event, status:"complete" as const };
    expect(eventScorecard({...input,event:completed}).detail).toBe("Results pending");
    const settled = { ...history, events:[{...event,completedAt:event.startsAt,underdogLock:null,
      record, groupResults:[season],bouts:[]}] };
    expect(eventScorecard({...input,event:completed,history:settled}).standing).toBe("Final #2");
    expect(eventScorecard({...input,history:settled}).standing).toBe("Season T-2");
  });

  it("keeps Cup wildcard points separate from group winner accuracy", () => {
    const members = [{profile_id:"me",display_name:"Me",picks:{EA:"DET",EC:"BOS"}}];
    expect(cupRecord("me",members,[],{})).toMatchObject({detail:"1 of 2 correct",standing:"Live #1"});
    expect(cupRecord("guest",members,[],{}).value).toBeUndefined();
    const bracket = { E1:"DET", E2:"PHI", W1:"DAL", W2:"MEM", ES:"DET", WS:"DAL", F:"DAL" };
    const entries = [{ profile_id:"me", profiles:{ display_name:"Alex" }, picks:bracket }];
    expect(cupRecord("me", members, entries, { E1:"DET" })).toMatchObject({
      detail:"2 of 3 correct", value:"67% win rate", standing:"Live #1",
    });
    expect(cupRecord("me", members, entries, bracket)).toMatchObject({
      detail:"8 of 9 correct", value:"89% win rate", standing:"Final #1",
    });
  });
});

describe("Home SKCS", () => {
  const board = shanesWatchlist.fighters;
  it("cycles the entire ranking, including future fighters", () => {
    const initial = skcsVisit(board, [], {});
    const subsequent = skcsVisit(board, [], { ...initial, last: initial.fighter.id });
    expect(subsequent.fighter).toEqual(board[1]);
    expect(subsequent.update).toBe(false);
    const next = [...board,{...board[0],id:"new",rank:board.length+1}];
    const picks = next.map(f => skcsVisit(next,[],{last:f.id}).fighter.id);
    expect(new Set(picks).size).toBe(next.length);
    expect(picks[0]).toBe(next[1].id);
  });

  it("prioritizes a new fighter and a three-place move only once per revision", () => {
    const list = [{...board[0],previousRank:1},{...board[1],previousRank:5},{...board[2],previousRank:null}];
    const first = skcsVisit(list,[],{revision:"old"});
    const second = skcsVisit(list,[],{...first,last:first.fighter.id});
    const normal = skcsVisit(list,[],{...second,last:second.fighter.id});
    expect([first.fighter.rank,second.fighter.rank,normal.fighter.rank]).toEqual([2,3,1]);
    expect(normal.update).toBe(false);
    expect(skcsVisit(list,[list[0]],{revision:"old"}).fighter.rank).toBe(1);
  });

  it("keeps manual choices stable through refresh and excludes cancelled assignments", () => {
    const main = {...bout, redFighterSlug:board[2].id, blueFighterSlug:board[4].id};
    const home = {signedIn:true,history,event:{...event,startsAt:new Date().toISOString(),bouts:[main,
      {...bout,redFighterSlug:board[1].id,resultStatus:"cancelled" as const}]}};
    expect(skcsCandidates(home,[],centralCalendarDay(new Date())).fighters).toHaveLength(2);
    const view = () => <MemoryRouter><SkcsHome home={home} matches={[]}/></MemoryRouter>;
    const {rerender} = render(view());
    fireEvent.change(screen.getByRole("combobox"),{target:{value:board[4].id}});
    rerender(view());
    expect(screen.getByRole("link")).toHaveTextContent("#"+board[4].rank);
  });
});

describe("Weekly entry", () => {
  const projection = { gameType:"bar_trivia", centralDay:"2026-12-14",
    publicState:{}, officialAttempt:{normalizedScore:96,publicResult:{}} } as TodayChallengeProjection;
  const standings = {entries:[{...member,weeklyTitles:2}]} as unknown as TodayChallengeStandings;
  it.each([true,false])("only shows an unlocked rank, never attributes a title to this week (%s)", unlocked => {
    const leaderboard = {unlocked,entries:[{...member,rank:1}]} as unknown as TodayChallengeLeaderboard;
    render(<MemoryRouter><WeeklyRow sport="football" profileId="me" title="Bar Trivia" to="/football/today"
      projection={projection} standings={standings} leaderboard={leaderboard} loading={false} error={false}/></MemoryRouter>);
    expect(screen.getByText("96/100")).toBeVisible();
    expect(screen.getByText("2 weekly titles").closest("a")).toHaveAttribute("href","/football?record=1");
    expect(Boolean(screen.queryByText("#1 provisional"))).toBe(unlocked);
    expect(screen.queryByText(/weekly champion/i)).toBeNull();
  });
});
