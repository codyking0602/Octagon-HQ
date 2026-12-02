import { describe, expect, it } from "vitest";
import {
  crownsGalleryUrl, crownsRoute, crownsSeriesPreview, filterCrownsCatalog,
} from "./crownsCatalog";
import { crownsSubjectNumber, officialCrownsCatalog, crownsRarityLabel } from "./crownsData";
import type { CrownsCard, CrownsSeries, CrownsSubject, CrownsData, CrownsVariant } from "./crownsData";

const subjects = [
  { id: 1, name: "Vince Young" },
  { id: 2, name: "Jon Jones" },
] as CrownsSubject[];
const series = [
  { slug: "classic-base", family: "classic", name: "Classic Base" },
  { slug: "crown-jewel", family: "eclipse", name: "CROWN JEWEL" },
] as CrownsSeries[];
const cards = [
  { id: 1, subject_id: 1, series_slug: null, status: "planned", classification: "Longhorn", front_path: null },
  { id: 2, subject_id: 1, series_slug: null, status: "planned", classification: "Longhorn", front_path: null },
  { id: 3, subject_id: 2, series_slug: "crown-jewel", status: "finished", classification: "UFC", front_path: "cards/3/front.png" },
] as CrownsCard[];
const all = { search: "", family: "all", series: "all", status: "all" };

describe("CROWNS catalog navigation", () => {
  it("opens the complete, unassigned checklist by default", () => {
    expect(crownsRoute("/crowns/gallery")).toEqual({ page: "gallery", slug: null });
    expect(filterCrownsCatalog(cards, subjects, series, all)).toHaveLength(3);
    expect(crownsGalleryUrl()).toBe("/crowns/gallery");
  });

  it("preserves intentionally duplicated planning slots", () => {
    expect(filterCrownsCatalog(cards, subjects, series, { ...all, search: "vince" })
      .map(card => card.id)).toEqual([1, 2]);
  });

  it("filters assigned and unassigned slots deliberately", () => {
    expect(filterCrownsCatalog(cards, subjects, series, { ...all, series: "unassigned" })).toHaveLength(2);
    expect(filterCrownsCatalog(cards, subjects, series, { ...all, series: "crown-jewel" })).toHaveLength(1);
    expect(filterCrownsCatalog(cards, subjects, series, { ...all, series: "classic-base" })).toHaveLength(0);
  });

  it("keeps individual families, inserts, and edition types distinct", () => {
    expect(crownsRoute("/crowns/family/classic")).toEqual({ page: "family", slug: "classic" });
    expect(crownsRoute("/crowns/series/immortalized")).toEqual({ page: "series", slug: "immortalized" });
    expect(filterCrownsCatalog(cards, subjects, series, { ...all, family: "eclipse", status: "finished" })).toHaveLength(1);
    expect(crownsGalleryUrl("crown-jewel")).toBe("/crowns/gallery?series=crown-jewel");
    expect(crownsSeriesPreview(cards, "crown-jewel")?.id).toBe(3);
    expect(crownsSeriesPreview(cards, "classic-base")).toBeNull();
  });
});

describe("official CROWNS release",()=>{
  const matched = {...cards[2]!, subject_number:12, release_year:2026, subject_match:true};
  const edition = {id:1, card_id:matched.id, variant_kind:"parallel", signature_one_of_one:true} as CrownsVariant;
  const data = {cards:[...cards.slice(0,2),matched],subjects,series,variants:[edition],copies:[],templates:[]} as CrownsData;
  it("separates historical slots without renumbering the official release",()=>{
    expect(officialCrownsCatalog(data).cards).toEqual([matched]);
    expect(crownsSubjectNumber(matched)).toBe("SUBJECT 012");
    expect(crownsSubjectNumber({...matched,series_slug:"the-one-the-only",subject_number:2})).toBe("SUBJECT 02 OF 02");
  });
  it("keeps subject matches, parallels and physical edition distinctions independent",()=>{
    expect(filterCrownsCatalog(data.cards,subjects,series,{...all,special:"subject-match"})).toEqual([matched]);
    expect(filterCrownsCatalog(data.cards,subjects,series,{...all,special:"one-of-one"},[edition])).toEqual([matched]);
    expect(filterCrownsCatalog([{...matched,subject_match:false}],subjects,series,{...all,special:"subject-match"},[edition])).toEqual([]);
  });
});

it("presents the stable standard key as Base and preserves higher tiers",()=>{
  expect(["standard","signature","premium","ultra-rare"].map(crownsRarityLabel)).toEqual(["Base","Signature","Premium","Ultra Rare"]);
});
