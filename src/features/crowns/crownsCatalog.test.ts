import { describe, expect, it } from "vitest";
import {
  crownsGalleryUrl, crownsRoute, crownsSeriesPreview, filterCrownsCatalog, crownsSeriesFilterLabel, crownsSeriesFilterOptions,
} from "./crownsCatalog";
import { crownsSubjectNumber, officialCrownsCatalog, crownsRarityLabel, crownsReleaseYears, crownsReleaseCatalog, crownsStudioCatalog, crownsReleaseCounts, crownsOfficialName } from "./crownsData";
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
  it("opens the personal collection independently of release filters",()=>{
    expect(crownsRoute("/crowns/my-cards")).toEqual({page:"my-cards",slug:null});
  });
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

describe("annual releases and collector names",()=>{
  const original={...cards[2]!,release_year:2026,subject_number:1,standard_serial_limit:1};
  const next={...original,id:4,release_year:2027,series_slug:"focus",standard_serial_limit:null};
  const retired={...original,id:5,retired_at:"2026-12-03"};
  const second={...original,id:6,subject_id:1,series_slug:"classic-base",standard_serial_limit:null};
  const data={subjects,series:[...series,{slug:"focus",family:"eclipse",name:"FOCUS",series_kind:"insert"}],cards:[original,next,retired,second],variants:[],copies:[],templates:[]} as CrownsData;
  it("isolates annual designs and archived cards",()=>{
    expect(crownsReleaseYears(data)).toEqual(["2026","2027"]);
    const release=crownsReleaseCatalog(data,"2026");
    expect(release.cards.map(c=>c.id)).toEqual([3,6]);
    expect(release.series.map(s=>s.slug)).toEqual(["classic-base","crown-jewel"]);
    expect(crownsReleaseCounts(release)).toEqual({cards:2,designs:2,subjects:2});
    expect(crownsReleaseCounts(crownsReleaseCatalog(data,"all"))).toEqual({cards:3,designs:3,subjects:2});
    expect(crownsReleaseCatalog(data,"2027").cards).toEqual([next]);
  });
  it("uses verified serials without confusing subject numbers or print quantities",()=>{
    expect(crownsOfficialName(original,data)).toBe("2026 CROWNS Eclipse CROWN JEWEL Jon Jones 1/1");
    expect(crownsOfficialName(next,data)).toBe("2027 CROWNS Eclipse FOCUS Jon Jones");
    const variant={name:"Blue Moon",signature_one_of_one:true,serial_limit:1} as CrownsVariant;
    expect(crownsOfficialName(next,data,variant)).toBe("2027 CROWNS Eclipse FOCUS Jon Jones Blue Moon 1/1");
    expect(crownsOfficialName(next,data,{...variant,name:"Gold",signature_one_of_one:false,serial_limit:null})).toBe("2027 CROWNS Eclipse FOCUS Jon Jones Gold");
  });
});


describe("2027 design directory and private development",()=>{
  it("includes empty approved lines and excludes resting inserts without losing archive cards",()=>{
    const slugs=["classic-base","best-in-the-world","immortalized","eclipse-base","lunar","four-nations","nova-base","dreamscape","focus","poster-collection","guest-edition","showcase","supersonic","crown-jewel","the-one-the-only"];
    const lines=slugs.map(slug=>({slug,active:true} as CrownsSeries));
    const archived={...cards[2]!,release_year:2026,subject_number:1,series_slug:"showcase"};
    const candidate={...cards[0]!,id:97,release_year:null,subject_number:null,series_slug:"four-nations",notes:"2027 DESIGN DRAFT: EARTH",is_published:false};
    const data={subjects,series:lines,cards:[archived,candidate],variants:[],copies:[],templates:[]} as CrownsData;
    const upcoming=crownsReleaseCatalog(data,"2027");
    expect(upcoming.series.map(s=>s.slug)).toEqual(slugs.slice(0,11));
    expect(upcoming.cards).toEqual([]);
    expect(crownsReleaseCounts(upcoming).designs).toBe(11);
    expect(crownsReleaseCatalog(data,"2026").series.map(s=>s.slug)).toEqual(["showcase"]);
    expect(crownsStudioCatalog(data,upcoming,"2027").cards).toEqual([candidate]);
    expect(crownsStudioCatalog(data,upcoming,"2026").cards).toEqual([]);
  });
});

describe("annual featured collection artwork",()=>{
  it("honors only a valid featured card for the selected release and series",()=>{
    const a={...cards[2]!,id:60,release_year:2026,series_slug:"classic-base",front_path:"first.png"};
    const b={...a,id:61,front_path:"chosen.png"};
    const c={...a,id:62,release_year:2027,front_path:"next.png"};
    const d={...a,id:63,series_slug:"lunar"};
    const retired={...a,id:64,retired_at:"2026-12-08"};
    const unready={...a,id:65,front_path:null,back_path:null};
    const all=[a,b,c,d,retired,unready];
    expect(crownsSeriesPreview(all,"classic-base",{"2026":61},"2026")?.id).toBe(61);
    expect(crownsSeriesPreview(all,"classic-base",{"2026":62},"2026")?.id).toBe(60);
    for(const invalid of [63,64,65]) expect(crownsSeriesPreview(all,"classic-base",{"2026":invalid},"2026")?.id).toBe(60);
    expect(crownsSeriesPreview(all,"classic-base",{"2026":61,"2027":62},"all")?.id).toBe(62);
    expect(crownsSeriesPreview(all,"classic-base",{"2026":61},"2028")).toBeNull();
  });
});

describe("collector filter display",()=>{
  it("uses title case and alphabetical order, excludes hiatus designs without deleting assignments",()=>{
    const lines=[
      {slug:"nova-base",name:"Nova Base",family:"nova",active:true},
      {slug:"the-four-nations",name:"THE FOUR NATIONS",family:"eclipse",active:true},
      {slug:"showcase",name:"SHOWCASE (on hiatus)",family:"classic",active:false},
      {slug:"best-in-the-world",name:"BEST IN THE WORLD",family:"classic",active:true},
      {slug:"focus",name:"FOCUS",family:"nova",active:true},
      {slug:"the-one-the-only",name:"THE ONE, THE ONLY",family:"independent",active:true},
    ] as CrownsSeries[];
    expect(crownsSeriesFilterOptions(lines,"all").map(crownsSeriesFilterLabel)).toEqual(["Best in the World","Focus","Nova Base","The Four Nations","The One, the Only"]);
    expect(crownsSeriesFilterOptions(lines,"nova").map(s=>s.slug)).toEqual(["focus","nova-base"]);
    expect(lines[3]?.name).toBe("BEST IN THE WORLD");
    const waiting={...cards[0]!,release_year:2027,series_slug:"showcase",subject_number:1};
    expect(filterCrownsCatalog([waiting],subjects,lines,all)).toEqual([waiting]);
  });
});
