import {cupBracketPoints,cupGroupPoints,cupRankLabel,type CupBracketPicks} from "./nbaCup2026";
import type {CupStandingMember} from "./nbaCupRepository";

export type CupBracketEntry={profile_id:string;picks:CupBracketPicks;profiles:{display_name:string}};

export function cupStandings(members:CupStandingMember[],entries:CupBracketEntry[],results:CupBracketPicks,settled=true){
  // A member can enter either stage independently. Count each profile exactly once.
  const entrants=new Map(members.map(member=>[member.profile_id,member]));
  const brackets=new Map(entries.map(entry=>[entry.profile_id,entry.picks]));
  for(const {profile_id,profiles} of entries){
    if(!entrants.has(profile_id))entrants.set(profile_id,{profile_id,display_name:profiles.display_name,picks:{}});
  }
  const rows=Array.from(entrants.values(),member=>{
    const bracket=brackets.get(member.profile_id)??{};
    const group=cupGroupPoints(member.picks);
    const knockout=cupBracketPoints(bracket,results);
    return {...member,bracket,group,knockout,total:group+knockout};
  });
  if(settled)rows.sort((a,b)=>b.total-a.total||a.display_name.localeCompare(b.display_name));
  const totals=rows.map(row=>row.total);
  return rows.map(row=>({...row,rank:cupRankLabel(row.total,totals)}));
}
