import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrownsCollectors, SharedRushmore, CrownsProfileShowcase, type SharedCard } from "./CrownsCollectors";
import type { CrownsData } from "./crownsData";

const otherId="22222222-2222-2222-2222-222222222222";
const mock=vi.hoisted(()=>({members:[] as unknown[],cards:[] as unknown[],setting:null as {shared:boolean}|null,insert:vi.fn(),update:vi.fn(),load:vi.fn(),sign:vi.fn()}));
vi.mock("../identity/IdentityProvider",()=>({useIdentity:()=>({profile:{id:"11111111-1111-1111-1111-111111111111"}})}));
vi.mock("./crownsData",async importOriginal=>{
 const real=await importOriginal<typeof import("./crownsData")>();
 function query(table:string){
   let profile:string|undefined,normalized:string|undefined,one=false;
   const q={select:()=>q,eq:(k:string,v:string)=>{if(k==="profile_id")profile=v;if(k==="normalized_name")normalized=v;return q;},order:()=>q,maybeSingle:()=>{one=true;return q;},single:()=>{one=true;return q;},insert:mock.insert,update:mock.update,
   then:(ok:(value:unknown)=>unknown)=>{
     const all=table==="crowns_shared_collectors"?mock.members:table==="crowns_shared_cards"?mock.cards:[mock.setting].filter(Boolean);
     const list=all.filter((r:any)=>(!profile||table==="crowns_collector_visibility"||r.profile_id===profile)&&(!normalized||r.normalized_name===normalized));
     return Promise.resolve(ok({data:one?list[0]??null:list,error:null}));
   }};
   return q;
 }
 return {...real,crownsClient:()=>({from:query,rpc:()=>Promise.resolve({data:{can_view:true},error:null})}),loadCrowns:mock.load,signedCrownsImages:mock.sign};
});
const data={cards:[{id:1,subject_id:1,series_slug:"lunar",title:"Brian Orakpo",front_path:"front",back_path:"back",release_year:2026,subject_number:1,status:"finished"}],subjects:[{id:1,name:"Brian Orakpo"}],series:[{slug:"lunar",name:"Lunar",family:"eclipse",orientation:"portrait"}],variants:[{id:10,card_id:1,name:"Blue Moon",front_path:"vfront",back_path:"vback",serial_limit:1,status:"finished"}],templates:[],copies:[]} as unknown as CrownsData;
const urls={vfront:"https://example.test/parallel.png",vback:"https://example.test/back.png"};
const collector={profile_id:otherId,display_name:"Collector B",normalized_name:"COLLECTOR B",initials:"CB",card_count:1,rushmore_count:1};
const row:SharedCard={profile_id:otherId,copy_id:50,card_id:1,variant_id:10,serial_number:1,rushmore_slot:3};
beforeEach(()=>{mock.members=[];mock.cards=[];mock.setting=null;mock.load.mockReset().mockResolvedValue(data);mock.sign.mockReset().mockResolvedValue(urls);mock.insert.mockReset();mock.update.mockReset();});
afterEach(cleanup);
describe("Crowns collector profiles",()=>{
 it("defaults to private and never invents a shared collector",async()=>{
   render(<MemoryRouter><CrownsCollectors data={data} urls={urls} onOpen={vi.fn()} collectorId={null} onSelect={vi.fn()}/></MemoryRouter>);
   await screen.findByText("No collectors have shared their collection yet.");
   expect(screen.getByRole("switch",{name:"Share my collection"})).toHaveAttribute("aria-checked","false");
 });
 it("opens the exact shared parallel from its original Rushmore slot",()=>{
   const open=vi.fn();
   render(<SharedRushmore data={data} urls={urls} onOpen={open} rows={[row]}/>);
   expect(screen.getAllByText(/Slot [124]/)).toHaveLength(3);
   const button=screen.getByRole("button",{name:/View Brian Orakpo.*Blue Moon.*1\/1/});
   expect(button.querySelector("img")?.getAttribute("src")).toBe(urls.vfront);
   fireEvent.click(button);expect(open).toHaveBeenCalledWith(1,10);
 });
 it("does not open a private or unavailable collector deep link",async()=>{
   mock.cards=[row];const open=vi.fn();
   render(<MemoryRouter><CrownsCollectors data={data} urls={urls} onOpen={open} collectorId={otherId} onSelect={vi.fn()}/></MemoryRouter>);
   await screen.findByText("This collection is private or unavailable.");
   expect(screen.queryByRole("button",{name:/View Brian Orakpo/})).toBeNull();
 });
 it("displays exact shared artwork and the full collection link on the HQ profile",async()=>{
   mock.members=[collector];mock.cards=[row];
   render(<MemoryRouter><CrownsProfileShowcase displayName="Collector B" isOwnProfile={false}/></MemoryRouter>);
   expect(await screen.findByRole("button",{name:/View Brian Orakpo.*Blue Moon/})).toBeInTheDocument();
   expect(screen.getByRole("link",{name:/View full collection/})).toHaveAttribute("href","/crowns/my-cards?view=collectors&collector="+otherId);
   expect(mock.load).toHaveBeenCalledWith(false);
 });
 it("keeps the profile section absent for a member who has not opted in",async()=>{
   render(<MemoryRouter><CrownsProfileShowcase displayName="Collector B" isOwnProfile={false}/></MemoryRouter>);
   await waitFor(()=>expect(screen.queryByLabelText("Crowns collector profile")).toBeNull());
   expect(mock.load).not.toHaveBeenCalled();
 });
});
