import { MemoryRouter } from "react-router-dom";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CrownsPage from "./CrownsPage";
import type { CrownsData } from "./crownsData";

const fixture = vi.hoisted(() => ({
  allowed: true,
  blocked: false,
  sign: vi.fn(async (paths: string[], _expires: number): Promise<{data:{path:string;signedUrl:string|null}[]}> => ({
    data: paths.map(path => ({path, signedUrl: fixture.blocked ? null : "/private/" + path})),
  })),
  catalog: vi.fn(),
}));
vi.mock("./crownsImagePresets", async original => ({
  ...await original<typeof import("./crownsImagePresets")>(), useDerivatives: true,
}));
vi.mock("./CrownsAccess", () => ({useCrownsAccess: () => ({can_view: fixture.allowed, is_owner: false, loading: false})}));
vi.mock("../identity/IdentityProvider", () => ({useIdentity: () => ({profile: null})}));
vi.mock("./crownsData", async original => ({
  ...await original<typeof import("./crownsData")>(), loadCrowns: fixture.catalog,
  crownsClient: () => ({storage: {from: () => ({createSignedUrls: fixture.sign})}}),
}));
const front = "cards/1/front-version.png";
const thumb = "derived/v1-" + front.replaceAll("/", "_") + "-thumb.webp";
const viewer = "derived/v1-" + front.replaceAll("/", "_") + "-viewer.webp";
const catalog = {
  cards: [{id:1, title:"Fixture", status:"finished", release_year:2026, front_path:front, back_path:null}],
  subjects:[], series:[], copies:[], variants:[], templates:[],
} as unknown as CrownsData;
function page() {
  return <MemoryRouter initialEntries={["/crowns/gallery"]}><CrownsPage/></MemoryRouter>;
}
let restoreBrowserMethods: () => void;
beforeEach(() => {
  fixture.allowed = true;
  fixture.blocked = false;
  fixture.catalog.mockResolvedValue(catalog);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.stubGlobal("IntersectionObserver", class {
    callback: (entries: {isIntersecting:boolean;target:Element}[]) => void;
    constructor(callback: (entries: {isIntersecting:boolean;target:Element}[]) => void) {this.callback=callback;}
    observe(target:Element) { this.callback([{target,isIntersecting:true}]); }
    unobserve() {} disconnect() {}
  });
  // Restore jsdom prototypes, including originally absent browser-only methods.
  const saved = [
    [HTMLDialogElement.prototype,"showModal"], [HTMLDialogElement.prototype,"close"],
    [URL,"createObjectURL"], [URL,"revokeObjectURL"],
  ] as const;
  const descriptors = saved.map(([target,key])=>Object.getOwnPropertyDescriptor(target,key));
  Object.assign(HTMLDialogElement.prototype,{showModal(){},close(){}});
  Object.assign(URL,{createObjectURL:()=> "blob:fixture",revokeObjectURL:()=>{}});
  restoreBrowserMethods = () => saved.forEach(([target,key],index)=>{
    const descriptor=descriptors[index];
    if (descriptor) Object.defineProperty(target,key,descriptor);
    else Reflect.deleteProperty(target,key);
  });
  vi.spyOn(HTMLDialogElement.prototype,"showModal").mockImplementation(function(this:HTMLDialogElement){this.open=true;});
  vi.spyOn(HTMLDialogElement.prototype,"close").mockImplementation(function(this:HTMLDialogElement){this.open=false;});
  vi.stubGlobal("fetch",vi.fn(async () => new Response(new Uint8Array([1,2,3]),{headers:{"Content-Type":"image/png"}})));
});
afterEach(() => {cleanup();vi.clearAllMocks();vi.restoreAllMocks();vi.unstubAllGlobals();restoreBrowserMethods();});
it("browses private previews, then uses one explicit original for display and saving", async () => {
  const view = render(page());
  const row = await screen.findByRole("button",{name:/View Fixture/});
  await waitFor(() => expect(row.querySelector("img")).toHaveAttribute("src","/private/"+thumb));
  fireEvent.click(row);
  const img = await screen.findByAltText("Fixture — front");
  expect(img).toHaveAttribute("src","/private/"+viewer);
  expect(fixture.sign.mock.calls.flatMap(([paths])=>paths)).toEqual([thumb,viewer]);
  expect(fetch).not.toHaveBeenCalled();
  // jsdom does not decode image responses. Resolve the displayed preview before
  // interacting with controls that stay hidden while the viewer is preparing.
  Object.defineProperties(img, {complete:{value:true}, naturalWidth:{value:880}});
  fireEvent.load(img);
  await waitFor(() => expect(screen.getByRole("dialog")).toHaveAttribute("data-phase","ready"));
  fireEvent.click(await screen.findByRole("button",{name:"Share / QR"}));
  const save = await screen.findByRole("link",{name:"Save image"});
  expect(screen.getByAltText(/front original artwork/).getAttribute("src")).toBe(save.getAttribute("href"));
  expect(save.getAttribute("href")).toMatch(/^blob:/);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe("/private/"+front);
  fixture.allowed=false;
  view.rerender(page());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(view.container.querySelector("img")).toBeNull();
});
it("shows placeholders when signing fails and never falls back to originals",async () => {
  fixture.blocked=true;
  render(page());
  const row=await screen.findByRole("button",{name:/View Fixture/});
  await waitFor(()=>expect(fixture.sign).toHaveBeenCalledWith([thumb],3600));
  expect(row.querySelector("img")).toBeNull();
  fireEvent.click(row);
  await waitFor(()=>expect(fixture.sign).toHaveBeenCalledWith([viewer],3600));
  expect((await screen.findAllByText("Artwork unavailable")).length).toBeGreaterThan(0);
  expect(document.querySelector("img")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
it("makes no catalog or media requests for a denied member",async () => {
  fixture.allowed=false;
  render(page());
  await act(async()=>{});
  expect(fixture.catalog).not.toHaveBeenCalled();
  expect(fixture.sign).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps the preview tone through the viewer and removes it for Share / QR", async () => {
  fixture.catalog.mockResolvedValue({...catalog,
    cards: [{...catalog.cards[0],series_slug:"eclipse-base"}],
    series: [{slug:"eclipse-base",family:"eclipse",name:"Eclipse Base",active:true,orientation:"portrait"}],
  });
  render(page());
  const row = await screen.findByRole("button",{name:/View Fixture/});
  await waitFor(()=>expect(row.querySelector("img")).toHaveAttribute("data-crowns-tone","eclipse"));
  fireEvent.click(row);
  const image = await screen.findByAltText("Fixture — front");
  expect(image).toHaveAttribute("data-crowns-tone","eclipse");
  Object.defineProperties(image, {complete:{value:true},naturalWidth:{value:880}});
  fireEvent.load(image);
  await waitFor(()=>expect(screen.getByRole("dialog")).toHaveAttribute("data-phase","ready"));
  fireEvent.click(await screen.findByRole("button",{name:"Share / QR"}));
  const original=await screen.findByAltText(/front original artwork/);
  expect(original).not.toHaveAttribute("data-crowns-tone");
  expect(original.style.filter).toBe("");
  expect(fixture.sign.mock.calls.map(([paths])=>paths)).toEqual([[thumb],[viewer],[front]]);
});
