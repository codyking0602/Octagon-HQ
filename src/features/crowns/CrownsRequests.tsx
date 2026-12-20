import { CrownsPreview } from "./CrownsDisplay";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useIdentity } from "../identity/IdentityProvider";
import { cardLabel, cardOrientation, crownsClient, type CrownsCard, type CrownsData, type CrownsVariant } from "./crownsData";

type RequestKind="wishlist"|"subject";
type RequestStatus="pending"|"fulfilled"|"reviewed"|"declined"|"withdrawn";
type CardRequest={id:string;profile_id:string;kind:RequestKind;card_id:number|null;variant_id:number|null;subject_name:string|null;note:string|null;status:RequestStatus;created_at:string;resolved_at:string|null;fulfilled_copy_id:number|null};
type Props={data:CrownsData;urls:Record<string,string>;onOpen:(id:number,variant:number|null)=>void};
const message=(cause:unknown)=>typeof cause==="object"&&cause&&"code" in cause&&cause.code==="23505"?"This is already on your list.":typeof cause==="object"&&cause&&"message" in cause?String(cause.message):"Unable to complete your request.";
const ready=(item:CrownsCard|CrownsVariant)=>["finished","printed"].includes(item.status)&&!!item.front_path&&!!item.back_path;
const statusLabel:Record<RequestStatus,string>={pending:"Pending",fulfilled:"Received",reviewed:"Reviewed",declined:"Declined",withdrawn:"Withdrawn"};
function resolve(r:CardRequest,data:CrownsData){
 const card=data.cards.find(c=>c.id===r.card_id);
 const variant=r.variant_id==null?undefined:data.variants.find(v=>v.id===r.variant_id&&v.card_id===r.card_id);
 return {card,variant,available:!!card&&(r.variant_id==null||!!variant),title:card?cardLabel(card,data.subjects):"Card unavailable",
 series:data.series.find(s=>s.slug===card?.series_slug)?.name,limit:variant?variant.serial_limit:card?.standard_serial_limit,front:variant?variant.front_path:card?.front_path};
}
async function readRequests(profile?:string,kind?:RequestKind){
 let q=crownsClient().from("crowns_requests").select("*").order("created_at",{ascending:false});
 if(profile)q=q.eq("profile_id",profile);
 if(kind)q=q.eq("kind",kind);
 const result=await q;if(result.error)throw result.error;return (result.data??[]) as CardRequest[];
}
export function CrownsWishlistButton({card,variant,onNavigate}:{card:CrownsCard;variant?:CrownsVariant;onNavigate?:()=>void}){
 const profile=useIdentity().profile?.id??"";
 const [saved,setSaved]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const lock=useRef(false);
 const eligible=!!profile&&card.release_year!=null&&card.subject_number!=null&&!card.retired_at&&ready(variant??card);
 useEffect(()=>{
   if(!eligible)return;let live=true;setLoading(true);setError("");setSaved(false);
   let q=crownsClient().from("crowns_requests").select("id").eq("profile_id",profile).eq("kind","wishlist").eq("card_id",card.id).eq("status","pending");
   q=variant?q.eq("variant_id",variant.id):q.is("variant_id",null);
   void q.then(r=>{if(!live)return;if(r.error)setError(message(r.error));else setSaved(!!r.data?.length);setLoading(false);});
   return()=>{live=false;};
 },[eligible,profile,card.id,variant?.id]);
 if(!eligible)return null;
 return <div className="crowns-wishlist-action"><button type="button" className="crowns-action" disabled={busy||loading||saved} onClick={async()=>{
   if(lock.current)return;lock.current=true;setBusy(true);setError("");
   try{const r=await crownsClient().from("crowns_requests").insert({profile_id:profile,kind:"wishlist",card_id:card.id,variant_id:variant?.id??null});
   if(r.error)throw r.error;setSaved(true);}catch(e){setError(message(e));}finally{lock.current=false;setBusy(false);}
 }}>{saved?"♥ On your wishlist":loading?"Checking wishlist…":"♡ Add to wishlist"}</button>
 <small>{saved?"Crowns has your request.":"Request the selected edition. No purchase or commitment."}</small>
 {saved&&<Link className="crowns-link-subtle" to="/crowns/my-cards?view=wishlist" onClick={onNavigate}>View wishlist</Link>}
 {error&&<small role="alert">{error}</small>}</div>;
}
function RequestArtwork({request,data,urls,onOpen}:Props&{request:CardRequest}){
 const r=resolve(request,data);
 return <button data-crowns-thumb={r.front} className="crowns-request-art" type="button" disabled={!r.available} onClick={()=>request.card_id!==null&&onOpen(request.card_id,request.variant_id)}>
   {r.front&&urls[r.front]?<span className={`crowns-personal-image crowns-personal-image--${r.card?cardOrientation(r.card,data.series):"portrait"}`}><CrownsPreview sourcePath={r.front} src={urls[r.front]} alt="" loading="lazy"/></span>:<span className="crowns-request-art-placeholder">♛</span>}
   <span><strong>{r.title}</strong><small>{[r.series,r.variant?.name??"Standard"].filter(Boolean).join(" · ")}</small></span>
 </button>;
}
export function CrownsCollectorRequests({kind,data,urls,onOpen}:Props&{kind:RequestKind}){
 const profile=useIdentity().profile?.id??"";
 const [rows,setRows]=useState<CardRequest[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[busy,setBusy]=useState(false),[name,setName]=useState(""),[note,setNote]=useState(""),[feedback,setFeedback]=useState(""),[version,setVersion]=useState(0);
 const lock=useRef(false);
 useEffect(()=>{let live=true;setLoading(true);setError("");setRows([]);
   if(!profile){setLoading(false);return;}
   void readRequests(profile,kind).then(r=>{if(live)setRows(r);}).catch(e=>{if(live)setError(message(e));}).finally(()=>{if(live)setLoading(false);});
   return()=>{live=false;};
 },[profile,kind,version]);
 async function act(fn:()=>PromiseLike<{error:unknown;data?:unknown}>,success:string){
   if(lock.current)return false;lock.current=true;setBusy(true);setError("");setFeedback("");
   try{const result=await fn();if(result.error)throw result.error;if(Array.isArray(result.data)&&result.data.length===0)throw new Error("This request has already changed. Refresh and try again.");setFeedback(success);setVersion(v=>v+1);return true;}
   catch(e){setError(message(e));return false;}finally{lock.current=false;setBusy(false);}
 }
 return <section className="crowns-request-section">
   <div className="crowns-personal-heading"><h2>{kind==="wishlist"?"Wishlist":"Subject Requests"}</h2><span>{rows.filter(r=>r.status==="pending").length} pending</span></div>
   <p>{kind==="wishlist"?"Existing cards you would love to own. Crowns will contact you privately if available.":"Suggest a new subject. Crowns retains creative control; suggestions are not production commitments."}</p>
   {kind==="wishlist"?<Link className="crowns-action crowns-action--outline" to="/crowns/gallery">Browse cards</Link>:<form className="crowns-owner-form" onSubmit={async e=>{
      e.preventDefault();if(!name.trim())return;
      if(await act(()=>crownsClient().from("crowns_requests").insert({profile_id:profile,kind:"subject",subject_name:name.trim(),note:note.trim()||null}),"Subject suggestion sent.")){setName("");setNote("");}
    }}>
     <label>Subject name<input value={name} onChange={e=>setName(e.target.value)} maxLength={120} required placeholder="e.g. Michael Jordan" disabled={busy}/></label>
     <label>Optional note<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500} placeholder="Why this subject? A design suggestion is welcome, but not required." rows={3} disabled={busy}/></label>
     <button type="submit" className="crowns-action" disabled={busy||!profile||!name.trim()}>Send subject request</button>
   </form>}
   {error&&<p role="alert" className="crowns-alert crowns-alert--error">{error} <button type="button" onClick={()=>setVersion(v=>v+1)}>Retry</button></p>}
   {feedback&&<p role="status" className="crowns-alert">{feedback}</p>}
   {loading?<p>Loading your requests…</p>:rows.length===0?<div className="crowns-compact-empty"><strong>{kind==="wishlist"?"Your wishlist is empty.":"No subject requests yet."}</strong></div>:<div className="crowns-request-list">
     {rows.map(r=><article className="crowns-request-row" key={r.id}>
       {kind==="wishlist"?<RequestArtwork request={r} data={data} urls={urls} onOpen={onOpen}/>:<div><strong>{r.subject_name}</strong>{r.note&&<p>{r.note}</p>}</div>}
       <div className="crowns-request-meta"><span className={`crowns-request-status crowns-request-status--${r.status}`}>{statusLabel[r.status]}</span>
       {r.status==="pending"&&<button type="button" className="crowns-action crowns-action--outline" disabled={busy} onClick={()=>void act(()=>crownsClient().from("crowns_requests").update({status:"withdrawn"}).eq("id",r.id).eq("profile_id",profile).eq("status","pending").select("id"),kind==="wishlist"?"Removed from wishlist.":"Request withdrawn.")}>{kind==="wishlist"?"Remove":"Withdraw"}</button>}</div>
     </article>)}
   </div>}
 </section>;
}
export function CrownsRequestInbox({data,urls,onOpen,focusId,onFulfilled}:Props&{focusId:string|null;onFulfilled:()=>void}){
 const [rows,setRows]=useState<CardRequest[]>([]),[names,setNames]=useState<Record<string,string>>({}),[loading,setLoading]=useState(true),[version,setVersion]=useState(0),[error,setError]=useState(""),[feedback,setFeedback]=useState(""),[busy,setBusy]=useState(false),[filter,setFilter]=useState("pending"),[selected,setSelected]=useState<string|null>(null),[serial,setSerial]=useState("");
 const lock=useRef(false);
 useEffect(()=>{let live=true;setLoading(true);setError("");
   void Promise.all([readRequests(),crownsClient().from("profiles").select("id,display_name")]).then(([requests,profiles])=>{
     if(!live)return;if(profiles.error)throw profiles.error;
     setRows(requests);setNames(Object.fromEntries((profiles.data??[]).map((p:{id:string;display_name:string})=>[p.id,p.display_name])));
     if(focusId&&requests.some(r=>r.id===focusId&&r.status!=="pending"))setFilter("all");
   }).catch(e=>{if(live)setError(message(e));}).finally(()=>{if(live)setLoading(false);});
   return()=>{live=false;};
 },[version,focusId]);
 const visible=rows.filter(r=>filter==="all"||r.status==="pending").sort((a,b)=>Number(b.id===focusId)-Number(a.id===focusId));
 async function act(fn:()=>PromiseLike<{error:unknown;data?:unknown}>,success:string,fulfilled=false){
   if(lock.current)return;lock.current=true;setBusy(true);setError("");setFeedback("");
   try{const result=await fn();if(result.error)throw result.error;if(Array.isArray(result.data)&&result.data.length===0)throw new Error("This request has already changed. Refresh and try again.");setFeedback(success);setSelected(null);setSerial("");setVersion(v=>v+1);if(fulfilled)onFulfilled();}
   catch(e){setError(message(e));}finally{lock.current=false;setBusy(false);}
 }
 return <section className="crowns-request-section">
   <div className="crowns-personal-heading"><h2>Request Inbox</h2><span>{rows.filter(r=>r.status==="pending").length} pending</span></div>
   <p>Private to Crowns. Confirm receipt only after the physical card has been delivered.</p>
   <div className="crowns-request-filters"><button type="button" className="crowns-action crowns-action--outline" aria-pressed={filter==="pending"} onClick={()=>setFilter("pending")}>Pending</button><button type="button" className="crowns-action crowns-action--outline" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>All requests</button></div>
   {error&&<p role="alert" className="crowns-alert crowns-alert--error">{error} <button type="button" onClick={()=>setVersion(v=>v+1)}>Retry</button></p>}{feedback&&<p role="status" className="crowns-alert">{feedback}</p>}
   {loading?<p>Loading requests…</p>:!visible.length?<div className="crowns-compact-empty">No {filter==="pending"?"pending ":""}requests.</div>:<div className="crowns-request-list">
   {visible.map(r=>{const card=resolve(r,data);return <article key={r.id} className={`crowns-request-row${r.id===focusId?" crowns-request-row--focused":""}`}>
     <div className="crowns-request-meta"><strong>{names[r.profile_id]??"Collector"}</strong><span className="crowns-eyebrow">{r.kind==="wishlist"?"WISHLIST":"SUBJECT REQUEST"}</span><span className={`crowns-request-status crowns-request-status--${r.status}`}>{statusLabel[r.status]}</span></div>
     {r.kind==="wishlist"?<RequestArtwork request={r} data={data} urls={urls} onOpen={onOpen}/>:<div><strong>{r.subject_name}</strong>{r.note&&<p>{r.note}</p>}</div>}
     {r.status==="pending"&&<>{selected===r.id?<form className="crowns-owner-form" onSubmit={e=>{e.preventDefault();void act(()=>crownsClient().rpc("crowns_fulfill_request",{p_request:r.id,p_serial:card.limit==null?null:Number(serial)}),"Receipt confirmed. Card added to the collector’s collection.",true);}}>
       <p>Confirm that {names[r.profile_id]??"the collector"} has received this exact edition.</p>
       {card.limit!=null&&<label>Physical serial (of {card.limit})<input type="number" min={1} max={card.limit} step={1} required value={serial} onChange={e=>setSerial(e.target.value)} disabled={busy}/></label>}
       <div className="crowns-request-filters"><button type="submit" className="crowns-action" disabled={busy||!card.available}>Confirm received</button><button type="button" className="crowns-action crowns-action--outline" disabled={busy} onClick={()=>setSelected(null)}>Cancel</button></div>
     </form>:<div className="crowns-request-filters">
       {r.kind==="wishlist"?<button type="button" className="crowns-action" disabled={busy||!card.available} onClick={()=>{setSelected(r.id);setSerial(card.limit===1?"1":"");}}>Mark fulfilled</button>:<button type="button" className="crowns-action" disabled={busy} onClick={()=>void act(()=>crownsClient().from("crowns_requests").update({status:"reviewed"}).eq("id",r.id).eq("status","pending").select("id"),"Subject marked reviewed. No production commitment.")}>Mark reviewed</button>}
       <button type="button" className="crowns-action crowns-action--outline" disabled={busy} onClick={()=>void act(()=>crownsClient().from("crowns_requests").update({status:"declined"}).eq("id",r.id).eq("status","pending").select("id"),"Request declined.")}>Decline</button>
     </div>}</>}
   </article>;})}</div>}
 </section>;
}
