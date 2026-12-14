import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CrownsData } from "./crownsData";
import { CrownsMyCards } from "./CrownsMyCards";
import { CrownsAdminMenu } from "./CrownsAdminMenu";

const mock=vi.hoisted(()=>({copies:[] as unknown[],slots:[] as unknown[],slotError:false,upsert:vi.fn(),profile:"collector-a"}));
vi.mock("../identity/IdentityProvider",()=>({useIdentity:()=>({profile:{id:mock.profile}})}));
vi.mock("./crownsData",async importOriginal=>{
  const real=await importOriginal<typeof import("./crownsData")>();
  return {...real,crownsClient:()=>({from:(table:string)=>{
    if(table==="crowns_collection_cards")return {select:()=>({eq:()=>({order:()=>({order:()=>Promise.resolve({data:mock.copies,error:null})})})})};
    if(table==="crowns_rushmore")return {select:()=>({eq:()=>Promise.resolve({data:mock.slots,error:mock.slotError ? {message:"Favorites offline"} : null})}),upsert:mock.upsert};
    if(table==="profiles")return {select:()=>Object.assign(Promise.resolve({data:[{id:mock.profile,display_name:"Collector A"}],error:null}),{order:()=>Promise.resolve({data:[{id:mock.profile,display_name:"Collector A"}],error:null})})};
    if(table==="crowns_requests")return {select:()=>({order:()=>Promise.resolve({data:[],error:null})})};
    throw new Error("Unexpected table "+table);
  }})};
});
const catalog={cards:[{id:1,subject_id:1,series_slug:"lunar",title:null,front_path:"standard-front",back_path:"standard-back",release_year:2026,status:"finished"}],
  subjects:[{id:1,name:"Brian Orakpo"}],series:[{slug:"lunar",name:"Lunar",orientation:"portrait"}],
  variants:[{id:10,card_id:1,name:"Blue Moon",front_path:"variant-front",back_path:"variant-back",serial_limit:1,status:"finished"}],templates:[],copies:[]} as unknown as CrownsData;
const owned={copy_id:50,profile_id:"collector-a",card_id:1,variant_id:10,serial_number:1,confirmed_at:"2026-12-13"};
const urls={"standard-front":"https://example.test/standard.png","variant-front":"https://example.test/variant.png"};
function mount(onOpen=vi.fn()){return render(<MemoryRouter><CrownsMyCards data={catalog} urls={urls} owner={false} onOpen={onOpen}/></MemoryRouter>);}
beforeEach(()=>{mock.copies=[];mock.slots=[];mock.slotError=false;mock.upsert.mockReset().mockResolvedValue({error:null});});
afterEach(cleanup);
describe("Crowns personal collection",()=>{
  it("does not infer physical ownership from catalog artwork",async()=>{
    mount();await screen.findByText("No confirmed cards yet.");
    expect(screen.getByText("0 cards owned")).toBeInTheDocument();
    expect(screen.queryByText("Manage ownership")).toBeNull();
    expect(screen.getByRole("button",{name:"Edit"})).toBeDisabled();
    expect(screen.getAllByText(/Slot [1-4]/)).toHaveLength(4);
  });
  it("keeps owned cards visible when Mount Rushmore fails to load",async()=>{
    mock.copies=[owned];mock.slotError=true;
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("Favorites offline");
    expect(await screen.findByRole("button",{name:/View Brian Orakpo.*Blue Moon/})).toBeVisible();
    expect(screen.getByRole("button",{name:"Edit"})).toBeDisabled();
  });
  it("opens the exact owned parallel and saves a Rushmore slot",async()=>{
    mock.copies=[owned];const open=vi.fn();mount(open);
    const card=await screen.findByRole("button",{name:/View Brian Orakpo.*Blue Moon/});
    fireEvent.click(card);expect(open).toHaveBeenCalledWith(1,10,1);
    expect(card.querySelector("img")?.getAttribute("src")).toBe(urls["variant-front"]);
    fireEvent.click(screen.getByRole("button",{name:"Edit"}));
    fireEvent.change(screen.getByRole("combobox",{name:"Mount Rushmore slot 1"}),{target:{value:"50"}});
    await waitFor(()=>expect(mock.upsert).toHaveBeenCalledWith({profile_id:"collector-a",slot:1,copy_id:50},{onConflict:"profile_id,slot"}));
    await waitFor(()=>expect(screen.getAllByRole("button",{name:/View Brian Orakpo.*Blue Moon/})).toHaveLength(2));
    const other=screen.getByRole("combobox",{name:"Mount Rushmore slot 2"});
    expect(other.querySelector("option[value='50']")).toBeDisabled();
  });
});

describe("The CROWNS Showcase", () => {
  it("groups owned copies, preserves orientation and combines filters without changing Rushmore", async () => {
    const data: CrownsData = {
      ...catalog,
      cards: [...catalog.cards, {...catalog.cards[0]!, id:2, title:"Finals", series_slug:"classic", release_year:2025, orientation_override:"landscape"}],
      series: [{...catalog.series[0]!, family:"eclipse"}, {...catalog.series[0]!, family:"classic", slug:"classic", name:"Classic Base"}],
    };
    mock.copies = [owned, {...owned, copy_id:51, card_id:2, variant_id:null, serial_number:null}];
    mock.slots = [{slot:1, copy_id:50, profile_id:mock.profile}];
    render(<MemoryRouter><CrownsMyCards data={data} urls={urls} owner={false} onOpen={vi.fn()} /></MemoryRouter>);
    const hero = await screen.findByRole("heading",{name:"Mount Rushmore"});
    expect(hero.compareDocumentPosition(screen.getByRole("navigation")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const vault = screen.getByRole("region",{name:"The CROWNS Showcase"});
    const images = () => Array.from(vault.querySelectorAll("img"), img => img.alt);
    expect(images()).toEqual(["Finals","Brian Orakpo"]);
    expect(vault.querySelector("img")?.parentElement).toHaveAttribute("data-orientation","landscape");
    fireEvent.click(screen.getByRole("button",{name:"Enlarge cards"}));
    expect(vault).toHaveAttribute("data-large","true");
    fireEvent.click(screen.getByRole("button",{name:"Sort & filter"}));
    const choose = (name:string, value:string) => fireEvent.change(screen.getByLabelText(name), {target:{value}});
    choose("Sort by", "Year");
    expect(images()).toEqual(["Brian Orakpo","Finals"]);
    for (const [name,value] of Object.entries({Year:"2026", Family:"CROWNS Eclipse", Design:"Lunar", Edition:"Blue Moon"})) {
      choose(name,value);
      expect(images()).toEqual(["Brian Orakpo"]);
      choose(name,"");
    }
    choose("Edition","Standard");
    fireEvent.change(screen.getByRole("searchbox"),{target:{value:"moon orakpo"}});
    expect(screen.getByText(/No cards match/)).toBeVisible();
    expect(screen.getByRole("button",{name:/View Brian Orakpo/})).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:"Clear filters"}));
    expect(images()).toHaveLength(2);
    fireEvent.error(vault.querySelector("img")!);
    expect(screen.getByText("Loading…")).toBeVisible();
    await waitFor(() => expect(images()).toHaveLength(2), {timeout:2000});
    fireEvent.error(vault.querySelector("img")!);
    expect(screen.getByText("Artwork unavailable")).toBeVisible();
  });

  it("ignores admin deep links and never substitutes base artwork for a missing variant", async () => {
    mock.copies = [{...owned,variant_id:99}];
    render(<MemoryRouter initialEntries={["/crowns/my-cards?view=ownership"]}>
      <CrownsMyCards data={catalog} urls={urls} owner={false} onOpen={vi.fn()}/>
    </MemoryRouter>);
    await screen.findByText("1 card owned");
    expect(screen.queryByText("Manage ownership")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText(/not currently available/)).toBeVisible();
  });
});

describe("Admin destinations", () => {
  it.each([["Manage ownership","Manage ownership"],["Request Inbox","Request Inbox"]])("opens %s above the collection and returns to My Cards", async (label,heading)=>{
    render(<MemoryRouter initialEntries={["/crowns/my-cards"]}>
      <CrownsAdminMenu owner={true}/>
      <CrownsMyCards data={catalog} urls={urls} owner={true} onOpen={vi.fn()}/>
    </MemoryRouter>);
    await screen.findByRole("heading",{name:"Mount Rushmore"});
    fireEvent.click(screen.getByText("Admin"));
    fireEvent.click(screen.getByRole("link",{name:label}));
    expect(await screen.findByRole("heading",{name:heading})).toBeVisible();
    expect(screen.queryByRole("heading",{name:"Mount Rushmore"})).toBeNull();
    fireEvent.click(screen.getByRole("link",{name:"‹ My Cards"}));
    expect(await screen.findByRole("heading",{name:"Mount Rushmore"})).toBeVisible();
  });
  it("keeps the request inbox inaccessible to a regular collector",async()=>{
    render(<MemoryRouter initialEntries={["/crowns/my-cards?view=requests"]}>
      <CrownsAdminMenu owner={false}/>
      <CrownsMyCards data={catalog} urls={urls} owner={false} onOpen={vi.fn()}/>
    </MemoryRouter>);
    await screen.findByText("No confirmed cards yet.");
    expect(screen.queryByRole("heading",{name:"Request Inbox"})).toBeNull();
    expect(screen.queryByText("Admin")).toBeNull();
  });
});

it("identifies the unique owned edition and animates a loaded Rushmore slot only once", async()=>{
  mock.copies=[owned];
  mock.slots=[{profile_id:mock.profile,slot:3,copy_id:50}];
  const open=vi.fn();
  mount(open);
  const buttons=await waitFor(()=>{const results=screen.getAllByRole("button",{name:/View Brian Orakpo.*Blue Moon/});expect(results).toHaveLength(2);return results;});
  const favorite=buttons[0]!;
  expect(favorite).toHaveAttribute("data-finish","unique");
  const art=favorite.querySelector("img")!;
  fireEvent.load(art);
  expect(art).toHaveClass("crowns-rushmore-arrival");
  expect(art.style.animationDelay).toBe("360ms");
  expect(screen.getByText("ONE OF ONE")).toBeVisible();
  fireEvent.click(favorite);
  expect(open).toHaveBeenCalledWith(1,10,1);
  fireEvent.click(screen.getByRole("button",{name:"Edit"}));
  expect(favorite.querySelector("img")).toBe(art);
});

it("uses the same acrylic holder and separate gold magnet for owned vault and Rushmore artwork",async()=>{
 mock.copies=[owned];mock.slots=[{profile_id:mock.profile,slot:1,copy_id:50}];
 const open=vi.fn();
 mount(open);
 const buttons=await waitFor(()=>{
   const matches=screen.getAllByRole("button",{name:/View Brian Orakpo.*Blue Moon/});
   expect(matches).toHaveLength(2);return matches;
 });
 for(const button of buttons){
   expect(button.querySelector(".crowns-magnetic-case__lid")).not.toBeNull();
   expect(button.querySelector(".crowns-magnetic-case__magnet")).not.toBeNull();
   expect(button.querySelector("img")).not.toBeNull();
 }
 fireEvent.click(buttons[0]!);
 expect(open).toHaveBeenCalledWith(1,10,1);
});

it("opens the acrylic lid before passing the exact edition to the existing viewer",async()=>{
 mock.copies=[owned];const open=vi.fn();mount(open);
 const button=await screen.findByRole("button",{name:/View Brian Orakpo.*Blue Moon/});
 const lid=button.querySelector<HTMLElement>(".crowns-magnetic-case__lid")!;
 const animation={onfinish:null as (()=>void)|null,cancel:vi.fn()};
 Object.defineProperty(lid,"animate",{value:vi.fn(()=>animation),configurable:true});
 fireEvent.load(button.querySelector("img")!);
 fireEvent.click(button);
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches){
   expect(open).toHaveBeenCalledWith(1,10,1);return;
 }
 expect(open).not.toHaveBeenCalled();
 fireEvent.click(button);
 expect(lid.animate).toHaveBeenCalledTimes(1);
 expect(lid.animate).toHaveBeenCalledWith(expect.any(Array),expect.objectContaining({duration:1550}));
 animation.onfinish?.();
 expect(open).toHaveBeenCalledTimes(1);
 expect(open).toHaveBeenCalledWith(1,10,1);
});
