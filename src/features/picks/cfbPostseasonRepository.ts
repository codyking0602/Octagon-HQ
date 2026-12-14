import {getSupabaseClient} from "../../lib/supabase";
import type {Contest,PostseasonGame,PostseasonPicks,ChampionshipOdds} from "./cfbPostseason";
export type PostseasonStanding={contest:Contest;profile_id:string;display_name:string;points:number;settled:number;completed?:number;revealed_picks?:PostseasonPicks};
export type PostseasonSnapshot={games:PostseasonGame[];picks:PostseasonPicks;server_now:string;championship_odds?:ChampionshipOdds|null;logos?:Record<string,string>;standings:PostseasonStanding[]};
async function request(p?:{p_contest:Contest;p_picks:PostseasonPicks}):Promise<PostseasonSnapshot>{
 const client=getSupabaseClient();if(!client)throw new Error("Postseason unavailable");
 const {data,error}=p?await client.rpc("save_cfb_postseason_2026",p):await client.rpc("get_cfb_postseason_2026");
 if(error||!data||!Array.isArray(data.games)||!Array.isArray(data.standings)||!data.picks||!Number.isFinite(Date.parse(data.server_now)))throw new Error("Could not verify postseason picks. Refresh and try again.");
 if(p&&Object.entries(p.p_picks).some(([id,team])=>data.picks[id]!==team))throw new Error("Pick save was not confirmed.");
 return data as PostseasonSnapshot;
}
export const loadPostseason=()=>request();
export const savePostseason=(contest:Contest,picks:PostseasonPicks)=>request({p_contest:contest,p_picks:picks});
