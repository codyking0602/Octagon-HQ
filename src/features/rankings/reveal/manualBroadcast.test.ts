import { expect,it } from "vitest";
import { broadcastMoves, broadcastBoards, resolveBroadcast, compareBoards, type BroadcastEdition, type Placement } from "./history";
import { fighterName } from "./portraits";
import baseline from "../../../../scripts/ufc-ranking-baseline.json";
it("preserves five original highlights, appends the two SKCS moves, never fabricates OVR",()=>{
 const [prior,results,debut]=baseline.map(s=>s.fighters as Placement[]);
 const edition: BroadcastEdition={id:"ufc-335-v2",event:"UFC 335",changes:[...compareBoards(prior,results,"UFC 335"),...compareBoards(results,debut,"UFC 335")],skcs:[
 {slug:"damian-pinas",rank:4,previousRank:7,event:"UFC 335",reason:"4–0 UFC · 4 first-round finishes"},
 {slug:"bilal-hasan",rank:7,previousRank:4,event:"UFC 335",reason:"SKCS rank change"}]};
 const moves=broadcastMoves(edition);
 expect(moves).toHaveLength(7);
 expect(moves[0].slug).toBe("diego-lopes");
 expect(moves[5]).toMatchObject({board:"skcs",rank:4,movement:3,previous:{rank:7}});
 expect(moves[6]).toMatchObject({board:"skcs",movement:-3});
 expect(moves[5]).not.toHaveProperty("ovr");
 expect(fighterName("damian-pinas")).toBe("Damian Pinas");
 expect(broadcastBoards(edition)).toBe("ALL-TIME & SKCS");
 expect(resolveBroadcast([edition],null)).toBeUndefined();
 expect(resolveBroadcast([edition],"ufc-335")).toBe(edition);
 expect(resolveBroadcast([edition],"ufc-335-v2")).toBe(edition);
 expect(resolveBroadcast([edition],"draft")).toBeUndefined();
});
