import {cleanup,renderHook,waitFor} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {useFaceLinks} from "./crownsDelivery";
const sign=vi.hoisted(()=>vi.fn(async(paths:string[])=>({data:paths.map(path=>({path,signedUrl:"signed/"+path}))})));
vi.mock("./crownsImagePresets",async(importOriginal)=>({
  ...await importOriginal<typeof import("./crownsImagePresets")>(),useDerivatives:true,
}));
vi.mock("./crownsData",()=>({CROWNS_ASSETS_BUCKET:"crowns-card-assets",crownsClient:()=>({storage:{from:()=>({createSignedUrls:sign})}})}));
afterEach(()=>{cleanup();sign.mockClear();});
it("signs selected viewer derivatives and waits for explicit original mode",async()=>{
  const viewer=renderHook(()=>useFaceLinks("front.png","back.png","viewer",true));
  await waitFor(()=>expect(viewer.result.current.front).toBe("signed/derived/v1/front.png/viewer.webp"));
  const original=renderHook(({open})=>useFaceLinks("front.png","back.png","original",open),{initialProps:{open:false}});
  expect(sign).toHaveBeenCalledTimes(1);
  original.rerender({open:true});
  await waitFor(()=>expect(original.result.current.back).toBe("signed/back.png"));
  expect(sign.mock.calls.map(call=>call[0])).toEqual([["derived/v1/front.png/viewer.webp","derived/v1/back.png/viewer.webp"],["front.png","back.png"]]);
});
