import { useEffect, useState } from "react";
import { shareAppLink, shareArtworkFiles } from "../../app/nativeShare";
import type { CrownsCardShare } from "./crownsCardShare";

type Face = "front" | "back";
type Prepared = { source: string; file: File; download: string };
const extensions: Record<string,string> = {"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/heic":"heic"};
export function CrownsOriginalArtwork({title,face,frontSrc,backSrc,onFaceChange,onReturn,shareCard,availableFaces}: {
  title:string; shareCard?:CrownsCardShare; face:Face; frontSrc?:string; backSrc?:string;
  availableFaces?: Partial<Record<Face, boolean>>;
  onFaceChange:(face:Face)=>void; onReturn:()=>void;
}) {
  const source = face === "front" ? frontSrc : backSrc;
  const explicitSignedFace = availableFaces !== undefined;
  const [prepared,setPrepared] = useState<Prepared|null>(null);
  const [problem,setProblem] = useState("");
  const [fallbackSource,setFallbackSource] = useState("");
  const [feedback,setFeedback] = useState("");
  const [busy,setBusy] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    setPrepared(null);setProblem("");setFallbackSource("");setFeedback("");setBusy(false);
    if (!source) return;
    const controller = new AbortController();
    let download = "";
    void (async()=>{
      try {
        const response=await fetch(source,{signal:controller.signal});
        if(!response.ok) throw Error("Artwork could not be retrieved.");
        const blob=await response.blob();
        if(controller.signal.aborted) return;
        const extension=extensions[blob.type];
        if(!extension || !blob.size) throw Error("Image file type unavailable.");
        const safeTitle=title.replace(/[^a-zA-Z0-9 -]/g,"").trim().slice(0,100)||"Crowns card";
        const file=new File([blob],safeTitle+" - "+face+"."+extension,{type:blob.type});
        download=URL.createObjectURL(file);
        setPrepared({source,file,download});
      } catch {
        if(!controller.signal.aborted) {
          if (!explicitSignedFace) setFallbackSource(source);
          setProblem(explicitSignedFace ? "Original artwork unavailable." : "Image sharing unavailable. Touch and hold the image to save or share it.");
        }
      }
    })();
    return()=>{controller.abort();if(download)URL.revokeObjectURL(download);};
  },[source,title,face,attempt,explicitSignedFace]);
  const current=prepared?.source===source?prepared:null;
  async function share() {
    if(!current||busy)return;
    setBusy(true);setFeedback("");
    const outcome=await shareArtworkFiles([current.file]);
    if(outcome==="unavailable")setFeedback("Use Save image or touch and hold the image to share on this device.");
    setBusy(false);
  }
  async function shareWithDetails() {
    if (!shareCard || !current || busy) return;
    setBusy(true);setFeedback("");
    const message=shareCard.title+" — See more about this card on The HQ.";
    try {
      const result=await shareAppLink({title:shareCard.title,text:message,url:shareCard.url,files:[current.file],fallbackText:message});
      if(result==="copied")setFeedback("Card link and name copied. Use Share image to send the original artwork.");
      if(result==="unavailable")setFeedback("Share unavailable. Use Share image or open the card link below.");
    } finally {setBusy(false);}
  }
  return <div className="crowns-original-pane">
    <header className="crowns-viewer__bar">
      <button type="button" onClick={onReturn} autoFocus aria-label="Return to card viewer">‹ Back</button>
      <strong>{title} · Original</strong>
    </header>
    <div className="crowns-original-body">
      {/* Reuse the exact file bytes already fetched for sharing. Only use the
          direct image URL if the fetch or local image presentation fails. */}
      {source ? (current || fallbackSource === source ? <img className="crowns-original-image" src={fallbackSource === source ? source : current!.download} alt={title+" — "+face+" original artwork"} onError={() => { if (!explicitSignedFace) setFallbackSource(source); else setProblem("Original preview unavailable. Use Save image or Retry."); }}/> : null) : <p>Artwork unavailable</p>}
      <p className="crowns-original-hint">{face==="back"?"Touch and hold the QR code to open its link.":"Touch and hold the image to use your device’s image actions."}</p>
      <div className="crowns-full-artwork__sides" role="group" aria-label="Original image side">
        {(["front","back"] as const).map(side=><button key={side} type="button" aria-pressed={face===side}
          disabled={!(availableFaces ? availableFaces[side] : side==="front"?frontSrc:backSrc)||busy} onClick={()=>onFaceChange(side)}>{side==="front"?"Front":"Back"}</button>)}
      </div>
      <div className="crowns-original-actions">
        {shareCard&&<button type="button" className="crowns-action" disabled={!current||busy} onClick={()=>void shareWithDetails()}>Share card</button>}
        <button type="button" className="crowns-action" disabled={!current||busy} onClick={()=>void share()}>{busy?"Sharing…":"Share image"}</button>
        {current&&<a className="crowns-action crowns-action--outline" href={current.download} download={current.file.name}>Save image</a>}
      </div>
      {source&&!current&&!problem&&<p role="status">Preparing image for sharing…</p>}
      {problem&&<p role="status">{problem} <button type="button" onClick={()=>setAttempt(n=>n+1)}>Retry</button></p>}
      {feedback&&<p role="status">{feedback}{shareCard&&feedback.startsWith("Share unavailable")&&<> <a href={shareCard.url}>Card link</a></>}</p>}
    </div>
  </div>;
}
