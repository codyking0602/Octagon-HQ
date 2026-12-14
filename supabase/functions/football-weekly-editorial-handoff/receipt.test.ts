import { describe, expect, it } from "vitest";
import { verifyEditorialStaging, verifyEditorialPreparation } from "./receipt";
const player={id:"p1",name:"Fixture Player",team:"Fixture School",position:"QB"};
const game={id:"g1",away_team:"Away",home_team:"Home",kickoff_at:"2026-12-20T19:20:00-06:00"};
const players=[player,...Array.from({length:4},(_,i)=>({...player,id:"p"+(i+2)}))];
const games=[game,...Array.from({length:4},(_,i)=>({...game,id:"g"+(i+2)}))];
function fixture(spotlightOnly=false) {
  const sport=spotlightOnly?"cfb":"nfl";
  const candidates={players,games:spotlightOnly?[]:games};
  const choice={player,game:spotlightOnly?null:game,selected_at:"2026-12-15T04:00:00Z"};
  const preparation={spotlight:{name:player.name,highlight_url:"https://youtu.be/example1234"},game:choice.game,editorial:{source_urls:["https://example.com/a","https://example.org/b"],breakdown:spotlightOnly?null:{setup:["Fixture"],things:[],bottom_line:"Fixture"}}};
  const manifest={week_of:"2026-12-15",sport,candidates,selection:{player_id:"p1",game_id:spotlightOnly?null:"g1"},preparation};
  const saved={week_of:manifest.week_of,proposals:{[sport]:candidates},choices:{[sport]:choice},[sport+"_spotlight"]:preparation.spotlight,[sport+"_game_of_week"]:preparation.game,production:{[sport]:{...preparation.editorial,player_id:"p1",game_id:manifest.selection.game_id,prepared_at:"2026-12-15T04:01:00Z"}}};
  return {manifest,saved,sport};
}
describe("signed Football editorial canonical readback",()=>{
  it("accepts the exact NFL and explicit CFB Spotlight-only receipts",()=>{
    for (const only of [false,true]) {
      const {manifest,saved}=fixture(only);
      expect(verifyEditorialStaging(manifest,saved)).toEqual({staged_players:5,staged_games:only?0:5,selection_recorded:true});
      expect(verifyEditorialPreparation(manifest,saved)).toBe(true);
    }
  });
  it("does not claim selection for a proposals-only handoff",()=>{
    const {manifest,saved}=fixture();
    const {selection,preparation,...proposal}=manifest;
    expect(verifyEditorialStaging(proposal,saved).selection_recorded).toBe(false);
  });
  it("rejects stale or truncated shortlists and a different saved choice",()=>{
    const {manifest,saved,sport}=fixture();
    expect(()=>verifyEditorialStaging(manifest,{...saved,week_of:"2026-12-08"})).toThrow();
    expect(()=>verifyEditorialStaging(manifest,{...saved,proposals:{[sport]:{players:players.slice(1),games}}})).toThrow();
    expect(()=>verifyEditorialStaging(manifest,{...saved,choices:{[sport]:{player:players[1],game,selected_at:"2026-12-15T04:00:00Z"}}})).toThrow();
  });
  it("does not confuse a prepared timestamp with the correct published facts",()=>{
    const {manifest,saved,sport}=fixture();
    expect(()=>verifyEditorialPreparation(manifest,{...saved,[sport+"_spotlight"]:{...manifest.preparation.spotlight,highlight_url:"https://youtu.be/wrongvideo1"}})).toThrow();
    expect(()=>verifyEditorialPreparation(manifest,{...saved,production:{[sport]:{...saved.production[sport],game_id:"g2"}}})).toThrow();
    expect(()=>verifyEditorialPreparation(manifest,{...saved,production:{[sport]:{...saved.production[sport],source_urls:[]}}})).toThrow();
  });
});
