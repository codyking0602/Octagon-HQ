import {describe,it,expect} from "vitest";
import {CFP_LOCK_AT,type PostseasonGame,type PostseasonPicks} from "./cfbPostseason";
import {cfpRace,eligibility} from "./cfpRace";

// Independent bracket oracle. A mask selects one side per game in a fixed
// 12-school field. Filtering all 2,048 masks also checks shared paths.
const slots=[["A","B"],["C","D"],["E","F"],["G","H"],["I",0],["J",1],["K",2],["L",3],[4,5],[6,7],[8,9]];
const weights=[1,1,1,1,2,2,2,2,4,4,8];
const key=(i:number)=>"g"+i;
function fill(mask:number) {
  const picks:PostseasonPicks={};
  slots.forEach((pair,i)=>{
    const side=pair[mask>>i&1];
    picks[key(i)]=typeof side==="number" ? picks[key(side)] : side;
  });
  return picks;
}
const all=Array.from({length:2048},(_,i)=>fill(i));
const score=(p:PostseasonPicks,w:PostseasonPicks)=>weights.reduce((n,v,i)=>n+(p[key(i)]===w[key(i)] && w[key(i)] ? v : 0),0);
function snapshot(winners:PostseasonPicks,entries:PostseasonPicks[]) {
  const games:PostseasonGame[]=slots.map(([a,b],i)=>({
    id:key(i),label:"Game "+i,contest:"cfp",points:weights[i],position:i+1,
    kickoff_at:new Date(CFP_LOCK_AT).toISOString(),winner:winners[key(i)]??null,
    team_a:typeof a==="string"?a:null,team_b:typeof b==="string"?b:null,
    from_a:typeof a==="number"?key(a):null,from_b:typeof b==="number"?key(b):null,
  }));
  return {games,picks:entries[0]??{},server_now:new Date(CFP_LOCK_AT).toISOString(),
    standings:entries.map((p,i)=>({profile_id:String(i),display_name:"Player "+i,points:score(p,winners),
      settled:0,contest:"cfp" as const,completed:Object.keys(p).length,revealed_picks:p}))};
}

describe("The Road to the Title",()=>{
  it("agrees with an independent exhaustive oracle at every stage, including correlated, partial and duplicate entries",()=>{
    const entries=[fill(2047),fill(1041),fill(0),fill(216),fill(216),fill(1231),{g0:"B",g1:"C"}];
    for (const count of [0,1,2,3,4,5,6,7,8,9,10,11]) {
      const w=Object.fromEntries(Object.entries(fill(1234)).slice(0,count));
      const input=snapshot(w,entries);
      const race=cfpRace(input)!;
      const possible=all.filter(outcome=>Object.keys(w).every(id=>w[id]===outcome[id]));
      const results=possible.map(outcome=>entries.map(p=>score(p,outcome)));
      expect(race.finishes.length).toBe(2**(11-count));
      expect(new Set(race.finishes.map(f=>JSON.stringify(f.results)))).toEqual(new Set(possible.map(p=>JSON.stringify(p))));
      for(const r of race.entrants) {
        const i=Number(r.profile_id);
        const first=results.filter(scores=>scores[i]===Math.max(...scores));
        const solo=first.filter(scores=>scores.filter(s=>s===scores[i]).length===1).length;
        expect([r.maximum,r.solo,r.shared]).toEqual([Math.max(...results.map(s=>s[i])),solo,first.length-solo]);
      }
      expect(race.rounds.filter(r=>r.closed)).toHaveLength([4,8,10,11].filter(n=>n<=count).length);
      expect(input).toEqual(snapshot(w,entries));
    }
  });
  it("a lost first-round champion costs 15 available points and a shared title pick cannot erase a gap",()=>{
    const pick=fill(16);
    expect(pick.g10).toBe("A");
    expect(cfpRace(snapshot({g0:"B"},[pick]))!.entrants[0].maximum).toBe(13);
    const w=Object.fromEntries(Object.entries(fill(0)).slice(0,10));
    const race=cfpRace(snapshot(w,[fill(0),fill(1)]))!;
    expect(race.entrants[1].maximum).toBeGreaterThan(race.entrants[0].points);
    expect(eligibility(race.entrants[1],2,false)).toBe("Eliminated");
    expect(eligibility(race.entrants[0],2,false)).toBe("Clinched");
  });
  it("exposes both title outcomes, shared firsts and competition ranks",()=>{
    const final=fill(0);
    const input=snapshot(final,[final,final,fill(1024)]);
    const end=cfpRace(input)!;
    expect(end.entrants.map(r=>r.rank)).toEqual([1,1,3]);
    expect(end.finishes[0].winners).toEqual(["0","1"]);
    expect(end.entrants[0].points).toBe(28);
    expect(eligibility(end.entrants[0],1,true)).toBe("Co-champion");
    const w={...final};delete w.g10;
    const last=cfpRace(snapshot(w,[final,final,fill(1024)]))!;
    expect(last.finishes.map(f=>f.winners)).toEqual([["0","1"],["2"]]);
    expect(eligibility(last.entrants[1],2,false)).toBe("Tie only");
    expect(last.entrants[2].solo).toBe(1);
  });
  it("does not award by elapsed time, assume entry details, or reveal before server lock",()=>{
    const input=snapshot({},[fill(0)]);
    expect(cfpRace({...input,server_now:new Date(CFP_LOCK_AT-1).toISOString()})).toBeNull();
    expect(cfpRace({...input,server_now:"bad"})).toBeNull();
    expect(cfpRace({...input,games:input.games.slice(1)})).toBeNull();
    expect(cfpRace({...input,standings:[{...input.standings[0],revealed_picks:{}}]})).toBeNull();
    expect(cfpRace({...input,standings:[{...input.standings[0],points:3}]})).toBeNull();
    expect(cfpRace(snapshot({g0:"D"},[fill(0)]))).toBeNull();
    expect(cfpRace(snapshot({g4:"I"},[fill(0)]))).toBeNull();
    expect(cfpRace(snapshot({},[]))!.finishes).toHaveLength(0);
    const w=fill(0); delete w.g10;
    const delayed=snapshot(w,[fill(0)]);
    delayed.server_now="2027-02-01T03:00:00Z";
    expect(cfpRace(delayed)!.complete).toBe(false);
    expect(cfpRace(delayed)!.pending).toHaveLength(1);
  });
});
