import { describe, expect, it } from "vitest";
import { crownsLaunchVisibility } from "./CrownsLaunch";
const fresh = { profileId: "member", announced: false, visited: false };
describe("CROWNS one-time arrival", () => {
  it("only shows the announcement on HQ home for an eligible member", () => {
    expect(crownsLaunchVisibility(fresh, "member", "/")).toEqual({showDialog:true, showArrow:false});
    expect(crownsLaunchVisibility(fresh, "another", "/").showDialog).toBe(false);
    expect(crownsLaunchVisibility(fresh, null, "/").showDialog).toBe(false);
    expect(crownsLaunchVisibility(fresh, "member", "/picks").showDialog).toBe(false);
  });
  it("shows the arrow after dismissal until the first visit", () => {
    const dismissed = {...fresh, announced:true};
    expect(crownsLaunchVisibility(dismissed, "member", "/")).toEqual({showDialog:false, showArrow:true});
    expect(crownsLaunchVisibility(dismissed, "member", "/crowns/gallery").showArrow).toBe(false);
    expect(crownsLaunchVisibility({...dismissed, visited:true}, "member", "/")).toEqual({showDialog:false, showArrow:false});
  });
});
