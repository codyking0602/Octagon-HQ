import {cleanup, render} from "@testing-library/react";
import {afterEach, expect, it} from "vitest";
import {CrownsDisplay, CrownsPreview, displayLift, displayMap, displayTone} from "./CrownsDisplay";
import type {CrownsData} from "./crownsData";

const data = {
  cards: [
    {id:41,series_slug:"immortalized",front_path:"standard",back_path:"plain"},
    {id:42,series_slug:"crown-jewel",front_path:"jones",back_path:"diamonds"},
    {id:97,series_slug:"nova-base",front_path:"nova"},
  ],
  variants: [{id:1,name:"Gold",card_id:41,front_path:"gold"},{id:25,card_id:999,front_path:"orphan"}],
  series: [{slug:"crown-jewel",family:"eclipse"},{slug:"nova-base",family:"nova"}],
} as unknown as CrownsData;
afterEach(cleanup);

it("uses the same catalog rules for both preview sizes and keeps exceptions narrow", () => {
  expect(Object.fromEntries(displayMap(data))).toEqual({
    standard:"immortalized",gold:"gold",jones:"eclipse",diamonds:"jewelBack",nova:"nova",
  });
  expect(displayTone({series_slug:"focus"},"nova","front")).toBeUndefined();
  expect(displayTone({series_slug:"best-in-the-world"},"classic","front")).toBe("platinum");
  expect(displayTone({series_slug:"classic-base"},"classic","front")).toBeUndefined();
});

it("preserves black and white, keeps all control points ordered and lifts diamond contrast", () => {
  for (const lifts of Object.values(displayLift)) {
    expect(lifts).toHaveLength(17);
    expect(lifts[0]).toBe(0);
    expect(lifts[16]).toBe(0);
    for (let i=1;i<17;i++) expect(255/16 + lifts[i] - lifts[i-1]).toBeGreaterThan(0);
  }
  expect(displayLift.jewelBack[2]).toBeGreaterThan(displayLift.jewelBack[1]);
});

it("renders only authorized preview paths with a local filter and retains native image props", () => {
  const sample = (catalog:CrownsData|null) => <CrownsDisplay catalog={catalog}>
    <CrownsPreview sourcePath="diamonds" src="/private/viewer.webp" alt="Back" loading="lazy"/>
    <CrownsPreview sourcePath="orphan" src="/placeholder" alt="Unavailable"/>
    <img alt="Original" src="blob:original"/>
  </CrownsDisplay>;
  const view=render(sample(data));
  const image=view.getByAltText("Back") as HTMLImageElement;
  expect(image.getAttribute("src")).toBe("/private/viewer.webp");
  expect(image.getAttribute("loading")).toBe("lazy");
  expect(image.dataset.crownsTone).toBe("jewelBack");
  expect(image.style.filter).toContain(view.container.querySelector('filter[id$="jewelBack"]')!.id);
  expect(view.getByAltText("Unavailable").getAttribute("style")).toBeNull();
  expect(view.getByAltText("Original").getAttribute("style")).toBeNull();
  view.rerender(sample(null));
  expect(image.style.filter).toBe("");
  expect(view.container.querySelector("filter")).toBeNull();
});
