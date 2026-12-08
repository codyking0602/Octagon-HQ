import {fireEvent,render,screen,within} from "@testing-library/react";
import {useState} from "react";
import {describe,it,expect,vi} from "vitest";
import {CfpBracket} from "./CfpBracket";
import {changeBracket,type PostseasonGame,type PostseasonPicks} from "./cfbPostseason";
import {cfpSlots,cfpInitialRound} from "./cfpBracketPresentation";
const game=(id:string,position:number,points:number,team_a:string|null,team_b:string|null,from_a:string|null=null,from_b:string|null=null,label=id):PostseasonGame=>({id,position,points,team_a,team_b,from_a,from_b,label,contest:"cfp",kickoff_at:"2026-12-19T01:00:00Z",winner:null});
const games=[
 game("r1",1,1,"Texas Longhorns","Boise State Broncos"),game("r2",2,1,"BYU Cougars","Indiana Hoosiers"),game("r3",3,1,"Tennessee Volunteers","Iowa Hawkeyes"),game("r4",4,1,"Miami Hurricanes","Texas Tech Red Raiders"),
 game("q1",5,2,"Wake Forest Demon Deacons",null,null,"r1","Rose Bowl"),game("q2",6,2,"Georgia Bulldogs",null,null,"r2","Peach Bowl"),game("q3",7,2,"Notre Dame Fighting Irish",null,null,"r3","Cotton Bowl"),game("q4",8,2,"Utah Utes",null,null,"r4","Fiesta Bowl"),
 game("s1",9,4,null,null,"q1","q2","Orange Bowl"),game("s2",10,4,null,null,"q3","q4","Sugar Bowl"),game("f",11,8,null,null,"s1","s2","National Championship"),
];
const full={r1:"Texas Longhorns",r2:"Indiana Hoosiers",r3:"Tennessee Volunteers",r4:"Miami Hurricanes",q1:"Texas Longhorns",q2:"Georgia Bulldogs",q3:"Tennessee Volunteers",q4:"Utah Utes",s1:"Texas Longhorns",s2:"Utah Utes",f:"Texas Longhorns"};
function Harness({initial={},locked=false,onSave=vi.fn(),schedule=games}:{initial?:PostseasonPicks;locked?:boolean;onSave?:(p:PostseasonPicks)=>void;schedule?:PostseasonGame[]}){
 const [picks,setPicks]=useState(initial);
 return <CfpBracket games={schedule} picks={picks} saved={initial} locked={locked} saving={false} visible onPick={(id,team)=>setPicks(prev=>changeBracket(schedule,prev,id,team))} onSave={()=>onSave(picks)}/>;
}
describe("CFP round experience",()=>{
 it("shows one round at a time and fixed slots for projected teams",()=>{
  render(<Harness/>);
  expect(screen.getByRole("button",{name:"Texas Longhorns — No. 5 vs No. 12"})).toBeEnabled();
  expect(screen.queryByRole("article",{name:"Rose Bowl"})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Quarterfinals"}));
  const rose=screen.getByRole("article",{name:"Rose Bowl"});
  expect(within(rose).getByRole("button",{name:"Wake Forest Demon Deacons — Rose Bowl"})).toBeDisabled();
  expect(within(rose).getByLabelText("Winner of No. 5 vs No. 12 pending")).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"SAVE BRACKET"})).toBeDisabled();
 });
 it("builds all 11 selections across the rounds and saves the exact canonical keys",()=>{
  const onSave=vi.fn();render(<Harness onSave={onSave}/>);
  for(const label of ["Texas Longhorns — No. 5 vs No. 12","Indiana Hoosiers — No. 8 vs No. 9","Tennessee Volunteers — No. 6 vs No. 11","Miami Hurricanes — No. 7 vs No. 10"])fireEvent.click(screen.getByRole("button",{name:label}));
  fireEvent.click(screen.getByRole("button",{name:"Quarterfinals"}));
  for(const label of ["Texas Longhorns — Rose Bowl","Georgia Bulldogs — Peach Bowl","Tennessee Volunteers — Cotton Bowl","Utah Utes — Fiesta Bowl"])fireEvent.click(screen.getByRole("button",{name:label}));
  fireEvent.click(screen.getByRole("button",{name:"Semifinals"}));
  fireEvent.click(screen.getByRole("button",{name:"Texas Longhorns — Orange Bowl"}));fireEvent.click(screen.getByRole("button",{name:"Utah Utes — Sugar Bowl"}));
  fireEvent.click(screen.getByRole("button",{name:"Championship"}));
  fireEvent.click(screen.getByRole("button",{name:"Texas Longhorns — National Championship"}));
  expect(screen.getByText("11/11 PICKS")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"SAVE BRACKET"}));expect(onSave).toHaveBeenCalledWith(full);
  fireEvent.click(screen.getByRole("button",{name:"First round"}));fireEvent.click(screen.getByRole("button",{name:"Boise State Broncos — No. 5 vs No. 12"}));
  expect(screen.getByText("8/11 PICKS")).toBeInTheDocument();expect(screen.getByRole("button",{name:"SAVE BRACKET"})).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:"Championship"}));expect(screen.getByLabelText("Winner of Orange Bowl pending")).toBeInTheDocument();
 });
 it("shows a green confirmation state only for the unchanged saved bracket",()=>{
  render(<Harness initial={full}/>);
  const saved=screen.getByRole("button",{name:"✓ SAVED"});
  expect(saved).toBeDisabled();
  expect(saved).toHaveClass("is-saved");
  expect(screen.getByText("✓ All picks saved")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Utah Utes — National Championship"}));
  const save=screen.getByRole("button",{name:"SAVE BRACKET"});
  expect(save).toBeEnabled();
  expect(save).not.toHaveClass("is-saved");
  fireEvent.click(screen.getByRole("button",{name:"Texas Longhorns — National Championship"}));
  expect(screen.getByRole("button",{name:"✓ SAVED"})).toHaveClass("is-saved");
 });
 it("preserves saved predictions after lock even when actual advancement differs",()=>{
  const schedule=games.map(g=>g.id==="r1"?{...g,winner:"Boise State Broncos"}:g);
  render(<Harness initial={full} locked schedule={schedule}/>);
  fireEvent.click(screen.getByRole("button",{name:"Quarterfinals"}));const rose=screen.getByRole("article",{name:"Rose Bowl"});
  expect(within(rose).getByRole("button",{name:"Texas Longhorns — Rose Bowl"})).toBeDisabled();
  expect(within(rose).getByText("Actual matchup: Wake Forest vs Boise State")).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"SAVE BRACKET"})).not.toBeInTheDocument();
  expect(cfpSlots(schedule[4],schedule,full)[1]).toMatchObject({team:"Texas Longhorns",actualTeam:"Boise State Broncos"});
  expect(cfpInitialRound(games,full,false)).toBe("final");
 });
});
