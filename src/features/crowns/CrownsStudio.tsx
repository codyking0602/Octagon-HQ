import { CrownsPreview } from "./CrownsDisplay";
import { useEffect, useRef, useState } from "react";
import {
  type CrownsCard, type CrownsData, type CrownsVariant,
  cardLabel, crownsSubjectNumber, uploadCardFace,
} from "./crownsData";
import { artworkCards, artworkDraftYear, artworkTarget, orderedArtworkPair, type ArtworkSelection } from "./crownsArtwork";

export default function CrownsStudio({ data, refresh, urls, initialCardId = 0 }: {
  data: CrownsData; refresh: () => Promise<void>; urls: Record<string,string>; initialCardId?: number;
}) {
  const initial = artworkCards(data).find(c => c.id === initialCardId);
  const [query,setQuery] = useState("");
  const [subjectId,setSubjectId] = useState<number|null>(initial?.subject_id ?? null);
  const [cardId,setCardId] = useState<number|null>(initial?.id ?? null);
  const [edition,setEdition] = useState<ArtworkSelection>(null);
  const [busy,setBusy] = useState(false);
  const [pair,setPair] = useState<[File,File]|null>(null);
  const [previews,setPreviews] = useState<string[]>([]);
  useEffect(()=>{
    if(!pair){setPreviews([]);return;}
    const next=pair.map(file=>URL.createObjectURL(file));
    setPreviews(next);
    return ()=>next.forEach(url=>URL.revokeObjectURL(url));
  },[pair]);
  const [message,setMessage] = useState("");
  const [failure,setFailure] = useState("");
  const inFlight = useRef(false);
  const official = artworkCards(data);
  const names = [...new Map<number,string>(official.map(c=>[c.subject_id, cardLabel(c,data.subjects)])).entries()]
    .filter(([id,name])=> !query.trim() || [name,data.subjects.find(s=>s.id===id)?.name ?? "",...official.filter(c=>c.subject_id===id).map(c=>cardLabel(c,data.subjects))].some(n=>n.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))
    .sort((a,b)=>a[1].localeCompare(b[1]));
  const choices = official.filter(c=>c.subject_id===subjectId);
  const card = choices.find(c=>c.id===cardId) ?? null;
  const variants = data.variants.filter(v=>v.card_id===card?.id);
  const series = (c:CrownsCard) => data.series.find(s=>s.slug===c.series_slug)?.name ?? c.series_slug;
  const label = (c:CrownsCard) => [c.release_year ?? artworkDraftYear(c),cardLabel(c,data.subjects),series(c),crownsSubjectNumber(c) ?? "DESIGN DRAFT · UNNUMBERED"].filter(Boolean).join(" · ");
  const resetMessages=()=>{setFailure("");setMessage("");};
  const resetSelection=()=>{setPair(null);resetMessages();};
  const chooseCard=(id:number|null)=>{
    const next=choices.find(c=>c.id===id);
    setCardId(next?.id ?? null);
    setEdition(next && !data.variants.some(v=>v.card_id===next.id) ? "standard" : null);
    resetSelection();
  };
  const chooseSubject=(id:number|null)=>{
    setSubjectId(id);
    const matches=official.filter(c=>c.subject_id===id);
    const next=matches.length===1 ? matches[0] : undefined;
    setCardId(next?.id ?? null);
    setEdition(next && !data.variants.some(v=>v.card_id===next.id) ? "standard" : null);
    resetSelection();
  };
  // A valid direct link explicitly selects a card. Standard artwork is implicit only if no parallel exists.
  const effectiveEdition = edition ?? (card && variants.length===0 ? "standard" : null);
  const resolved = artworkTarget(data,subjectId,cardId,effectiveEdition);
  const active = resolved?.row;
  const upload=async(side:"front"|"back",file?:File)=>{
    if (!file || !resolved || !card || inFlight.current) return;
    inFlight.current=true;setBusy(true);resetMessages();
    const destination=label(card)+(resolved.kind==="variants" ? " · "+(resolved.row as CrownsVariant).name : "");
    try {
      await uploadCardFace(resolved.kind,resolved.row.id,side,file);
      await refresh();
      setMessage(`${side==="front"?"Front":"Back"} saved: ${destination}`);
    } catch(cause) {
      setFailure(cause instanceof Error ? cause.message : "Upload failed. Please try again.");
    } finally { inFlight.current=false;setBusy(false); }
  };
  const uploadPair=async()=>{
    if(!pair || !resolved || !card || inFlight.current)return;
    const destination=label(card)+(resolved.kind==="variants" ? " · "+(resolved.row as CrownsVariant).name : "");
    inFlight.current=true;setBusy(true);resetMessages();
    let frontSaved=false;
    try{
      await uploadCardFace(resolved.kind,resolved.row.id,"front",pair[0]);
      frontSaved=true;
      await uploadCardFace(resolved.kind,resolved.row.id,"back",pair[1]);
      setPair(null);
      setMessage("Front and back saved: "+destination);
    }catch(cause){
      setFailure((frontSaved?"Front saved; back failed. Use the back upload to retry. ":"")+(cause instanceof Error ? cause.message : "Upload failed."));
      if(frontSaved)setPair(null);
    }finally{
      try{await refresh();}finally{inFlight.current=false;setBusy(false);}
    }
  };
  const face=(side:"front"|"back")=>{
    const path=active?.[side==="front"?"front_path":"back_path"];
    return <label data-crowns-thumb={path} className="crowns-upload crowns-simple-face">
      <strong>{side==="front"?"FRONT":"BACK"} · {path?"UPLOADED":"MISSING"}</strong>
      {path && urls[path] ? <CrownsPreview sourcePath={path} src={urls[path]} alt={`Current ${side} of ${card ? cardLabel(card,data.subjects) : "card"}`}/> : <span className="crowns-simple-face__empty">{path?"Preview loading":"Add artwork"}</span>}
      <input type="file" aria-label={`Upload ${side}`} accept="image/png,image/jpeg,image/webp,image/avif" disabled={busy||!resolved||!!pair}
        onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void upload(side,file);}}/>
      <small>{path?"Replace image":"Choose image"}</small>
    </label>;
  };
  const frontCount=official.filter(c=>c.front_path||data.variants.some(v=>v.card_id===c.id&&v.front_path)).length;
  const backCount=official.filter(c=>c.back_path||data.variants.some(v=>v.card_id===c.id&&v.back_path)).length;
  return <section className="crowns-studio crowns-simple-studio">
    <header className="crowns-page-intro"><h1>Upload artwork</h1></header>
    <div className="crowns-gallery-summary"><div><strong>{official.length}</strong><span>CARDS</span></div><div><strong>{frontCount}</strong><span>FRONTS</span></div><div><strong>{backCount}</strong><span>BACKS</span></div></div>
    <section className="crowns-panel crowns-simple-panel">
      <label>FIND SUBJECT<input type="search" placeholder="Search by name" value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);chooseSubject(null);}}/></label>
      <label>SUBJECT<select aria-label="Select subject" value={subjectId??""} disabled={busy} onChange={e=>chooseSubject(e.target.value?Number(e.target.value):null)}>
        <option value="">Choose a subject</option>{names.map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>
      {subjectId!=null && <label>DESIGN<select aria-label="Select design" value={cardId??""} disabled={busy} onChange={e=>chooseCard(e.target.value?Number(e.target.value):null)}>
        <option value="">Choose a design</option>{choices.map(c=><option key={c.id} value={c.id}>{label(c)}</option>)}
      </select></label>}
      {card && variants.length>0 && <label>EDITION<select aria-label="Select artwork edition" value={effectiveEdition??""} disabled={busy} onChange={e=>{setEdition(e.target.value==="standard"?"standard":e.target.value?Number(e.target.value):null);resetSelection();}}>
        <option value="">Choose an edition</option><option value="standard">Standard artwork</option>{variants.map(v=><option key={v.id} value={v.id}>{v.name}{v.signature_one_of_one?" · 1/1":""}</option>)}
      </select></label>}
      {card && <div className="crowns-upload-target"><strong>{cardLabel(card,data.subjects)}</strong><span>{card.release_year ?? artworkDraftYear(card)} · {series(card)} · {crownsSubjectNumber(card) ?? "DESIGN DRAFT · UNNUMBERED"}{card.subject_match?" · SUBJECT MATCH":""}</span>{resolved?.kind==="variants"&&<span>{(resolved.row as CrownsVariant).name}</span>}</div>}
      {resolved && <>
        <label className="crowns-pair-picker"><strong>UPLOAD BOTH SIDES</strong><small>Select the front first, then the back.</small>
          <input type="file" multiple aria-label="Choose front and back together" accept="image/png,image/jpeg,image/webp,image/avif" disabled={busy}
            onChange={e=>{const files=Array.from(e.currentTarget.files??[]);e.currentTarget.value="";resetMessages();setPair(null);
              const ordered=orderedArtworkPair(files);
              if(!ordered){if(files.length)setFailure("Choose exactly two images, or use the single-side controls.");return;}
              if(ordered.some(f=>!["image/jpeg","image/png","image/webp","image/avif"].includes(f.type)||f.size>20*1024*1024)){setFailure("Choose PNG, JPEG, WebP or AVIF images up to 20 MB each.");return;}
              setPair(ordered);
            }}/>
        </label>
        {pair ? <div className="crowns-pair-review">
          <div className="crowns-upload-grid">{["FRONT","BACK"].map((side,i)=><div className="crowns-upload crowns-simple-face" key={side}><strong>{side}</strong>{previews[i]&&<img src={previews[i]} alt={side+" preview"}/>}<small>{pair[i]?.name}</small></div>)}</div>
          <div className="crowns-pair-actions"><button type="button" className="crowns-action crowns-action--outline" disabled={busy} onClick={()=>setPair([pair[1],pair[0]])}>Swap</button>
            <button type="button" className="crowns-action" disabled={busy} onClick={()=>void uploadPair()}>Save both</button>
            <button type="button" className="crowns-action crowns-action--outline" disabled={busy} onClick={()=>setPair(null)}>Cancel</button></div>
        </div> : <div className="crowns-upload-grid">{face("front")}{face("back")}</div>}
      </>}
      {busy && <p role="status">Saving artwork…</p>}
      {message && <div className="crowns-alert" role="status">{message}</div>}
      {failure && <div className="crowns-alert crowns-alert--error" role="alert">{failure}</div>}
    </section>
  </section>;
}
