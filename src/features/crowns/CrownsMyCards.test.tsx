import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CrownsData } from "./crownsData";
import { CrownsMyCards } from "./CrownsMyCards";

const mock=vi.hoisted(()=>({copies:[] as unknown[],slots:[] as unknown[],upsert:vi.fn(),profile:"collector-a"}));
vi.mock("../identity/IdentityProvider",()=>({useIdentity:()=>({profile:{id:mock.profile}})}));
vi.mock("./crownsData",async importOriginal=>{
  const real=await importOriginal<typeof import("./crownsData")>();
  return {...real,crownsClient:()=>({from:(table:string)=>{
    if(table==="crowns_collection_cards")return {select:()=>({eq:()=>({order:()=>({order:()=>Promise.resolve({data:mock.copies,error:null})})})})};
    if(table==="crowns_rushmore")return {select:()=>({eq:()=>Promise.resolve({data:mock.slots,error:null})}),upsert:mock.upsert};
    throw new Error("Unexpected table "+table);
  }})};
});
const catalog={cards:[{id:1,subject_id:1,series_slug:"lunar",title:null,front_path:"standard-front",back_path:"standard-back",release_year:2026,status:"finished"}],
  subjects:[{id:1,name:"Brian Orakpo"}],series:[{slug:"lunar",name:"Lunar",orientation:"portrait"}],
  variants:[{id:10,card_id:1,name:"Blue Moon",front_path:"variant-front",back_path:"variant-back",serial_limit:1,status:"finished"}],templates:[],copies:[]} as unknown as CrownsData;
const owned={copy_id:50,profile_id:"collector-a",card_id:1,variant_id:10,serial_number:1,confirmed_at:"2026-12-13"};
const urls={"standard-front":"https://example.test/standard.png","variant-front":"https://example.test/variant.png"};
function mount(onOpen=vi.fn()){return render(<MemoryRouter><CrownsMyCards data={catalog} urls={urls} owner={false} onOpen={onOpen}/></MemoryRouter>);}
beforeEach(()=>{mock.copies=[];mock.slots=[];mock.upsert.mockReset().mockResolvedValue({error:null});});
afterEach(cleanup);
describe("Crowns personal collection",()=>{
  it("does not infer physical ownership from catalog artwork",async()=>{
    mount();await screen.findByText("No confirmed cards yet.");
    expect(screen.getByText("0 cards owned")).toBeInTheDocument();
    expect(screen.queryByText("Manage ownership")).toBeNull();
    expect(screen.getByRole("button",{name:"Edit"})).toBeDisabled();
    expect(screen.getAllByText(/Slot [1-4]/)).toHaveLength(4);
  });
  it("opens the exact owned parallel and saves a Rushmore slot",async()=>{
    mock.copies=[owned];const open=vi.fn();mount(open);
    const card=await screen.findByRole("button",{name:/View Brian Orakpo.*Blue Moon/});
    fireEvent.click(card);expect(open).toHaveBeenCalledWith(1,10);
    expect(card.querySelector("img")?.getAttribute("src")).toBe(urls["variant-front"]);
    fireEvent.click(screen.getByRole("button",{name:"Edit"}));
    fireEvent.change(screen.getByRole("combobox",{name:"Mount Rushmore slot 1"}),{target:{value:"50"}});
    await waitFor(()=>expect(mock.upsert).toHaveBeenCalledWith({profile_id:"collector-a",slot:1,copy_id:50},{onConflict:"profile_id,slot"}));
    await waitFor(()=>expect(screen.getAllByRole("button",{name:/View Brian Orakpo.*Blue Moon/})).toHaveLength(2));
    const other=screen.getByRole("combobox",{name:"Mount Rushmore slot 2"});
    expect(other.querySelector("option[value='50']")).toBeDisabled();
  });
});
