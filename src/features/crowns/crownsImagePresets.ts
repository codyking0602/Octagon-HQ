export const useDerivatives = import.meta.env.VITE_CROWNS_DERIVATIVES === "true";
export type Preset = "thumb" | "viewer";
export function derivativeKey(source:string,preset:Preset) {
  return `derived/v1/${source}/${preset}.webp`;
}
export async function encodeCardFace(file:File) {
  const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  try {
    const result: {preset:Preset;blob:Blob}[]=[];
    for(const preset of ["thumb","viewer"] as const){
      const limit=preset==="thumb"?75_000:300_000;
      const edge=preset==="thumb"?480:1200;
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext("2d");
      if(!context)throw Error("Unable to prepare a card preview on this device.");
      context.imageSmoothingQuality="high";
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      let encoded:Blob|null=null;
      for(const quality of [0.90,0.85,0.80,0.75,0.70]){
        encoded=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",quality));
        if(encoded?.type!=="image/webp")throw Error("This browser cannot encode WebP previews.");
        if(encoded.size>0 && encoded.size<=limit)break;
      }
      if(!encoded || !encoded.size || encoded.size>limit)throw Error("This artwork needs an individually prepared preview.");
      result.push({preset,blob:encoded});
    }
    return result;
  } finally {bitmap.close();}
}
