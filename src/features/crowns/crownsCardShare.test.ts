import {expect,it} from "vitest";
import {crownsCardShare,resolveCrownsCardShare} from "./crownsCardShare";
import type {CrownsData} from "./crownsData";
const data = {cards:[{id:1,release_year:2026,subject_id:1,title:"Card",retired_at:null},{id:2,release_year:2027,subject_id:1,title:"Future",retired_at:null},{id:3,release_year:2026,subject_id:1,title:"Other",retired_at:null}],variants:[{id:5,card_id:1,name:"Gold"},{id:6,card_id:3,name:"Silver"}],series:[],subjects:[],templates:[],copies:[]} as unknown as CrownsData;
it("round trips exact standard and parallel links using only the released catalog",()=>{
 const card=data.cards[0]!,variant=data.variants[0]!;
 for(const edition of [undefined,variant]){
  const share=crownsCardShare(card,data,edition)!;
  expect(share.title).toContain("2026 CROWNS");
  expect(resolveCrownsCardShare(data,new URL(share.url,"https://the.hq-app.workers.dev").searchParams)).toEqual({card,variant:edition??null});
 }
});
it("rejects future releases, unknown or mismatched editions and malformed identifiers",()=>{
 expect(crownsCardShare(data.cards[1]!,data)).toBeUndefined();
 expect(crownsCardShare(data.cards[0]!,data,data.variants[1]!)).toBeUndefined();
 for(const query of ["card=2&edition=standard","card=1&edition=6","card=1&edition=999","card=1","card=1e0&edition=standard","card=999&edition=standard"]){
  expect(resolveCrownsCardShare(data,new URLSearchParams(query))).toBeNull();
 }
});
