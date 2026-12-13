import {describe,expect,it,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {cupStandings} from "./nbaCupStandings";
import {NbaCupConclusion} from "./NbaCupConclusion";
import {NbaCupLockedView} from "./NbaCupLockedView";
import {normalizeCupScoreFeed} from "./nbaCupScoresRepository";
import {serveNbaCupScoreboard} from "../../../worker/nbaCupScoreboard";
import {parseOfficialNbaCupKnockout} from "../../../worker/nbaCupNbaSchedule";

const results={E1:"BOS",E2:"ATL",W1:"SAS",W2:"MEM",ES:"BOS",WS:"SAS",F:"BOS"};
const members=[
  {profile_id:"a",display_name:"Ana",picks:{EA:"DET",EC:"BOS"}},
  {profile_id:"b",display_name:"Bea",picks:{EA:"DET",WC:"SAS"}},
  {profile_id:"c",display_name:"Cy",picks:{EA:"DET"}},
];
const entries=members.slice(0,2).map(({profile_id,display_name})=>({profile_id,profiles:{display_name},picks:results}));
const props={results,standings:cupStandings(members,entries,results),profileId:"a",loading:false,failed:false};

describe("Cup conclusion",()=>{
  it("retains the title and final score when the NBA schedule rolls over",async()=>{
    vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("offline")));
    try{
      const response=await serveNbaCupScoreboard(new URL("https://example.org/api/nba/cup-2026-scoreboard"));
      const feed=normalizeCupScoreFeed(await response.json());
      expect(feed.knockoutResults).toEqual(results);
      expect(feed.finalScoreByTeam).toEqual({BOS:94,SAS:84});
      const html=renderToStaticMarkup(<NbaCupConclusion {...props} scores={feed.finalScoreByTeam} standings={cupStandings(members,entries.slice(0,1),results)}/>);
      expect(html).toContain("Boston Celtics");
      expect(html).toContain("94");
      expect(html).toContain("84");
      expect(html).toContain("PICKS CHAMPION</small><strong>Ana</strong>");
      expect(html).toContain("No pick");
    }finally{vi.unstubAllGlobals();}
  });
  it("ranks both stages once, credits wildcards and shares first place without a name tiebreak",()=>{
    const rows=cupStandings(members,entries,results);
    expect(rows.map(row=>[row.rank,row.total])).toEqual([["T-1",77],["T-1",77],["3",5]]);
    expect(cupStandings([],entries,results)[0]).toMatchObject({display_name:"Ana",total:70});
    const html=renderToStaticMarkup(<NbaCupConclusion {...props}/>);
    expect(html).toContain("CO-CHAMPIONS");
    expect(html).toContain("Ana &amp; Bea");
    expect(html).toContain("YOUR RANK");
  });
  it("withholds the group award on missing, failed or empty entries",()=>{
    for(const state of [{loading:true},{failed:true},{standings:[]}]){
      const html=renderToStaticMarkup(<NbaCupConclusion {...props} {...state}/>);
      expect(html).not.toContain("THE HQ · PICKS");
      expect(html).not.toContain("FINAL STANDINGS");
    }
  });
  it("keeps the active bracket until there is a coherent winner and then archives it",()=>{
    vi.useFakeTimers();
    try{
      vi.setSystemTime(new Date("2026-12-12T18:00:00Z"));
      for(const F of [undefined,"MEM","BOS"]){
        const feed=normalizeCupScoreFeed({source:"NBA+ESPN",events:[],knockoutResults:{...results,F},finalScoreByTeam:{BOS:84,SAS:84}});
        expect(feed.finalScoreByTeam).toBeUndefined();
        const html=renderToStaticMarkup(<NbaCupLockedView {...props} members={members} picks={{}} error="" bracket="ACTIVE BRACKET" scoreFeed={feed}/>);
        expect(html.includes("ACTIVE BRACKET")).toBe(F!=="BOS");
        expect(html.includes("KNOCKOUT RESULTS")).toBe(F==="BOS");
        expect(html).toContain("GROUP STAGE RESULTS");
      }
    }finally{vi.useRealTimers();}
  });
  it.each([[2,91],[3,94],[3," "],[3,null]])("rejects live or indecisive scores (%s, %s)",(status,score)=>{
    const game=(day:string,away:string,home:string)=>({gameCode:"202612"+day+"/"+away+home,gameStatus:3,
      awayTeam:{teamTricode:away,score:94},homeTeam:{teamTricode:home,score:84}});
    const final=game("11","BOS","SAS");
    const games=[game("04","PHI","ATL"),game("04","SAS","DAL"),game("05","BOS","DET"),game("05","MEM","POR"),
      game("08","BOS","PHI"),game("08","SAS","MEM"),{...final,gameStatus:status,homeTeam:{...final.homeTeam,score}}];
    const parsed=parseOfficialNbaCupKnockout({leagueSchedule:{seasonYear:"2026-27",gameDates:[{games}]}});
    expect(parsed.ES).toBe("BOS");
    expect(parsed.WS).toBe("SAS");
    expect(parsed.F).toBeUndefined();
  });
});
