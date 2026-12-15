import { z } from "zod";
import { getSupabaseClient } from "../../lib/supabase";

const identity = z.object({
  id: z.string(), name: z.string(), wins: z.number(), podiums: z.number(), entered: z.number(),
});
const split = z.tuple([z.number(),z.number()]);
const edition = z.object({
  season: z.number(), official: z.number(), total: z.number(), start: z.string(),
  fights: z.number().nullish(),
  race: z.array(z.object({
    title:z.string(), date:z.string(), rows:z.array(z.object({
      id:z.string(), score:z.number(), rank:z.number(), place:z.number().nullable(), points:z.number().nullish(),
    })),
  })).default([]),
  standings: z.array(identity.extend({ rank: z.number(), score: z.number() })).min(1),
  members: z.array(identity.extend({
    correct: z.number(), incorrect: z.number(), perfect: z.number(), locks: z.number(), hits: z.number(),
    best:z.object({title:z.string(),points:z.number(),correct:z.number(),incorrect:z.number()}).nullish(),
    splits:z.object({main:split, favorite:split, dog:split, streak:z.number().nullable()}).nullish(),
    upset: z.object({ fighter: z.string(), odds: z.number(), event: z.string() }).nullable(),
  })),
});
const broadcast = z.object({ edition, token: z.string().optional(), published: z.boolean() });
export type SeasonReveal = z.infer<typeof broadcast>;
export type SeasonEdition = SeasonReveal["edition"];

export async function loadSeasonReveal(year: number) {
  const client = getSupabaseClient();
  if (!client) throw new Error("Reconnect to open the recap.");
  const { data, error } = await client.rpc("get_ufc_picks_reveal", { p_season: year });
  if (error) throw error;
  return broadcast.nullable().parse(data);
}

export async function publishSeasonReveal(year: number, token: string) {
  const client = getSupabaseClient();
  if (!client) throw new Error("Reconnect to publish.");
  const { data, error } = await client.rpc("publish_ufc_picks_reveal", { p_season: year, p_token: token });
  if (error || typeof data !== "boolean") throw new Error("Check the edition and try again.");
  return data;
}

export function podiumNames(e: SeasonEdition, rank: number) {
  return e.standings.filter(s => s.rank === rank).map(s => s.name).join(" + ");
}

export function championshipPoster(e: SeasonEdition, member?: SeasonEdition["members"][number]) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const c = canvas.getContext("2d");
  if (!c) return Promise.reject(new Error("Canvas unavailable"));
  const gold = c.createLinearGradient(50, 0, 990, 0);
  ["#af7635","#ffecaa","#c58b41","#fff1bd","#b47629"].forEach((color,i) => gold.addColorStop(i/4,color));
  const light = c.createRadialGradient(540,380,30,540,380,730);
  light.addColorStop(0,"#372916"); light.addColorStop(1,"#080809");
  c.fillStyle = light; c.fillRect(0,0,1080,1350);
  const line = (value: string, y: number, size: number, ink: string | CanvasGradient = "#fff") => {
    c.fillStyle = ink; c.font = "900 " + size + "px Arial, sans-serif"; c.textAlign = "center";
    c.fillText(value,540,y,912);
  }
  c.strokeStyle = gold; c.lineWidth = 4; c.strokeRect(32,32,1016,1286);
  line("THE HQ     /     UFC PICKS     /     " + e.season,132,36,gold);
  for (const radius of [238,220]) {
    c.beginPath();
    for(let i=0;i<8;i++) {
      const angle = Math.PI*(2*i+1)/8;
      c.lineTo(540+radius*Math.cos(angle),438+radius*Math.sin(angle));
    }
    c.closePath(); c.stroke();
  }
  if (member) {
    const finish = e.standings.find(s=>s.id===member.id);
    const attempts = member.correct+member.incorrect;
    line(attempts ? (100*member.correct/attempts).toFixed(1)+"%" : "—",465,98,gold);
    line("ACCURACY",536,32);
    line("FULL YEAR    /    "+member.entered+" OF "+e.total+" CARDS",745,36,gold);
    line(member.name,904,140);
    line(member.correct+"–"+member.incorrect+" PICKS     /     "+member.wins+" WINS     /     "+member.podiums+" PODIUMS",1002,36);
    line("CHAMPIONSHIP    /    "+e.official+" EVENTS",1155,31,gold);
    line(finish ? "#"+finish.rank+"    ·    "+finish.score+" PTS" : "NO ENTRY",1250,62);
  } else {
    line("01",506,202,gold);
    line(e.standings[1]?.rank === 1 ? "CO-CHAMPIONS" : "CHAMPION",766,55,gold);
    line(podiumNames(e,1),918,145);
    line(e.standings[0].score + "  PTS     /     " + e.official + "  CHAMPIONSHIP EVENTS",1006,37,gold);
    line([2,3].filter(rank => podiumNames(e,rank)).map(rank => "0"+rank+"   "+podiumNames(e,rank)).join("       /       "),1170,48);
    line("OFFICIAL FINAL STANDINGS",1260,27,gold);
  }
  return new Promise<File>((resolve,reject) => canvas.toBlob(blob => blob
    ? resolve(new File([blob], "ufc-picks-" + e.season + (member ? "-season" : "") + ".png", {type:"image/png"}))
    : reject(new Error("Could not export")), "image/png"));
}
