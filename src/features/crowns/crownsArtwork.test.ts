import { describe, it, expect } from "vitest";
import { artworkCards, artworkTarget, artworkProgress, orderedArtworkPair } from "./crownsArtwork";
import type { CrownsData } from "./crownsData";

const data = {
  cards:[
    {id:189,subject_id:1,release_year:2026,subject_number:1,series_slug:"classic-base"},
    {id:251,subject_id:2,release_year:2026,subject_number:12,series_slug:"lunar"},
    {id:252,subject_id:2,release_year:2026,subject_number:3,series_slug:"eclipse-base"},
    {id:13,subject_id:2,release_year:null,subject_number:null,series_slug:null},
  ], variants:[{id:77,card_id:251}]
} as unknown as CrownsData;
describe("safe CROWNS artwork upload",()=>{
  it("never selects the first card for a missing or mismatched selection",()=>{
    expect(artworkTarget(data,null,null,null)).toBeNull();
    expect(artworkTarget(data,2,189,"standard")).toBeNull();
    expect(artworkTarget(data,2,null,"standard")).toBeNull();
    expect(artworkTarget(data,2,251,null)).toBeNull();
    expect(artworkTarget(data,2,251,"standard")?.row.id).toBe(251);
  });
  it("excludes historical slots and isolates parallel artwork",()=>{
    expect(artworkCards(data).map(c=>c.id)).toEqual([189,251,252]);
    expect(artworkTarget(data,2,13,"standard")).toBeNull();
    expect(artworkTarget(data,2,252,77)).toBeNull();
    expect(artworkTarget(data,2,251,77)?.kind).toBe("variants");
  });
  it("updates progress from saved faces without losing physical print state",()=>{
    expect(artworkProgress("planned",null,null)).toBe("planned");
    expect(artworkProgress("planned","front",null)).toBe("designing");
    expect(artworkProgress("designing","front","back")).toBe("finished");
    expect(artworkProgress("printed","front","back")).toBe("printed");
  });
});

it("maps the first picked image to front and the second to back",()=>{
 expect(orderedArtworkPair(["front","back"])).toEqual(["front","back"]);
 expect(orderedArtworkPair(["back","front"])).toEqual(["back","front"]);
 expect(orderedArtworkPair(["front"])).toBeNull();
 expect(orderedArtworkPair(["a","b","c"])).toBeNull();
});

it("keeps retired subjects out of upload choices without deleting their records",()=>{
  const retired = {...data.cards[0]!,retired_at:"2026-12-02T00:00:00Z"};
  const snapshot = {...data,cards:[retired,...data.cards.slice(1)]};
  expect(artworkCards(snapshot).map(c=>c.id)).not.toContain(retired.id);
  expect(artworkTarget(snapshot,retired.subject_id,retired.id,"standard")).toBeNull();
  expect(snapshot.cards[0]).toEqual(retired);
});
