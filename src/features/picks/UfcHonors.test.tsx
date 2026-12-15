import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it } from "vitest";
import { Lifetime, UfcHomeHonors, SeasonHighlights } from "./UfcHonors";
import { leagueSchema } from "./ufcLeague";
import { ufcSeason } from "./ufcSeason";
import type { SportChampionship } from "../play/sportChampionshipRepository";
const prior = ufcSeason()-1;
const league = leagueSchema.parse({
  podiums:[{season:prior,place:1,score:910,id:"1",name:"Alex"}],
  members:[{name:"Alex",id:"1",titles:[prior],wins:5,podiums:8,entered:9,correct:17,incorrect:3,perfect:2,hits:3,locks:8}],
});
afterEach(cleanup);
it("links permanent titles to annual finals and shows weighted career accuracy",()=>{
  render(<MemoryRouter><Lifetime league={league}/></MemoryRouter>);
  expect(screen.getByText("Defending champion")).toBeVisible();
  expect(screen.getByText(/17–3 picks · 85.0%/)).toBeVisible();
  expect(screen.getByText("3–5 locks")).toBeVisible();
  expect(screen.getByText(/★ .* Champion/)).toHaveAttribute("href","/championship/ufc?season="+prior);
});
it("keeps defending honors in the following season only",()=>{
  const home=(year:number)=><MemoryRouter><UfcHomeHonors year={year} league={league}/></MemoryRouter>;
  const {rerender}=render(home(prior+1));
  expect(screen.getByText(/Alex · Defending champion/)).toBeVisible();
  rerender(home(prior+2));
  expect(screen.queryByText(/Defending champion/)).toBeNull();
});
it("requires a strict lead even against the rival ceiling",()=>{
  const data = {season:prior+1,event_counts:{picks:4},entries:[{rank:1,display_name:"Alex",
    scenarios:[{remaining:1,floor:285,rival:284},{remaining:2,floor:335,rival:335}]}]} as SportChampionship;
  render(<MemoryRouter><SeasonHighlights league={league} data={data}/></MemoryRouter>);
  expect(screen.getByText("Title secure")).toBeInTheDocument();
  expect(screen.getByText("Tiebreak")).toBeInTheDocument();
});
