import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrownsViewer } from "./CrownsViewer";
import { spotlightArtwork, useSpotlightHistory } from "./crownsSpotlight";
import type { CrownsCard, CrownsData, CrownsVariant } from "./crownsData";

function Gallery({ front = "front", back = "back" }: { front?: string; back?: string }) {
  const [open,setOpen] = useState(false);
  const [face,setFace] = useState<"front"|"back">("front");
  const history = useSpotlightHistory(front);
  return <>
    <button onClick={() => {setOpen(true);setFace("front");}}>Open</button>
    {open && <CrownsViewer title="Subject" face={face} frontSrc={front} backSrc={back}
      history={history} onFaceChange={setFace} onClose={() => setOpen(false)}>Details</CrownsViewer>}
  </>;
}

function open() {
  fireEvent.click(screen.getByText("Open"));
  return screen.getByRole("dialog");
}

function loaded(side: string, success = true) {
  const img = document.querySelector(`img[src="${side}"]`)!;
  Object.defineProperties(img, { complete:{value:true}, naturalWidth:{value:success ? 400 : 0} });
  if (success) fireEvent.load(img);
  else fireEvent.error(img);
}

const phase = (dialog: HTMLElement, value: string) => waitFor(() => expect(dialog).toHaveAttribute("data-phase",value));
beforeEach(() => {
  // jsdom has no native top layer.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; },
  });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("CROWNS Spotlight", () => {
  it("waits for both faces, skips on demand, flips by keyboard and avoids a second entrance", async () => {
    const gallery = render(<Gallery/>);
    const dialog = open();
    loaded("front");
    await act(async () => {});
    expect(dialog).toHaveAttribute("data-phase","loading");
    loaded("back");
    await phase(dialog,"revealing");
    expect(dialog.querySelectorAll(".crowns-foil-card__sheen")).toHaveLength(1);
    fireEvent.click(screen.getByText("Skip reveal"));
    expect(dialog.querySelector(".crowns-foil-card__sheen")).toBeNull();
    expect(dialog).toHaveAttribute("data-phase","ready");
    const stage = screen.getByRole("button",{name:"View front artwork full screen"});
    fireEvent.keyDown(stage,{key:"ArrowRight"});
    expect(screen.getByText("Back")).toHaveAttribute("aria-pressed","true");
    fireEvent.click(stage);
    expect(dialog).toHaveClass("crowns-viewer--expanded");
    expect(dialog).toHaveAttribute("data-phase","ready");
    fireEvent.click(screen.getByLabelText("Close viewer"));
    const next = open();
    loaded("front"); loaded("back");
    await phase(next,"ready");
    expect(screen.queryByText("Skip reveal")).toBeNull();
    const sweep = next.querySelector(".crowns-foil-card__face--front .crowns-foil-card__sheen")!;
    expect(sweep).toBeInTheDocument();
    fireEvent.animationEnd(sweep);
    fireEvent.click(screen.getByText("Back"));
    fireEvent.click(screen.getByText("Inspect in 3D"));
    fireEvent.click(screen.getByLabelText("Zoom in"));
    fireEvent.click(screen.getByLabelText("Zoom out"));
    expect(next.querySelector(".crowns-foil-card__sheen")).toBeNull();
    expect(next.querySelector(".crowns-foil-card--idle .crowns-foil-card__glint")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Back to card details"));
    fireEvent.click(screen.getByLabelText("Close card details"));
    gallery.rerender(<Gallery front="other"/>);
    const other = open();
    loaded("other"); loaded("back");
    await phase(other,"revealing");
  });

  it("keeps the visible side usable and recovers a slow second face after timeout", async () => {
    vi.useFakeTimers();
    render(<Gallery/>);
    const dialog = open();
    await act(async () => { loaded("front"); });
    await act(async () => { await vi.advanceTimersByTimeAsync(8100); });
    expect(dialog).toHaveAttribute("data-phase","ready");
    expect(screen.getByText("Back")).toBeDisabled();
    await act(async () => { loaded("back"); });
    expect(screen.getByText("Back")).toBeEnabled();
    expect(dialog).toHaveAttribute("data-phase","ready");
  });

  it("handles interruption while loading and a failed front without mixing editions", async () => {
    render(<Gallery/>);
    open();
    loaded("front");
    fireEvent.click(screen.getByLabelText("Close card details"));
    expect(document.documentElement.style.overflow).toBe("");
    const next = open();
    loaded("front",false); loaded("back");
    await phase(next,"ready");
    expect(next.querySelector(".crowns-foil-card__face--back .crowns-foil-card__sheen")).toBeInTheDocument();
    expect(screen.getByText("Front")).toBeDisabled();
    expect(screen.getByText("Back")).toHaveAttribute("aria-pressed","true");
    expect(screen.getByRole("status")).toHaveTextContent("Front artwork unavailable");
  });

  it("supports reduced motion and leaves no broken image controls when artwork is missing", async () => {
    vi.stubGlobal("matchMedia", () => ({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
    const view = render(<Gallery/>);
    const dialog = open();
    loaded("front"); loaded("back");
    await phase(dialog,"ready");
    expect(screen.queryByText("Skip reveal")).toBeNull();
    expect(dialog.querySelector(".crowns-foil-card__sheen")).toBeNull();
    view.rerender(<Gallery front="" back=""/>);
    await phase(dialog,"ready");
    expect(screen.getByText("Inspect in 3D")).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Artwork unavailable");
  });

  it("distinguishes actual parallels and serial limits from a subject number", () => {
    const card = {id:2,subject_id:5,series_slug:"lunar",release_year:2026,subject_number:1,front_path:"base",standard_serial_limit:1} as CrownsCard;
    const data = {subjects:[{id:5,name:"Player"}],series:[{slug:"lunar",family:"eclipse",name:"Lunar",orientation:"landscape"}]} as CrownsData;
    const variant = {name:"Blue Moon",variant_kind:"parallel",front_path:"blue",serial_limit:5} as CrownsVariant;
    const urls = {base:"base.png",blue:"blue.png"};
    expect(spotlightArtwork(card,variant,data,urls,2)).toMatchObject({
      frontSrc:"blue.png",backSrc:undefined,parallel:true,orientation:"landscape",
      collection:"2026 · Eclipse · Lunar",detail:"SUBJECT 001 · Blue Moon · #2/5",experience:{tier:"base"},
    });
    expect(spotlightArtwork(card,undefined,data,urls).experience.tier).toBe("one-of-one");
  });
});

it("opens an untransformed original back for QR actions and returns to the same 3D view",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("Offline")));
  render(<Gallery front="https://example.test/front.png" back="https://example.test/back.png"/>);
  const dialog=open();loaded("https://example.test/front.png");loaded("https://example.test/back.png");await phase(dialog,"revealing");
  fireEvent.click(screen.getByText("Skip reveal"));
  fireEvent.click(screen.getByRole("button",{name:"Back"}));
  fireEvent.click(screen.getByRole("button",{name:"Share / QR"}));
  expect(dialog).toHaveClass("crowns-viewer--original");
  const image=await screen.findByRole("img",{name:"Subject — back original artwork"});
  expect(image).toHaveAttribute("src","https://example.test/back.png");
  expect(image.closest(".crowns-full-artwork__stage")).toBeNull();
  expect(fireEvent.contextMenu(image)).toBe(true);
  expect(screen.queryByRole("link",{name:/Open original/})).toBeNull();
  await screen.findByText(/Image sharing unavailable/);
  const side=within(screen.getByRole("group",{name:"Original image side"}));
  fireEvent.click(side.getByRole("button",{name:"Front"}));
  expect(await screen.findByRole("img",{name:"Subject — front original artwork"})).toBeVisible();
  fireEvent.click(screen.getByRole("button",{name:"Return to card viewer"}));
  expect(dialog).not.toHaveClass("crowns-viewer--original");
  fireEvent.click(screen.getByRole("button",{name:"View front artwork full screen"}));
  fireEvent.click(screen.getByRole("button",{name:"Share or scan QR"}));
  expect(dialog).toHaveClass("crowns-viewer--original");
  fireEvent.click(screen.getByRole("button",{name:"Return to card viewer"}));
  expect(dialog).toHaveClass("crowns-viewer--expanded");
  expect(dialog).not.toHaveClass("crowns-viewer--original");
});
