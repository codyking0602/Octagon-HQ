import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrownsCollectorRequests, CrownsWishlistButton, CrownsRequestInbox } from "./CrownsRequests";
import type { CrownsData } from "./crownsData";
import { notificationKinds, notificationSport } from "../notifications/notificationModel";
import { notificationDestination } from "../notifications/notificationDestination";

const mock=vi.hoisted(()=>({insert:vi.fn(),rpc:vi.fn(),rows:[] as unknown[]}));
vi.mock("../identity/IdentityProvider",()=>({useIdentity:()=>({profile:{id:"collector-a"}})}));
vi.mock("./crownsData",async importOriginal=>{
 const real=await importOriginal<typeof import("./crownsData")>();
 function query(table:string){
  const q={select:()=>q,order:()=>q,eq:()=>q,is:()=>q,insert:mock.insert,then:(ok:(value:unknown)=>unknown)=>Promise.resolve(ok({data:table==="profiles"?[{id:"collector-a",display_name:"Collector A"}]:mock.rows,error:null}))};
  return q;
 }
 return {...real,crownsClient:()=>({from:query,rpc:mock.rpc})};
});
const data={cards:[{id:1,subject_id:1,series_slug:"lunar",title:"Brian Orakpo",front_path:"front",back_path:"back",release_year:2026,subject_number:1,status:"finished"}],subjects:[{id:1,name:"Brian Orakpo"}],series:[{slug:"lunar",name:"Lunar",orientation:"portrait"}],variants:[{id:10,card_id:1,name:"Blue Moon",front_path:"vfront",back_path:"vback",serial_limit:1,status:"finished"}],templates:[],copies:[]} as unknown as CrownsData;
const props={data,urls:{front:"https://example.test/art.png"},onOpen:vi.fn()};
beforeEach(()=>{mock.rows=[];mock.insert.mockReset().mockResolvedValue({error:null});mock.rpc.mockReset().mockResolvedValue({error:null,data:50});});
afterEach(cleanup);
describe("Crowns private requests",()=>{
 it("wishes for the exact completed edition and shows confirmation only after save",async()=>{
   render(<MemoryRouter><CrownsWishlistButton card={data.cards[0]!} variant={data.variants[0]!}/></MemoryRouter>);
   fireEvent.click(await screen.findByRole("button",{name:/Add to wishlist/}));
   await waitFor(()=>expect(mock.insert).toHaveBeenCalledWith({profile_id:"collector-a",kind:"wishlist",card_id:1,variant_id:10}));
   expect(await screen.findByRole("button",{name:/On your wishlist/})).toBeDisabled();
 });
 it("submits a subject and optional note, without a design selection",async()=>{
   render(<MemoryRouter><CrownsCollectorRequests {...props} kind="subject"/></MemoryRouter>);
   await screen.findByText("No subject requests yet.");
   fireEvent.change(screen.getByRole("textbox",{name:"Subject name"}),{target:{value:"Michael Jordan"}});
   fireEvent.change(screen.getByRole("textbox",{name:"Optional note"}),{target:{value:"Classic would be cool"}});
   fireEvent.click(screen.getByRole("button",{name:"Send subject request"}));
   await waitFor(()=>expect(mock.insert).toHaveBeenCalledWith({profile_id:"collector-a",kind:"subject",subject_name:"Michael Jordan",note:"Classic would be cool"}));
   expect(await screen.findByText("Subject suggestion sent.")).toBeInTheDocument();
 });
 it("requires explicit receipt confirmation and preserves the requested numbered edition",async()=>{
   mock.rows=[{id:"request-a",profile_id:"collector-a",kind:"wishlist",card_id:1,variant_id:10,status:"pending"}];
   render(<MemoryRouter><CrownsRequestInbox {...props} focusId="request-a" onFulfilled={vi.fn()}/></MemoryRouter>);
   fireEvent.click(await screen.findByRole("button",{name:"Mark fulfilled"}));
   expect(mock.rpc).not.toHaveBeenCalled();
   fireEvent.click(screen.getByRole("button",{name:"Confirm received"}));
   await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith("crowns_fulfill_request",{p_request:"request-a",p_serial:1}));
 });
 it("recognizes an in-app Crowns notification and keeps its exact destination",()=>{
   const item={kind:"crowns_request_received" as const,route:"/crowns/my-cards?view=requests&request=request-a",title:"Crowns wishlist request",summary:"A collector wants a card"};
   expect(notificationKinds).toContain(item.kind);
   expect(notificationSport(item)).toBeNull();
   expect(notificationDestination(item)).toBe(item.route);
 });
});
