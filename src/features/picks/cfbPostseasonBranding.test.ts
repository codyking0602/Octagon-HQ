import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {postseasonTeamBrand,postseasonDateGroups,POSTSEASON_TEAM_BRANDS} from "./cfbPostseasonBranding";
describe("postseason presentation",()=>{
 it("covers every saved schedule identity with a nonempty logo and color",()=>{
  const sql=readFileSync("supabase/migrations/202612311555_cfb_postseason_picks_2026.sql","utf8");
  const names=[...sql.matchAll(/^\('[brq]\d+','(?:bowl|cfp)','\d+','(?:[^']|'')*','[^']+','((?:[^']|'')+)',(?:'((?:[^']|'')+)'|null),/gm)].flatMap(match=>[match[1],match[2]].filter(Boolean).map(name=>name.replaceAll("''","'")));
  expect(new Set(names).size).toBe(84);
  expect(Object.keys(POSTSEASON_TEAM_BRANDS).length).toBe(84);
  for(const name of names){const brand=postseasonTeamBrand(name);expect(brand.school).not.toBe(name);expect(brand.logo).toMatch(/^https:\/\/a\.espncdn\.com\/i\/teamlogos\/ncaa\/500\/\d+\.png$/);expect(brand.color).toMatch(/^#[\da-f]{6}$/i);}
  expect(postseasonTeamBrand("Miami (OH) RedHawks").logo).toContain("/193.png");
  expect(postseasonTeamBrand("Miami Hurricanes").logo).toContain("/2390.png");
  expect(postseasonTeamBrand("Texas State Bobcats").school).toBe("Texas State");
 });
 it("groups and sorts by Central calendar date, not UTC",()=>{
  const games=[{kickoff_at:"2026-12-16T23:00:00Z",id:"c"},{kickoff_at:"2026-12-16T03:00:00Z",id:"b"},{kickoff_at:"2026-12-15T22:30:00Z",id:"a"}];
  expect(postseasonDateGroups(games).map(g=>g.games.map(x=>x.id))).toEqual([["a","b"],["c"]]);
 });
});
