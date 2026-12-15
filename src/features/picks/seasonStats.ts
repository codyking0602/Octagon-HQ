import type { SeasonEdition } from "./seasonRevealRepository";

export type Member = SeasonEdition["members"][number];
export const attempts = (m: Member) => m.correct + m.incorrect;
export const percent = (n:number,d:number) => d ? (100*n/d).toFixed(1)+"%" : "—";
export const qualified = (m:Member) => m.entered >= 5 && attempts(m) >= 25;
export const cardDate = (date:string) => new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{
  year:"numeric",month:"short",day:"numeric",timeZone:"UTC",
});

export function group(e:SeasonEdition) {
  const sum = (key:"correct"|"incorrect"|"entered"|"hits"|"locks"|"perfect") =>
    e.members.reduce((total,m)=>total+m[key],0);
  const correct=sum("correct");
  return {correct, predictions:correct+sum("incorrect"), entered:sum("entered"),
    hits:sum("hits"), locks:sum("locks"), perfect:sum("perfect")};
}

export function accuracyRank(e:SeasonEdition, m:Member) {
  if (!qualified(m)) return null;
  return 1+e.members.filter(p=>qualified(p) && p.correct*attempts(m)>m.correct*attempts(p)).length;
}

export function awards(e:SeasonEdition) {
  const winners = (score:(m:Member)=>number) => {
    const best=Math.max(0,...e.members.map(score));
    return best ? e.members.filter(m=>score(m)===best) : [];
  };
  return [
    {title:"Sharpshooter", icon:"target", people:e.members.filter(m=>accuracyRank(e,m)===1),
      detail:(m:Member)=>percent(m.correct,attempts(m))+" · "+m.correct+"/"+attempts(m)+" picks"},
    {title:"Giant Slayer", icon:"bolt", people:winners(m=>m.upset?.odds??0),
      detail:(m:Member)=>"+"+m.upset!.odds+" · "+m.upset!.fighter},
    {title:"Performance of the Year", icon:"star", people:winners(m=>m.best?.points??0),
      detail:(m:Member)=>m.best!.points+" pts · "+m.best!.correct+"–"+m.best!.incorrect+" · "+m.best!.title},
  ].filter(a=>a.people.length);
}

export function raceNote(e:SeasonEdition, index:number) {
  const frame=e.race[index];
  const prior=e.race[index-1];
  const name=(id:string)=>e.standings.find(p=>p.id===id)?.name;
  const first=frame.rows.filter(r=>r.rank===1);
  const names=first.map(p=>name(p.id)).join(" + ");
  if (!first.length) return "Awaiting the first entry";
  if (first.length>1) return names+" share the lead.";
  if (prior && !prior.rows.some(r=>r.id===first[0].id && r.rank===1)) return names+" moves into first.";
  if (prior?.rows.filter(r=>r.rank===1).length>1) return names+" takes the outright lead.";
  const second=frame.rows[1];
  if (!second) return names+" leads.";
  if (first[0].score===second.score) return names+" leads on tiebreakers.";
  const gap=first[0].score-second.score;
  const previous=prior?.rows[1] ? prior.rows[0].score-prior.rows[1].score : null;
  const label=gap.toFixed(2)+" pts";
  const runnersUp=frame.rows.filter(r=>r.rank===2);
  const challenger=name(second.id);
  if (runnersUp.length>1) return runnersUp.map(r=>name(r.id)).join(" + ")+" share second, "+label+" back.";
  if (prior?.rows.some(r=>r.id===second.id && r.rank>2)) return challenger+" moves up to second, "+label+" back.";
  if (previous!=null && gap<previous) return challenger+" closes the gap to "+label+".";
  if (previous!=null && gap>previous) return names+" stretches the lead to "+label+".";
  return names+" leads by "+label+".";
}
