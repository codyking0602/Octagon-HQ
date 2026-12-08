import { describe,expect,it } from "vitest";
import { studioYear,studioSeriesOptions,studioPlanPatch,studioProduction,studioNextNumber } from "./crownsManagement";
import type { CrownsData,CrownsCard,CrownsSeries,CrownsVariant } from "./crownsData";
const series=["classic-base","showcase","supersonic","four-nations","focus","crown-jewel","the-one-the-only"].map((slug,i)=>({slug,name:slug,active:true,sort_order:i} as CrownsSeries));
const draft={id:1,subject_id:1,release_year:null,subject_number:null,series_slug:null,notes:"2027 POTENTIAL SUBJECT: Potential.",status:"planned",front_path:null,back_path:null} as CrownsCard;
const official={...draft,id:2,release_year:2027,series_slug:"classic-base",subject_number:3,notes:null};
const data={cards:[draft,official],series,subjects:[],variants:[],copies:[],templates:[]} as CrownsData;
describe("private Studio management",()=>{
 it("keeps closed and resting designs out of new annual assignments",()=>{
  expect(studioSeriesOptions(series,"2027").map(s=>s.slug)).toEqual(["classic-base","four-nations","focus"]);
  expect(studioSeriesOptions(series,"2026").map(s=>s.slug)).toEqual(["classic-base","showcase","supersonic"]);
  expect(()=>studioYear("2025")).toThrow();
 });
 it("creates a private draft before an explicit permanent number is assigned",()=>{
  const patch=studioPlanPatch(data,draft,"2028","classic-base","",false,false);
  expect(patch).toMatchObject({series_slug:"classic-base",notes:"2028 DESIGN DRAFT: Potential."});
  expect(patch.release_year).toBeUndefined();
  expect(studioNextNumber(data,"2027","classic-base")).toBe(4);
  expect(studioPlanPatch(data,draft,"2027","classic-base","4",true,true)).toMatchObject({release_year:2027,series_slug:"classic-base",subject_number:4,subject_match:true});
  expect(()=>studioPlanPatch(data,draft,"2027","classic-base","3",false,true)).toThrow(/reserved/);
  expect(()=>studioPlanPatch(data,official,"2028","classic-base","4",false,true)).toThrow(/permanent/);
 });
 it("never moves an artwork draft to a different year or design",()=>{
  const existing={...draft,series_slug:"classic-base",notes:"2027 DESIGN DRAFT: Potential.",front_path:"f.png"};
  expect(()=>studioPlanPatch(data,existing,"2028","classic-base","",false,false)).toThrow(/artwork/);
  expect(()=>studioPlanPatch(data,existing,"2027","four-nations","",false,false)).toThrow(/artwork/);
  expect(studioPlanPatch(data,existing,"2027","classic-base","4",false,true).subject_number).toBe(4);
 });
 it("does not mix faces from separate editions or count private drafts as numbered",()=>{
  const card={...official,front_path:"standard.png"};
  const variant={id:1,card_id:card.id,name:"Gold",front_path:null,back_path:"goldback.png",status:"designing"} as CrownsVariant;
  const d={...data,cards:[draft,card],variants:[variant]};
  expect(studioProduction(d,"2027").map(p=>p.complete)).toEqual([false]);
  expect(studioProduction({...d,variants:[{...variant,front_path:"goldfront.png",status:"printed"}]},"2027")[0]).toMatchObject({complete:true,printed:true});
 });
});
