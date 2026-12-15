import { expect, it } from "vitest";
import { accuracyRank, awards, group, raceNote } from "./seasonStats";
import type { SeasonEdition } from "./seasonRevealRepository";

const member={name:"A",id:"a",entered:5,correct:20,incorrect:5,wins:1,podiums:2,perfect:0,
  hits:1,locks:2,upset:{fighter:"Winner",odds:200,event:"One"},
  best:{title:"One",points:24,correct:6,incorrect:0}};
const edition:SeasonEdition={season:2026,official:12,total:21,start:"2026-09-07",race:[],standings:[],
  members:[member,{...member,id:"b",name:"B",correct:40,incorrect:10},
    {...member,id:"c",name:"C",entered:4,correct:25,incorrect:0,upset:null,best:null,hits:0},
    {...member,id:"d",name:"D",correct:24,incorrect:0,upset:null,best:null,hits:0}]};

it("weights group accuracy by decisions and recognizes every tie without qualifying small samples",()=>{
  expect(group(edition)).toEqual({correct:109,predictions:124,entered:19,perfect:0,hits:2,locks:8});
  expect(awards(edition).map(a=>a.people.map(m=>m.name))).toEqual([["A","B"],["A","B"],["A","B"]]);
  expect(edition.members.map(m=>accuracyRank(edition,m))).toEqual([1,1,null,null]);
  expect(awards({...edition,members:edition.members.slice(2)})).toEqual([]);
});
it("compares accuracy before rounding and preserves competition ranks",()=>{
  const rows=[member,{...member,correct:8001,incorrect:1999},{...member,correct:18,incorrect:7}];
  expect(rows.map(m=>accuracyRank({...edition,members:rows},m))).toEqual([2,1,3]);
});
it("describes a shared lead, outright lead, narrowing gap and actual change",()=>{
  const standings=edition.members.slice(0,2).map((m,i)=>({...m,rank:2-i,score:92+i}));
  const race=[[100,100],[100,96],[95,94],[92,93]].map(([a,b],i)=>({
    date:"2026-09-1"+i,title:"Event "+i,rows:[
      {id:"a",rank:a>=b?1:2,score:a,place:1},{id:"b",rank:b>=a?1:2,score:b,place:1},
    ].sort((x,y)=>x.rank-y.rank),
  }));
  expect(race.map((_,i)=>raceNote({...edition,race,standings},i))).toEqual([
    "A + B share the lead.","A takes the outright lead.","B closes the gap to 1.00 pts.","B moves into first.",
  ]);
});
