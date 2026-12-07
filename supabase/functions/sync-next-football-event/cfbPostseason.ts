import {normalizeFootballFinalResult} from "./normalize.ts";
type Row={id:string;contest:string;position:number;kickoff_at:string;team_a:string|null;team_b:string|null;from_a:string|null;from_b:string|null;winner:string|null};
type Json=Record<string,any>;
const slug=(v:string)=>v.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
const teamKey=(v:string)=>slug(v).replace(/^miami-fl-hurricanes$/,"miami-hurricanes");
export async function settleCfbPostseason(admin:any,fetchDate:(date:string)=>Promise<Json[]>){
 const today=Date.now();
 if(today<Date.parse("2026-12-15T22:30:00Z")||today>=Date.parse("2027-02-01T00:00:00Z"))return {checked:0,finalized:0};
 const {data,error}=await admin.from("cfb_postseason_games_2026").select("*").order("position");
 if(error)throw error;
 const rows=(data??[]) as Row[];
 const byId=new Map(rows.map(r=>[r.id,r]));
 const dates=new Map<string,Json[]>();
 let checked=0,finalized=0;
 for(const row of rows){
  const kickoff=Date.parse(row.kickoff_at);
  if(row.winner||kickoff>today)continue;
  const a=row.team_a??byId.get(row.from_a??"")?.winner;
  const b=row.team_b??byId.get(row.from_b??"")?.winner;
  if(!a||!b)continue;
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(kickoff));
  const part=(type:string)=>parts.find(p=>p.type===type)?.value??"";
  const localDate=part("year")+part("month")+part("day");
  const utcDate=new Date(kickoff).toISOString().slice(0,10).replaceAll("-","");
  const queries=[...new Set([localDate,utcDate])];
  for(const date of queries)if(!dates.has(date))dates.set(date,await fetchDate(date));
  const events=[...new Map(queries.flatMap(date=>dates.get(date)??[]).map(event=>[String(event.id),event])).values()];
  checked++;
  const matches=events.flatMap(e=>{
   try{
    const result=normalizeFootballFinalResult(e,"college-football");
    if(!result||Date.parse(result.starts_at)!==kickoff)return [];
    const home=teamKey(result.home_team_slug),away=teamKey(result.away_team_slug);
    if(!((home===teamKey(a)&&away===teamKey(b))||(home===teamKey(b)&&away===teamKey(a)))||result.home_final_score===result.away_final_score)return [];
    const winning=result.home_final_score>result.away_final_score?home:away;
    return [{winner:winning===teamKey(a)?a:b,source_event_id:result.source_event_key}];
   }catch{return [];}
  });
  if(matches.length!==1)continue;
  const match=matches[0];
  const saved=await admin.from("cfb_postseason_games_2026").update(match).eq("id",row.id).is("winner",null).select("id");
  if(saved.error)throw saved.error;
  if(saved.data?.length){row.winner=match.winner;finalized++;}
 }
 return {checked,finalized};
}
