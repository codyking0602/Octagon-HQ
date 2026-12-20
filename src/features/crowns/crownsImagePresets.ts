// Use private previews in production. An explicit false restores the legacy build.
const previewFlag = import.meta.env.VITE_CROWNS_DERIVATIVES;
export const useDerivatives = previewFlag === undefined ? import.meta.env.PROD : previewFlag === "true";
export type Preset = "thumb" | "viewer";
export function derivativeKey(source:string,preset:Preset) {
  return `derived/v1-${source.replace(/\//g, "_")}-${preset}.webp`;
}
export async function encodeCardFace(file:File) {
  const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  // WebKit can decode WebP but its canvas encoder may return PNG or null.
  // Load the same-origin, bundled libwebp WASM encoder only on that path.
  let softwareOnly=false;
  async function encode(canvas:HTMLCanvasElement, context:CanvasRenderingContext2D, quality:number){
    if(!softwareOnly){
      const native=await new Promise<Blob|null>(resolve=>{
        try { canvas.toBlob(resolve,"image/webp",quality); } catch { resolve(null); }
      });
      if(native?.type==="image/webp" && native.size>0)return native;
      softwareOnly=true;
    }
    try{
      const {default:encodeWebp}=await import("@jsquash/webp/encode.js");
      const data=await encodeWebp(context.getImageData(0,0,canvas.width,canvas.height),{
        quality:Math.round(quality*100),
      });
      const header=new Uint8Array(data,0,Math.min(12,data.byteLength));
      if(header.length<12 || String.fromCharCode(...header.subarray(0,4))!=="RIFF" ||
        String.fromCharCode(...header.subarray(8,12))!=="WEBP"){
        throw Error("Invalid WebP output");
      }
      return new Blob([data],{type:"image/webp"});
    }catch{
      throw Error("Unable to encode optimized card previews on this device. Please retry.");
    }
  }
  try {
    const result: {preset:Preset;blob:Blob}[]=[];
    for(const preset of ["thumb","viewer"] as const){
      const limit=preset==="thumb"?75_000:300_000;
      const edges=preset==="thumb"?[480,464,448,432,416,400]:[1200,1152,1104,1056,1008,960];
      const canvas=document.createElement("canvas");
      let encoded:Blob|null=null;
      for (const edge of edges) {
        const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        const context=canvas.getContext("2d");
        if(!context)throw Error("Unable to prepare a card preview on this device.");
        context.imageSmoothingQuality="high";
        context.drawImage(bitmap,0,0,canvas.width,canvas.height);
        for(const quality of [0.90,0.85,0.80,0.75,0.70]){
          encoded=await encode(canvas,context,quality);
          if(encoded.size>0 && encoded.size<=limit)break;
        }
        if(encoded && encoded.size>0 && encoded.size<=limit)break;
      }
      if(!encoded || !encoded.size || encoded.size>limit)throw Error("This artwork needs an individually prepared preview.");
      result.push({preset,blob:encoded});
    }
    return result;
  } finally {bitmap.close();}
}
