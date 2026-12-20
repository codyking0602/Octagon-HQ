import { describe, expect, it } from "vitest";
import type { FootballMatchupBreakdown } from "../picks/footballMatchupBreakdowns";
import type { PickBout } from "../picks/picksModel";
import type { PostseasonGame } from "../picks/cfbPostseason";
import { footballEditorialFinal, matchEditorialPostseason, postseasonEditorialFinal } from "./homeFootballEditorial";
const kickoff = "2026-12-19T01:00:00Z";
const breakdown = { id:"cfp",title:"Indiana at BYU",venue:"",kickoffAt:kickoff,teams:[{name:"Indiana",aliases:["Indiana"]},{name:"BYU",aliases:["BYU"]}] } as FootballMatchupBreakdown;
const game: PostseasonGame = {id:"r2",contest:"cfp",position:2,label:"First round",kickoff_at:kickoff,team_a:"BYU Cougars",team_b:"Indiana Hoosiers",from_a:null,from_b:null,points:1,winner:"BYU Cougars",winner_score:31,loser_score:21};
describe("Home editorial final results", () => {
  it("matches actual CFP teams in reverse order and displays scores in editorial order", () => {
    expect(matchEditorialPostseason(breakdown,[game])).toBe(game);
    expect(postseasonEditorialFinal(breakdown,game,[game])).toEqual([21,31]);
    expect(matchEditorialPostseason(breakdown,[{...game,contest:"bowl"}])?.contest).toBe("bowl");
  });
  it("does not guess when matchups or scores are missing, stale or ambiguous", () => {
    expect(matchEditorialPostseason(breakdown,[{...game,kickoff_at:"2026-12-26T01:00:00Z"}])).toBeUndefined();
    expect(matchEditorialPostseason(breakdown,[game,{...game,id:"duplicate"}])).toBeUndefined();
    expect(postseasonEditorialFinal(breakdown,{...game,winner_score:null},[game])).toBeNull();
    expect(postseasonEditorialFinal(breakdown,{...game,winner:"Texas"},[game])).toBeNull();
  });
  it("uses the server final NFL score, not the spread or the kickoff clock", () => {
    const nfl = {...breakdown,teams:[{name:"Chicago Bears",aliases:["Chicago Bears"]},{name:"Buffalo Bills",aliases:["Buffalo Bills"]}]} as FootballMatchupBreakdown;
    const bout = {boutId:"bears-bills",weightClass:"NFL ATS",position:1,redFighterName:"Buffalo Bills",redFighterSlug:"buffalo-bills",blueFighterName:"Chicago Bears",blueFighterSlug:"chicago-bears",homeFinalScore:34,awayFinalScore:28,resultStatus:"red_win",redAmericanOdds:null,blueAmericanOdds:null,winnerFighterSlug:"buffalo-bills"} satisfies PickBout;
    expect(footballEditorialFinal(nfl,bout)).toEqual([28,34]);
    expect(footballEditorialFinal(nfl,{...bout,resultStatus:"pending"})).toBeNull();
    expect(footballEditorialFinal(nfl,{...bout,awayFinalScore:null})).toBeNull();
  });
});
