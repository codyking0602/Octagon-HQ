// Offline coverage checker only. Does not sign, upload, change privacy, or return originals.
export const DERIVATIVE_LIMITS = Object.freeze({
 thumb:Object.freeze({maxBytes:75_000,maxLongEdge:480}),
 viewer:Object.freeze({maxBytes:300_000,maxLongEdge:1200}),
});
const originalPath=/^(cards|variants)\/([1-9][0-9]*)\/(front|back)-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(?:avif|webp|png|jpe?g)$/;
const sha=/^[0-9a-f]{64}$/;
export function derivativePath(source,preset){
 if(typeof source!=="string"||!originalPath.test(source)||!Object.hasOwn(DERIVATIVE_LIMITS,preset))return null;
 return "derived/v1-"+source.replaceAll("/", "_")+"-"+preset+".webp";
}
export function checkDerivativePair(source,sourceHash,rows){
 if(!sha.test(sourceHash??"")||!Array.isArray(rows)||rows.length!==2)return null;
 const checked={};
 for(const row of rows){
  const key=derivativePath(source,row?.preset), limit=key&&DERIVATIVE_LIMITS[row.preset];
  if(!limit||Object.hasOwn(checked,row.preset)||row.sourceSha256!==sourceHash||row.path!==key||row.mime!=="image/webp"||
    !Number.isSafeInteger(row.bytes)||row.bytes<=0||row.bytes>limit.maxBytes||
    ![row.width,row.height].every(n=>Number.isSafeInteger(n)&&n>0&&n<=limit.maxLongEdge)||
    !sha.test(row.sha256??"")||row.sha256===sourceHash)return null;
  checked[row.preset]=key;
 }
 return checked.thumb&&checked.viewer&&rows[0].sha256!==rows[1].sha256 ? Object.freeze(checked):null;
}
