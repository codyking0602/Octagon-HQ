import { CFP_LOCK_AT, postseasonOptions, postseasonPoints, type PostseasonGame, type PostseasonPicks } from "./cfbPostseason";
import { CFP_ROUNDS, cfpRoundGames } from "./cfpBracketPresentation";
import type { PostseasonSnapshot, PostseasonStanding } from "./cfbPostseasonRepository";

export type Contender = PostseasonStanding & {
  picks: PostseasonPicks; rank: number; tied: boolean; maximum: number;
  solo: number; shared: number;
};
export type Finish = { winners: string[]; score: number; results: PostseasonPicks };

export function pickGroups(game: PostseasonGame, entries: Contender[]) {
  const byTeam = new Map<string, Contender[]>();
  for (const row of entries) {
    const team = row.picks[game.id];
    if (!team) continue;
    if (!byTeam.has(team)) byTeam.set(team,[]);
    byTeam.get(team)!.push(row);
  }
  return Array.from(byTeam, ([team, members]) => ({team, members}))
    .sort((a,b)=>b.members.length - a.members.length || a.team.localeCompare(b.team));
}

// Validate the actual tree before describing eliminations. A feed gap, duplicate
// feeder or missing entry detail must never look like a mathematical knockout.
function coherent(games: PostseasonGame[], now: number) {
  if (games.length !== 11 || new Set(games.map(g=>g.id)).size !== 11) return false;
  const used = new Set<string>(), teams = new Set<string>();
  const results: PostseasonPicks = {};
  for (const [i,g] of games.entries()) {
    if (g.points !== (i<4 ? 1 : i<8 ? 2 : i<10 ? 4 : 8)) return false;
    const sources = [g.from_a,g.from_b].filter(Boolean);
    if (sources.length !== (i<4 ? 0 : i<8 ? 1 : 2)) return false;
    for (const [team,from] of [[g.team_a,g.from_a],[g.team_b,g.from_b]]) {
      if (team && !from && !teams.has(team)) teams.add(team);
      else if (!team && from && !used.has(from) && games.some(p=>p.id===from && p.points*2===g.points)) used.add(from);
      else return false;
    }
    if (g.winner != null) {
      const options = postseasonOptions(g,results);
      if (!(Date.parse(g.kickoff_at)<=now) || options.length!==2 || !options.includes(g.winner)) return false;
      results[g.id]=g.winner;
    }
  }
  return teams.size===12 && used.size===10;
}

function places<T extends {points:number}>(rows:T[]) {
  const ordered = [...rows].sort((a,b)=>b.points-a.points);
  let rank=1;
  return ordered.map((r,i)=>{
    if (i && ordered[i-1].points!==r.points) rank=i+1;
    return {...r, rank, tied:rank!==i+1 || ordered[i+1]?.points===r.points};
  });
}

// Only server-revealed picks and official points enter this projection. Walk
// each legal continuation once (at most 2^11). Every entry faces the SAME
// winners. Independent ceilings cannot prove that someone can share or win.
export function cfpRace(snapshot: PostseasonSnapshot) {
  const now=Date.parse(snapshot.server_now);
  if (!(now>=CFP_LOCK_AT)) return null;
  const games=snapshot.games.filter(g=>g.contest==="cfp").sort((a,b)=>a.position-b.position);
  if (!coherent(games,now)) return null;
  const members=snapshot.standings.filter(s=>s.contest==="cfp" && s.completed!==0);
  if (new Set(members.map(s=>s.profile_id)).size!==members.length) return null;
  const entrants:Contender[]=[];
  for (const s of places(members)) {
    const picks=s.revealed_picks;
    if (!picks || !Object.keys(picks).length || (s.completed!=null && Object.keys(picks).length!==s.completed) ||
        postseasonPoints(games,picks)!==s.points || Object.keys(picks).some(id=>!games.some(g=>g.id===id))) return null;
    entrants.push({...s,picks,maximum:s.points,solo:0,shared:0});
  }

  const finishes: Finish[]=[];
  const results:PostseasonPicks={};
  const scores=entrants.map(r=>r.points);
  function walk(index:number) {
    if (index===games.length) {
      const score=Math.max(...scores);
      const winners:string[]=[];
      entrants.forEach((row,i)=>{
        row.maximum=Math.max(row.maximum,scores[i]);
        if(scores[i]===score) winners.push(row.profile_id);
      });
      entrants.forEach((row,i)=>{
        if(scores[i]===score) {
          if (winners.length===1) row.solo++;
          else row.shared++;
        }
      });
      finishes.push({winners,score,results:{...results}});
      return;
    }
    const game=games[index];
    if (game.winner) {
      results[game.id]=game.winner;
      walk(index+1);
      return;
    }
    for (const team of postseasonOptions(game,results)) {
      results[game.id]=team;
      const gains=entrants.map(r=>r.picks[game.id]===team ? game.points : 0);
      gains.forEach((n,i)=>scores[i]+=n);
      walk(index+1);
      gains.forEach((n,i)=>scores[i]-=n);
    }
  }
  if(entrants.length) walk(0);

  const rounds=CFP_ROUNDS.map(round=>{
    const matches=cfpRoundGames(games,round.id);
    const through=games.filter(g=>g.points<=round.points);
    const closed=through.every(g=>!!g.winner);
    const board=closed ? places(entrants.map(row=>({
      id:row.profile_id, name:row.display_name, points:postseasonPoints(through,row.picks),
      earned:postseasonPoints(matches,row.picks),
    }))) : [];
    return {...round,matches,closed,board};
  });
  const title=games[10];
  const distribution=pickGroups(title,entrants);
  const split=games.slice(0,4).map(game=>({game,groups:pickGroups(game,entrants)}))
    .filter(item=>item.groups.length===2)
    .sort((a,b)=>b.groups[1].members.length-a.groups[1].members.length)[0];
  return {games,entrants,finishes,rounds,distribution,split,title,
    pending:games.filter(g=>!g.winner), complete:rounds[3].closed};
}
export type Race = NonNullable<ReturnType<typeof cfpRace>>;
export type Round = Race["rounds"][number];
export const rankText = (row:{rank:number;tied:boolean}) => (row.tied ? "T-" : "#")+row.rank;
export function eligibility(row:Contender, total:number, complete:boolean) {
  if (complete) return row.rank===1 ? (row.tied ? "Co-champion" : "Champion") : "Final";
  if (row.solo===total) return "Clinched";
  if (row.solo) return row.solo+row.shared===total ? "At least a tie" : "Can win";
  if (row.shared) return row.shared===total ? "Share clinched" : "Tie only";
  return "Eliminated";
}
