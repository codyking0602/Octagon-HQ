import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { shareCanonicalDestination } from "../../app/nativeShare";
import { championshipPoster, loadSeasonReveal, podiumNames, publishSeasonReveal, type SeasonReveal as Broadcast } from "./seasonRevealRepository";
import { Awards, Finale, Numbers, Opener, Personal, Race, racePace } from "./RevealScenes";
import "./seasonReveal.css";

const chapters = ["Season opener","The year in numbers","Season awards","The Championship race","Championship finale","Your season"];

function Film({broadcast,viewer,onClose,onPublished,requestedSlot}:{
  broadcast:Broadcast; viewer:string; onClose:()=>void; onPublished:()=>void; requestedSlot:number;
}) {
  const {edition:e,published,token}=broadcast;
  const requested=published && Number.isInteger(requestedSlot) ? e.members[requestedSlot-1] : undefined;
  const [selected,select]=useState(requested?.id??viewer);
  const member=e.members.find(m=>m.id===selected);
  const [step,setStep]=useState(requested?5:0);
  const last=step===5;
  const duration=[8500,12500,17500,Math.max(6000,racePace*e.race.length),11500+e.standings.length*280,0][step];
  const [reduced,setReduced]=useState(()=>window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??false);
  const [paused,setPaused]=useState(reduced);
  const [elapsed,setElapsed]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const main=useRef<HTMLElement>(null);
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [graphic,setGraphic]=useState<{key:string;file:File;url:string}>();
  const key=last && member ? member.id : "final";
  const poster=graphic?.key===key ? graphic : undefined;

  function go(next:number) {
    setConfirm(false); setMessage(""); setElapsed(0); setStep(next);
  }
  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    main.current?.focus({preventScroll:true});
    const media=window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const motion=()=>{ setReduced(!!media?.matches); if(media?.matches) setPaused(true); };
    const hide=()=>{ if(document.hidden) setPaused(true); };
    media?.addEventListener?.("change",motion);
    document.addEventListener("visibilitychange",hide);
    return ()=>{ media?.removeEventListener?.("change",motion); document.removeEventListener("visibilitychange",hide); node.close(); };
  },[]);
  useEffect(()=>{
    if(last || paused) return;
    let previous=performance.now();
    const timer=window.setInterval(()=>{
      const now=performance.now();
      const gap=now-previous;
      previous=now;
      setElapsed(t=>t+gap);
    },50);
    return ()=>window.clearInterval(timer);
  },[last,paused,step]);
  useEffect(()=>{
    if(last || paused) return;
    if(elapsed>=duration) { go(step+1); return; }
    const node=main.current;
    if(node && node.scrollHeight>node.clientHeight && !reduced && step!==3) {
      const progress=Math.min(1,Math.max(0,(elapsed/duration-.35)/.45));
      node.scrollTop=(node.scrollHeight-node.clientHeight)*progress;
    }
  },[elapsed,step,duration,paused,last,reduced]);

  useEffect(()=>{
    if(!published || (step!==4 && !last)) return;
    let active=true, url="";
    championshipPoster(e,last?member:undefined).then(file=>{
      if(active){ url=URL.createObjectURL(file); setGraphic({key,file,url}); }
    }).catch(()=>{ /* Native sharing still has the permanent link. */ });
    return ()=>{ active=false; if(url) URL.revokeObjectURL(url); };
  },[e,key,last,member,published,step]);

  async function publish(){
    if(!confirm || !token || busy) return;
    setBusy(true);
    try {
      const created=await publishSeasonReveal(e.season,token);
      setMessage(created?"Published":"Already published"); onPublished();
    } catch { setMessage("Publication unconfirmed. Reopen the preview to check."); }
    finally { setBusy(false); setConfirm(false); }
  }
  async function share(){
    if(!published) return;
    if(!last) setPaused(true);
    const personal=last && member;
    const result=await shareCanonicalDestination({
      destination:{kind:"ufc-season",season:e.season,member:personal ? e.members.indexOf(personal)+1 : undefined},
      title:e.season+" UFC Picks · "+(personal?personal.name:"Championship"),
      text:personal ? personal.name+" · "+personal.correct+"–"+personal.incorrect+" picks · "+e.season+" full year"
        :podiumNames(e,1)+" · "+e.standings[0].score+" Championship pts",
      files:poster ? [poster.file] : undefined,
    });
    setMessage(result==="copied"?"Recap link copied":result==="unavailable"?"Sharing unavailable":"");
  }
  const props={e,elapsed,reduced:reduced || (!last && paused)};
  return <dialog ref={dialog} className="ufc-film" aria-label="UFC Picks season recap" data-paused={!last && paused}
    onCancel={event=>{event.preventDefault();onClose();}}>
    <header><strong>UFC <span>PICKS</span> / {e.season}</strong>
      <small>{published?"REPLAY":"OWNER PREVIEW"}</small>
      <button aria-label="Close recap" onClick={onClose}>×</button>
    </header>
    <div className="ufc-film__track" aria-hidden="true">{chapters.map((c,i)=><i key={c}>
      <b style={{transform:"scaleX("+(i<step || last ? 1 : i===step ? Math.min(1,elapsed/duration) : 0)+")"}}/>
    </i>)}</div>
    <main ref={main} tabIndex={-1} key={step} data-scene={step} aria-label={chapters[step]}
      onWheel={()=>setPaused(true)} onTouchMove={()=>setPaused(true)}>
      <div className="film-scene">
        <div className="film-index" aria-live="polite">0{step+1} &nbsp; / &nbsp; {chapters[step]}</div>
        {step===0 && <Opener {...props}/>}
        {step===1 && <Numbers {...props}/>}
        {step===2 && <Awards {...props}/>}
        {step===3 && <Race {...props} seek={t=>{setElapsed(t);setPaused(true);}}/>}
        {step===4 && <Finale {...props}/>}
        {last && <Personal {...props} viewer={viewer} member={member} select={id=>{
          select(id); setMessage(""); main.current?.scrollTo?.(0,0);
        }}/>}
      </div>
    </main>
    <footer>
      {message && <div role="status">{message}</div>}
      {confirm ? <>
        <p>Publish this edition permanently and notify members in-app and by UFC phone push?</p>
        <button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
        <button className="gold" disabled={busy} onClick={publish}>Confirm publish</button>
      </> : <>
        {published && (step===4 || last) && <div className="film-share">
          {poster && <a href={poster.url} download={poster.file.name}>Save PNG</a>}
          <button onClick={share}>{last && member ? "Share member recap" : "Share championship"}</button>
        </div>}
        {step>0 && <button onClick={()=>go(step-1)}>Back</button>}
        {!last ? <>
          <button onClick={()=>setPaused(p=>!p)}>{paused?"Resume":"Pause"}</button>
          <button className="gold" onClick={()=>go(step+1)}>Next →</button>
        </> : !published && token ? <button className="gold" onClick={()=>setConfirm(true)}>Publish recap</button>
          : <button onClick={()=>go(0)}>Restart</button>}
      </>}
    </footer>
  </dialog>;
}

export function SeasonReveal({year,viewer,owner}:{year:number;viewer:string;owner:boolean}) {
  const [search,setSearch]=useSearchParams();
  const [broadcast,setBroadcast]=useState<Broadcast|null>(null);
  const [open,setOpen]=useState(false);
  const [failed,setFailed]=useState(false);
  const requested=search.get("reveal")==="1";
  useEffect(()=>{
    let active=true;
    setFailed(false); setBroadcast(null);
    loadSeasonReveal(year).then(data=>{
      if(active && (data?.published || (owner && data?.token))) setBroadcast(data);
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[year,viewer,owner]);
  if(!broadcast) return failed?<p role="status">Season recap unavailable.</p>:null;
  function close(){
    setOpen(false);
    if(requested) {
      const next=new URLSearchParams(search);
      next.delete("reveal"); next.delete("member"); setSearch(next,{replace:true});
    }
  }
  return <>
    <button className="ufc-replay" onClick={()=>setOpen(true)}>▶︎ &nbsp; {broadcast.published?"Replay":"Preview"} {year} season recap</button>
    {(open || (requested && broadcast.published)) && <Film broadcast={broadcast} viewer={viewer} onClose={close}
      requestedSlot={requested?Number(search.get("member")):0}
      onPublished={()=>setBroadcast({edition:broadcast.edition,published:true})}/>}
  </>;
}
