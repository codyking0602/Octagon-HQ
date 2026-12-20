import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { derivativeKey, encodeCardFace } from "./crownsImagePresets";

const { softwareEncode } = vi.hoisted(() => ({softwareEncode: vi.fn()}));
vi.mock("@jsquash/webp/encode.js",()=>({default:softwareEncode}));
function webpBuffer(size=32){
  const bytes=new Uint8Array(size);
  bytes.set([82,73,70,70],0);
  bytes.set([87,69,66,80],8);
  return bytes.buffer;
}
const close=vi.fn();
const getImageData=vi.fn();
const drawImage=vi.fn();
beforeEach(()=>{
  vi.clearAllMocks();
  softwareEncode.mockResolvedValue(webpBuffer());
  vi.stubGlobal("createImageBitmap",vi.fn(async()=>({width:825,height:1125,close})));
  vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({
    drawImage,getImageData,imageSmoothingQuality:"high",
  } as unknown as CanvasRenderingContext2D);
  getImageData.mockReturnValue({data:new Uint8ClampedArray(4),width:1,height:1});
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
describe("optimized Crowns previews",()=>{
  const file=()=>new File(["original"],"card.png",{type:"image/png"});
  it("keeps native WebP encoding and existing private derivative keys",async()=>{
    const native=vi.spyOn(HTMLCanvasElement.prototype,"toBlob").mockImplementation(cb=>cb(new Blob([webpBuffer()],{type:"image/webp"})));
    const previews=await encodeCardFace(file());
    expect(previews.map(p=>p.preset)).toEqual(["thumb","viewer"]);
    expect(native).toHaveBeenCalledTimes(2);
    expect(softwareEncode).not.toHaveBeenCalled();
    expect(derivativeKey("cards/223/front.png","thumb")).toBe("derived/v1-cards_223_front.png-thumb.webp");
    expect(close).toHaveBeenCalledOnce();
  });
  it.each(["image/png",null])("uses software WebP when native returns %s",async(type)=>{
    const native=vi.spyOn(HTMLCanvasElement.prototype,"toBlob").mockImplementation(cb=>cb(type?new Blob(["png"],{type}):null));
    const previews=await encodeCardFace(file());
    expect(native).toHaveBeenCalledOnce();
    expect(softwareEncode).toHaveBeenCalledTimes(2);
    expect(previews.every(p=>p.blob.type==="image/webp")).toBe(true);
    expect(previews[0].blob.size).toBeLessThanOrEqual(75000);
    expect(previews[1].blob.size).toBeLessThanOrEqual(300000);
    expect(close).toHaveBeenCalledOnce();
  });
  it("retries quality to enforce the size ceiling on software output",async()=>{
    vi.spyOn(HTMLCanvasElement.prototype,"toBlob").mockImplementation(cb=>cb(null));
    softwareEncode.mockResolvedValueOnce(webpBuffer(76000)).mockResolvedValueOnce(webpBuffer(74000));
    const previews=await encodeCardFace(file());
    expect(previews[0].blob.size).toBe(74000);
    expect(softwareEncode.mock.calls[0][1].quality).toBe(90);
    expect(softwareEncode.mock.calls[1][1].quality).toBe(85);
  });
  it("rejects malformed software output and closes the decoded bitmap",async()=>{
    vi.spyOn(HTMLCanvasElement.prototype,"toBlob").mockImplementation(cb=>cb(null));
    softwareEncode.mockResolvedValueOnce(new Uint8Array(16).buffer);
    await expect(encodeCardFace(file())).rejects.toThrow("Unable to encode optimized card previews");
    expect(close).toHaveBeenCalledOnce();
  });
});
