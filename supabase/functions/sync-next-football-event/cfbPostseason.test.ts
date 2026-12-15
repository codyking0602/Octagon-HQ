import {describe,it,expect,vi} from "vitest";
import {settleCfbPostseason} from "./cfbPostseason";
const kickoff="2026-12-15T22:30:00Z";
const row={id:"b1",contest:"bowl",position:1,kickoff_at:kickoff,team_a:"Kennesaw State Owls",team_b:"Tulsa Golden Hurricane",from_a:null,from_b:null,winner:null,source_event_id:null,winner_score:null,loser_score:null};
const event={id:"401",competitions:[{date:kickoff,status:{type:{completed:true}},competitors:[
 {homeAway:"home",score:"0",team:{displayName:"Kennesaw State Owls"}},
 {homeAway:"away",score:"31",team:{displayName:"Tulsa Golden Hurricane"}}
]}]};
function adminFor(game:Record<string,unknown>){
 const update=vi.fn();
 const query={eq:vi.fn(),is:vi.fn(),select:vi.fn().mockResolvedValue({data:[{id:"b1"}],error:null})};
 query.eq.mockReturnValue(query);query.is.mockImplementation((key:string)=>key==="winner_score"?Promise.resolve({error:null}):query);
 update.mockReturnValue(query);
 const admin={from:vi.fn().mockReturnValue({select:()=>({order:async()=>({data:[game],error:null})}),update})};
 return {admin,update,query};
}
describe("Postseason official scores",()=>{
 it("settles a neutral-site away winner with both verified scores",async()=>{
  const time=vi.spyOn(Date,"now").mockReturnValue(Date.parse("2026-12-16T05:00:00Z"));
  try{
   const {admin,update}=adminFor({...row});
   expect(await settleCfbPostseason(admin,async()=>[event])).toMatchObject({checked:1,finalized:1});
   expect(update).toHaveBeenCalledWith({winner:"Tulsa Golden Hurricane",source_event_id:"espn:401",winner_score:31,loser_score:0});
  }finally{time.mockRestore();}
 });
 it("backfills only the verified original result without regrading or accepting a different winner",async()=>{
  const time=vi.spyOn(Date,"now").mockReturnValue(Date.parse("2026-12-16T05:00:00Z"));
  try{
   const ok=adminFor({...row,winner:"Tulsa Golden Hurricane",source_event_id:"espn:401"});
   expect(await settleCfbPostseason(ok.admin,async()=>[event])).toMatchObject({finalized:0});
   expect(ok.update).toHaveBeenCalledWith({winner_score:31,loser_score:0});
   expect(ok.query.eq).toHaveBeenCalledWith("source_event_id","espn:401");
   for(const patch of [{winner:"Kennesaw State Owls"},{source_event_id:"espn:other"}]){
    const wrong=adminFor({...row,winner:"Tulsa Golden Hurricane",source_event_id:"espn:401",...patch});
    await settleCfbPostseason(wrong.admin,async()=>[event]);expect(wrong.update).not.toHaveBeenCalled();
   }
  }finally{time.mockRestore();}
 });
});
