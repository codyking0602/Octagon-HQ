import { expect, it } from "vitest";
import { skcsSchedule } from "./skcsSchedule";

const date="2027-01-23T22:00Z";
const start=Date.parse(date);
function fight(id:string, first:string, second:string) {
  return { id,date,status:{type:{state:"pre",name:"STATUS_SCHEDULED"}},
    competitors:[first,second].map((displayName,i)=>({
      id:id+i,athlete:{displayName},records:[{name:"overall",summary:"1-0-0"}],winner:false,
    })) };
}
function week() {
  return {events:[{id:"123",name:"UFC Fight Night",date,competitions:[
    fight("1","Test","Opponent"), fight("2","Ty Miller","Christopher Alvidrez"),
    fight("3","Neil Magny","Daniil Donchenko"),
  ]}]};
}
it("shows only roster matches in fight week and moves estimates on cancellations",()=>{
  const feed=week();
  expect(skcsSchedule(feed,start-8*86400000)).toEqual([]);
  expect(skcsSchedule(feed,start)).toMatchObject([
    {slug:"ty-miller",expected:"2027-01-23T22:30:00.000Z"},
    {slug:"daniil-donchenko",expected:"2027-01-23T23:00:00.000Z"},
  ]);
  feed.events[0]!.competitions[1]!.status.type.name="STATUS_CANCELED";
  expect(skcsSchedule(feed,start)).toMatchObject([{slug:"daniil-donchenko",expected:"2027-01-23T22:30:00.000Z"}]);
});
it("tracks late progress, replacements and explicit verdicts without guessing",()=>{
  const feed=week();
  const fights=feed.events[0]!.competitions;
  fights[0]!.status.type.state="in";
  fights[1]=fight("7","Ty Miller","Replacement");
  expect(skcsSchedule(feed,start+3600000)[0]).toMatchObject({
    slug:"ty-miller",opponent:"Replacement",expected:"2027-01-23T23:10:00.000Z",
  });
  fights[1].status.type.state="post";
  expect(skcsSchedule(feed,start)[0]!.result).toBeNull();
  fights[1].competitors[1]!.winner=true;
  expect(skcsSchedule(feed,start)[0]!.result).toBe("Loss");
});
