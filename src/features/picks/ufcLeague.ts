import { z } from "zod";

const member = z.object({
  id:z.string(), name:z.string(), titles:z.array(z.number()), entered:z.number(),
  wins:z.number(), podiums:z.number(), correct:z.number(), incorrect:z.number(),
  perfect:z.number(), hits:z.number(), locks:z.number(),
});
export const leagueSchema = z.object({
  members:z.array(member),
  podiums:z.array(z.object({
    season:z.number(), place:z.number(), score:z.number(), id:z.string(), name:z.string(),
  })),
});
export type UfcLeague = z.infer<typeof leagueSchema>;
export type UfcCareer = z.infer<typeof member>;
