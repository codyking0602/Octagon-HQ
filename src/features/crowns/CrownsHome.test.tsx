import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CrownsHome } from "./CrownsHome";
import { crownsHomeDay, crownsHomeFeatures } from "./crownsHomeFeatures";
import type { CrownsCard, CrownsData, CrownsSeries } from "./crownsData";

const series = ["classic-base","eclipse-base","nova-base","poster-collection"].map((slug,i)=>({
  slug, family:["classic","eclipse","nova","independent"][i],name:slug,
  orientation:i===3?"landscape":"portrait",sort_order:i,featured_card_ids:{},
})) as CrownsSeries[];
const card = (id:number, slug:string, extra:Partial<CrownsCard>={}) => ({
  id, subject_id:id, title:"Card "+id, series_slug:slug, release_year:2026, status:"finished",
  front_path:"front"+id, back_path:"back"+id, subject_number:id, ...extra,
}) as CrownsCard;
const cards = [
  card(1,"classic-base"),card(2,"eclipse-base"),card(3,"nova-base"),card(4,"poster-collection"),
  card(5,"classic-base"),card(6,"classic-base",{release_year:2027}),
  card(7,"classic-base",{release_year:null}),card(8,"classic-base",{retired_at:"2026-12-01"}),
  card(9,"classic-base",{status:"designing"}),card(10,"classic-base",{back_path:null}),
];
const catalog={cards,series:[{...series[0]!,featured_card_ids:{"2026":5}},...series.slice(1)],subjects:[],variants:[],templates:[],copies:[]} as CrownsData;
const urls=Object.fromEntries(cards.map(c=>[c.front_path!, "https://example.test/"+c.front_path+".png"]));
afterEach(cleanup);
const dayFor = (id:number) => Array.from({length:5}, (_,day)=>day).find(day=>crownsHomeFeatures(catalog,day).daily?.id===id)!;

describe("Crowns Home",()=>{
  it("honors explicit family examples and rotates only complete released 2026 artwork",()=>{
    expect(crownsHomeFeatures(catalog,dayFor(1)).families.map(f=>f.card?.id)).toEqual([5,2,3,4]);
    const days = Array.from({length:5},(_,day)=>crownsHomeFeatures(catalog,day).daily?.id);
    expect([...days].sort((a,b)=>a!-b!)).toEqual([1,2,3,4,5]);
    expect(days).not.toEqual([1,2,3,4,5]);
    expect(Array.from({length:5},(_,day)=>crownsHomeFeatures({...catalog,cards:[...cards].reverse()},day).daily?.id)).toEqual(days);
    expect(crownsHomeFeatures(catalog,dayFor(1)).paths).toEqual(["front5","front2","front3","front4","front1","back1"]);
    expect(crownsHomeFeatures({...catalog,cards:cards.slice(5)},0).daily).toBeNull();
  });
  it("mixes grouped designs across the whole cycle without skipping or repeating eligible cards",()=>{
    const grouped = [
      ...Array.from({length:5},(_,i)=>card(i+1,"classic-base")),
      ...Array.from({length:3},(_,i)=>card(i+6,"eclipse-base")),
      ...Array.from({length:2},(_,i)=>card(i+9,"nova-base")),
      card(11,"poster-collection"),
    ];
    const data={...catalog,cards:grouped};
    const daily = Array.from({length:12},(_,day)=>crownsHomeFeatures(data,day).daily!);
    expect(new Set(daily.slice(0,11).map(c=>c.id)).size).toBe(11);
    expect(daily[11]!.id).toBe(daily[0]!.id);
    for(let i=1;i<daily.length;i++) expect(daily[i]!.series_slug).not.toBe(daily[i-1]!.series_slug);
    expect(crownsHomeFeatures(data,-1).daily?.id).toBe(daily[10]!.id);
  });
  it("changes the shared daily choice at Central midnight, not UTC midnight",()=>{
    const before=crownsHomeDay(new Date("2026-12-14T05:59:59Z"));
    expect(crownsHomeDay(new Date("2026-12-14T00:00:00Z"))).toBe(before);
    expect(crownsHomeDay(new Date("2026-12-14T06:00:00Z"))).toBe(before+1);
    expect(crownsHomeDay(new Date("2026-07-01T05:00:00Z"))-crownsHomeDay(new Date("2026-07-01T04:59:59Z"))).toBe(1);
  });
  it("uses one complete variant when base artwork is absent, not mixed sides",()=>{
    const only=card(20,"classic-base",{front_path:null,back_path:null});
    const data={...catalog,cards:[only],variants:[
      {id:1,card_id:20,front_path:"variant-front",back_path:null,status:"finished"},
      {id:2,card_id:20,front_path:"other-front",back_path:"other-back",status:"finished"},
    ]} as CrownsData;
    expect(crownsHomeFeatures(data,0).daily).toBeNull();
    expect(crownsHomeFeatures({...data,variants:data.variants.slice(1)},0).daily?.front_path).toBe("other-front");
  });
  it("keeps loading slots visible, opens the shared spotlight, and animates each slot once per visit",()=>{
    const features=crownsHomeFeatures(catalog,dayFor(1)), seen=new Set<string>(), onOpen=vi.fn();
    const mount=(links:Record<string,string>,signing:boolean)=><MemoryRouter>
      <CrownsHome data={catalog} urls={links} features={features} seen={seen} signing={signing} onOpen={onOpen} onExplore2026={vi.fn()}/>
    </MemoryRouter>;
    const view=render(mount({},true));
    expect(screen.getAllByText("Loading artwork…")).toHaveLength(5);
    expect(screen.getByRole("link",{name:"Independent Collections"})).toHaveAttribute("href","/crowns/family/independent");
    view.rerender(mount(urls,false));
    const art=screen.getByAltText("Card 5");
    fireEvent.load(art);
    expect(art).toHaveClass("crowns-home-art-arrival");
    fireEvent.click(screen.getByRole("button",{name:"Open Spotlight for Card 5"}));
    expect(screen.queryByText("DAILY SPOTLIGHT")).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"Open Card of the Day: Card 1"}));
    expect(onOpen.mock.calls).toEqual([[5],[1]]);
    expect(screen.getByText("Collection reveal coming soon.")).toBeVisible();
    const lead=screen.getByRole("region",{name:"CROWNS Card Company"}).parentElement;
    expect(lead).toContainElement(screen.getByRole("region",{name:"Card of the Day"}));
    expect(screen.queryByText("More than a card.")).not.toBeInTheDocument();
    expect(screen.queryByRole("link",{name:"Explore the 2026 Collection"})).not.toBeInTheDocument();
    view.unmount();
    render(mount(urls,false));
    const revisited=screen.getByAltText("Card 5");
    fireEvent.load(revisited);
    expect(revisited).not.toHaveClass("crowns-home-art-arrival");
  });
});

it("frames the daily card in its own lit display without changing family examples or the original artwork",()=>{
 const onOpen=vi.fn();
 const view=render(<MemoryRouter><CrownsHome data={catalog} urls={urls} features={crownsHomeFeatures(catalog,dayFor(1))} seen={new Set()} signing={false} onOpen={onOpen} onExplore2026={vi.fn()}/></MemoryRouter>);
 const artwork=screen.getByAltText("Card 1");
 expect(artwork).toHaveAttribute("src",urls.front1);
 const display=artwork.closest(".crowns-daily-display");
 expect(display).toHaveAttribute("data-orientation","portrait");
 expect(display?.querySelector(".crowns-daily-display__light")).not.toBeNull();
 expect(display?.querySelectorAll(".crowns-daily-display__hardware i")).toHaveLength(4);
 expect(screen.getByAltText("Card 5").closest(".crowns-daily-display")).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"Open Card of the Day: Card 1"}));
 expect(onOpen).toHaveBeenCalledWith(1);
 view.rerender(<MemoryRouter><CrownsHome data={catalog} urls={urls} features={crownsHomeFeatures(catalog,dayFor(4))} seen={new Set()} signing={false} onOpen={onOpen} onExplore2026={vi.fn()}/></MemoryRouter>);
 const panel=screen.getByRole("region",{name:"Card of the Day"});
 expect(panel.querySelector(".crowns-daily-display")).toHaveAttribute("data-orientation","landscape");
 expect(panel.querySelector("img")).toHaveAttribute("src",urls.front4);
 fireEvent.click(screen.getByRole("button",{name:"Open Card of the Day: Card 4"}));
 expect(onOpen).toHaveBeenLastCalledWith(4);
});

it("waits for decode before revealing a home preview and keeps it hidden while decoding",async()=>{
 const seen=new Set<string>(),onOpen=vi.fn();
 render(<MemoryRouter><CrownsHome data={catalog} urls={urls} features={crownsHomeFeatures(catalog,dayFor(1))} seen={seen} signing={false} onOpen={onOpen} onExplore2026={vi.fn()}/></MemoryRouter>);
 const art=screen.getByAltText("Card 5");
 let decoded!:()=>void;
 Object.defineProperty(art,"decode",{value:()=>new Promise<void>(resolve=>{decoded=resolve;}),configurable:true});
 expect(art).toHaveAttribute("data-crowns-pending","true");
 fireEvent.load(art);
 expect(art).not.toHaveClass("crowns-home-art-arrival");
 expect(seen.size).toBe(0);
 await act(async()=>decoded());
 await waitFor(()=>expect(art).toHaveAttribute("data-crowns-pending","false"));
 expect(art).toHaveClass("crowns-home-art-arrival");
});
it("lifts the daily magnetic case from its wood display before opening the lid and viewer",()=>{
 const onOpen=vi.fn();
 render(<MemoryRouter><CrownsHome data={catalog} urls={urls} features={crownsHomeFeatures(catalog,dayFor(1))} seen={new Set()} signing={false} onOpen={onOpen} onExplore2026={vi.fn()}/></MemoryRouter>);
 const panel=screen.getByRole("region",{name:"Card of the Day"});
 const holder=panel.querySelector<HTMLElement>(".crowns-home-display")!;
 const lid=panel.querySelector<HTMLElement>(".crowns-daily-display__lid")!;
 const animation={onfinish:null as (()=>void)|null,cancel:vi.fn()};
 const lift={cancel:vi.fn()};
 Object.defineProperty(holder,"animate",{value:vi.fn(()=>lift),configurable:true});
 Object.defineProperty(lid,"animate",{value:vi.fn(()=>animation),configurable:true});
 fireEvent.load(panel.querySelector("img")!);
 const target=screen.getByRole("button",{name:"Open Card of the Day: Card 1"});
 fireEvent.click(target);
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches){expect(onOpen).toHaveBeenCalledWith(1);return;}
 expect(holder.animate).toHaveBeenCalledWith(expect.any(Array),expect.objectContaining({duration:650}));
 expect(lid.animate).toHaveBeenCalledWith(expect.any(Array),expect.objectContaining({delay:650,duration:1300}));
 expect(onOpen).not.toHaveBeenCalled();
 fireEvent.click(target);
 expect(lid.animate).toHaveBeenCalledTimes(1);
 animation.onfinish?.();
 expect(onOpen).toHaveBeenCalledExactlyOnceWith(1);
});
