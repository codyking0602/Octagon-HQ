import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrownsCollectors, SharedRushmore, CrownsProfileShowcase, type SharedCard } from "./CrownsCollectors";
import type { CrownsData } from "./crownsData";

const otherId="22222222-2222-2222-2222-222222222222";
const mock=vi.hoisted(()=>({members:[] as unknown[],cards:[] as unknown[],load:vi.fn(),sign:vi.fn()}));
vi.mock("../identity/IdentityProvider",()=>({useIdentity:()=>({profile:{id:"11111111-1111-1111-1111-111111111111"}})}));
vi.mock("./crownsData",async importOriginal=>{
 const real=await importOriginal<typeof import("./crownsData")>();
 function query(table:string){
   let profile:string|undefined,normalized:string|undefined,one=false;
   const q={select:()=>q,eq:(k:string,v:string)=>{if(k==="profile_id")profile=v;if(k==="normalized_name")normalized=v;return q;},order:()=>q,maybeSingle:()=>{one=true;return q;},single:()=>{one=true;return q;},
   then:(ok:(value:unknown)=>unknown)=>{
     const all=table==="crowns_shared_collectors"?mock.members:table==="crowns_shared_cards"?mock.cards:[];
     const list=all.filter((r:any)=>(!profile||r.profile_id===profile)&&(!normalized||r.normalized_name===normalized));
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
beforeEach(()=>{mock.members=[];mock.cards=[];mock.load.mockReset().mockResolvedValue(data);mock.sign.mockReset().mockResolvedValue(urls);});
afterEach(cleanup);
describe("Crowns collector profiles",()=>{
 it("lists collectors automatically with no sharing switch",async()=>{
   mock.members=[collector];
   render(<MemoryRouter><CrownsCollectors data={data} urls={urls} onOpen={vi.fn()} collectorId={null} onSelect={vi.fn()}/></MemoryRouter>);
   await screen.findByRole("button",{name:/Collector B/});
   expect(screen.queryByRole("switch")).toBeNull();
 });
 it("opens the exact shared parallel from its original Rushmore slot",()=>{
   const open=vi.fn();
   render(<SharedRushmore data={data} urls={urls} onOpen={open} rows={[row]}/>);
   expect(screen.getAllByText(/Slot [124]/)).toHaveLength(3);
   const button=screen.getByRole("button",{name:/View Brian Orakpo.*Blue Moon.*1\/1/});
   expect(button.querySelector("img")?.getAttribute("src")).toBe(urls.vfront);
   fireEvent.click(button);expect(open).toHaveBeenCalledWith(1,10,1);
 });
 it("does not open an unavailable collector deep link",async()=>{
   mock.cards=[row];const open=vi.fn();
   render(<MemoryRouter><CrownsCollectors data={data} urls={urls} onOpen={open} collectorId={otherId} onSelect={vi.fn()}/></MemoryRouter>);
   await screen.findByText("This collection is unavailable.");
   expect(screen.queryByRole("button",{name:/View Brian Orakpo/})).toBeNull();
 });
 it("displays exact shared artwork and the full collection link on the HQ profile",async()=>{
   mock.members=[collector];mock.cards=[row];
   render(<MemoryRouter><CrownsProfileShowcase displayName="Collector B" isOwnProfile={false}/></MemoryRouter>);
   expect(await screen.findByRole("button",{name:/View Brian Orakpo.*Blue Moon/})).toBeInTheDocument();
   expect(screen.getByRole("link",{name:/View full collection/})).toHaveAttribute("href","/crowns/my-cards?view=collectors&collector="+otherId);
   expect(mock.load).toHaveBeenCalledWith(false);
 });
 it("keeps the profile section absent when a member is unavailable",async()=>{
   render(<MemoryRouter><CrownsProfileShowcase displayName="Collector B" isOwnProfile={false}/></MemoryRouter>);
   await waitFor(()=>expect(screen.queryByLabelText("Crowns collector profile")).toBeNull());
   expect(mock.load).not.toHaveBeenCalled();
 });
});

it("uses the shared collector vault with exact editions and no invented acquisition dates",async()=>{
  mock.members=[collector];mock.cards=[row];const open=vi.fn();
  render(<MemoryRouter><CrownsCollectors data={data} urls={urls} onOpen={open} collectorId={otherId} onSelect={vi.fn()}/></MemoryRouter>);
  const vault=await screen.findByRole("region",{name:"The CROWNS Showcase"});
  expect(vault).toHaveTextContent("1 card owned");
  const button=Array.from(vault.querySelectorAll("button")).find(b=>b.getAttribute("aria-label")?.startsWith("View Brian Orakpo"))!;
  expect(button).toHaveAttribute("data-finish","unique");
  fireEvent.click(button);
  expect(open).toHaveBeenCalledWith(1,10,1);
  fireEvent.click(screen.getByRole("button",{name:"Sort & filter"}));
  expect(screen.queryByRole("option",{name:"Newest owned"})).toBeNull();
});
