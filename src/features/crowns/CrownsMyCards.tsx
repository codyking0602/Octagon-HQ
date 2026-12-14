import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CrownsCollectorRequests, CrownsRequestInbox } from "./CrownsRequests";
import { CrownsCollectors } from "./CrownsCollectors";
import { useIdentity } from "../identity/IdentityProvider";
import { cardLabel, crownsClient, type CrownsCard, type CrownsData, type CrownsVariant } from "./crownsData";
import { CrownsVault, OwnedArtwork, resolveOwned, type Owned } from "./CrownsVault";
type Slot = {profile_id:string; slot:number; copy_id:number};
type Collector = {id:string;display_name:string};
type Props = {data:CrownsData; urls:Record<string,string>; owner:boolean; seen?:Set<string>; onOpen:(id:number,variant:number|null,serial?:number|null)=>void};
const getError=(cause:unknown)=>cause instanceof Error?cause.message:typeof cause==="object"&&cause&&"message" in cause?String(cause.message):"Unable to save your collection.";
const ready=(item:CrownsCard|CrownsVariant)=>["finished","printed"].includes(item.status)&&!!item.front_path&&!!item.back_path;
async function readCollection(profile:string):Promise<Owned[]>{
  const {data,error}=await crownsClient().from("crowns_collection_cards").select("*").eq("profile_id",profile).order("confirmed_at",{ascending:false}).order("copy_id");
  if(error)throw error;return (data??[]) as Owned[];
}
export function CrownsMyCards(props: Props) {
  const profile = useIdentity().profile?.id ?? "";
  return <PersonalCollection key={profile} profile={profile} {...props} />;
}

function PersonalCollection({data,urls,owner,onOpen,profile,seen}: Props & {profile:string}) {
  const [params,setParams]=useSearchParams();
  const viewParam=params.get("view");
  const view=viewParam==="wishlist"||viewParam==="subjects"||viewParam==="collectors"||(owner&&(viewParam==="requests"||viewParam==="ownership"))?viewParam:"collection";
  const [copies,setCopies]=useState<Owned[]>([]);
  const [slots,setSlots]=useState<Slot[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [slotsReady,setSlotsReady]=useState(false);
  const [edit,setEdit]=useState(false);
  const [busy,setBusy]=useState(false);
  const [version,setVersion]=useState(0);
  const lock=useRef(false);
  const [localSeen] = useState(() => new Set<string>());
  const rushmoreSeen = seen ?? localSeen;
  const reload=()=>setVersion(v=>v+1);
  useEffect(()=>{
    let live=true;setLoading(true);setSlotsReady(false);setEdit(false);setError("");
    if(!profile){setCopies([]);setSlots([]);setLoading(false);return;}
    // A slow or failed favorites query must not withhold confirmed copies.
    void readCollection(profile).then(owned => {
      if (live) setCopies(owned);
    }).catch(e => { if (live) setError(getError(e)); }).finally(() => { if (live) setLoading(false); });
    void Promise.resolve(crownsClient().from("crowns_rushmore").select("profile_id,slot,copy_id").eq("profile_id",profile)).then(result => {
      if (!live) return;
      if (result.error) throw result.error;
      setSlots((result.data ?? []) as Slot[]);
      setSlotsReady(true);
    }).catch(e => { if (live) setError(getError(e)); });
    return()=>{live=false;};
  },[profile,version]);
  const valid = useMemo(() => copies.map(copy => resolveOwned(copy, data)).filter(item => item !== null), [copies, data]);
  const selected=new Set(slots.map(s=>s.copy_id));
  const setSlot=async(slot:number,id:string)=>{
    if(lock.current||!profile)return;lock.current=true;setBusy(true);setError("");
    try{
      const client=crownsClient();
      const result=id?await client.from("crowns_rushmore").upsert({profile_id:profile,slot,copy_id:Number(id)},{onConflict:"profile_id,slot"}):await client.from("crowns_rushmore").delete().eq("profile_id",profile).eq("slot",slot);
      if(result.error)throw result.error;
      setSlots(prev=>[...prev.filter(s=>s.slot!==slot),...(id?[{profile_id:profile,slot,copy_id:Number(id)}]:[])]);
    }catch(e){setError(getError(e));}finally{lock.current=false;setBusy(false);}
  };
  // Administrative destinations should be visible immediately, rather than
  // appearing below the personal collection and Mount Rushmore on mobile.
  if (owner && (view === "requests" || view === "ownership")) {
    return <section className="crowns-my-cards">
      <Link className="crowns-action crowns-action--outline" to="/crowns/my-cards">‹ My Cards</Link>
      {view === "requests"
        ? <CrownsRequestInbox data={data} urls={urls} onOpen={onOpen} focusId={params.get("request")} onFulfilled={reload}/>
        : <OwnershipManager data={data} ownProfile={profile} onChange={reload}/>}
    </section>;
  }
  return <section className="crowns-my-cards">
    {error&&<p className="crowns-alert crowns-alert--error" role="alert">{error} <button type="button" onClick={reload}>Retry</button></p>}
    {loading && !copies.length?<p className="crowns-message">Loading your cards…</p>:<>
      <section className="crowns-rushmore crowns-my-four">
        <div className="crowns-rushmore-heading"><div><h1>Mount Rushmore</h1></div><button type="button" className="crowns-action crowns-action--outline" disabled={!slotsReady || !valid.length} aria-expanded={edit} onClick={()=>setEdit(v=>!v)}>{edit?"Done":"Edit"}</button></div>
        <div className="crowns-rushmore-grid">{[1,2,3,4].map(slot=>{
          const row=slots.find(s=>s.slot===slot);const item=valid.find(c=>c.copy.copy_id===row?.copy_id);
          return <div className="crowns-rushmore-slot" key={slot}>
            {item?<OwnedArtwork key={item.copy.copy_id} item={item} urls={urls} onOpen={onOpen} hero slot={slot} seen={rushmoreSeen}/>:<div className="crowns-rushmore-empty"><span aria-hidden="true">♛</span><small>Slot {slot}</small></div>}
            {edit&&<select aria-label={"Mount Rushmore slot "+slot} value={item?.copy.copy_id??""} disabled={busy||loading} onChange={e=>void setSlot(slot,e.target.value)}><option value="">Empty slot</option>{valid.map(({copy:c,label})=><option key={c.copy_id} value={c.copy_id} disabled={selected.has(c.copy_id)&&c.copy_id!==item?.copy.copy_id}>{label}</option>)}</select>}
          </div>;
        })}</div>
        {!valid.length&&<p className="crowns-rushmore-note">Your four favorites can be chosen once your first cards are confirmed.</p>}
      </section>
    </>}
    <nav className="crowns-my-cards-tabs" aria-label="My Cards sections">
      {[["collection","My Collection"],["wishlist","Wishlist"],["collectors","Collectors"],["subjects","Custom Box"]].map(([key,label]) =>
        <Link key={key} to={key==="collection" ? "/crowns/my-cards" : "?view="+key}
          aria-current={view===key ? "page" : undefined}>{label}</Link>)}
    </nav>
    {view==="wishlist"&&<CrownsCollectorRequests key="wishlist" kind="wishlist" data={data} urls={urls} onOpen={onOpen}/>}
    {view==="subjects"&&<CrownsCollectorRequests key="subjects" kind="subject" data={data} urls={urls} onOpen={onOpen}/>}
    {view==="collectors"&&<CrownsCollectors data={data} urls={urls} onOpen={onOpen} seen={rushmoreSeen} collectorId={params.get("collector")} onSelect={id=>setParams(id?{view:"collectors",collector:id}:{view:"collectors"})}/>}
    {view==="collection" && (!loading || copies.length > 0) && <>
      <CrownsVault items={valid} total={copies.length} urls={urls} onOpen={onOpen}/>
      {!copies.length && !error && <div className="crowns-compact-empty"><strong>No confirmed cards yet.</strong><p>Cards appear here when Crowns confirms you have received them.</p><Link className="crowns-action crowns-action--outline" to="/crowns/gallery">Explore the checklist</Link></div>}
      {copies.length>valid.length&&<p className="crowns-rushmore-note">Some owned cards are not currently available in the artwork catalog.</p>}
    </>}
  </section>;
}
function OwnershipManager({data,ownProfile,onChange}:{data:CrownsData;ownProfile:string;onChange:()=>void}){

  const [collectors,setCollectors]=useState<Collector[]>([]);
  const [target,setTarget]=useState(ownProfile);
  const [cardId,setCardId]=useState("");
  const [variantId,setVariantId]=useState("");
  const [serial,setSerial]=useState("");
  const [records,setRecords]=useState<Owned[]>([]);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [version,setVersion]=useState(0);
  const [remove,setRemove]=useState<number|null>(null);
  const lock=useRef(false);
  useEffect(()=>{
    let live=true;
    void crownsClient().from("profiles").select("id,display_name").order("display_name").then(r=>{if(!live)return;if(r.error)setError(r.error.message);else setCollectors((r.data??[]) as Collector[]);});
    return()=>{live=false;};
  },[]);
  useEffect(()=>{
    if(!target)return;let live=true;setRecords([]);setRemove(null);
    void readCollection(target).then(r=>{if(live)setRecords(r);}).catch(e=>{if(live)setError(getError(e));});
    return()=>{live=false;};
  },[target,version]);
  const cards=data.cards.filter(c=>c.release_year!=null&&c.subject_number!=null&&!c.retired_at&&(target===ownProfile||c.release_year===2026)&&(ready(c)||data.variants.some(v=>v.card_id===c.id&&ready(v)))).sort((a,b)=>cardLabel(a,data.subjects).localeCompare(cardLabel(b,data.subjects)));
  const card=cards.find(c=>String(c.id)===cardId);
  const variants=data.variants.filter(v=>v.card_id===card?.id&&ready(v));
  const variant=variants.find(v=>String(v.id)===variantId);
  const limit=variant?variant.serial_limit:card?.standard_serial_limit;
  const save=async(fn:()=>PromiseLike<{error:unknown}>,success:string)=>{
    if(lock.current)return;lock.current=true;setBusy(true);setError("");setMessage("");
    try{const result=await fn();if(result.error)throw result.error;setMessage(success);setVersion(v=>v+1);onChange();setRemove(null);}
    catch(e){setError(getError(e));}finally{lock.current=false;setBusy(false);}
  };
  return <section className="crowns-ownership-manager">
    <h2>Manage ownership</h2>
    <div className="crowns-owner-form">
      <p>Confirm only physical cards that have been received. Removing ownership preserves the production copy and clears its Rushmore slot.</p>
      <form onSubmit={e=>{e.preventDefault();if(!card||(!variant&&!ready(card)))return;void save(()=>crownsClient().rpc("crowns_confirm_collection_card",{p_profile:target,p_card:card.id,p_variant:variant?.id??null,p_serial:limit==null?null:Number(serial)}),"Physical ownership confirmed.");}}>
        <label>Collector<select required value={target} disabled={busy} onChange={e=>{setTarget(e.target.value);setCardId("");setVariantId("");setSerial("");setError("");setMessage("");}}>{collectors.map(c=><option key={c.id} value={c.id}>{c.display_name}</option>)}</select></label>
        <label>Card<select required value={cardId} disabled={busy} onChange={e=>{const id=e.target.value;const next=cards.find(c=>String(c.id)===id);setCardId(id);setVariantId(next&&!ready(next)?String(data.variants.find(v=>v.card_id===next.id&&ready(v))?.id??""):"");setSerial("");}}><option value="">Choose a completed card</option>{cards.map(c=><option value={c.id} key={c.id}>{cardLabel(c,data.subjects)} · {data.series.find(s=>s.slug===c.series_slug)?.name} · {c.release_year}</option>)}</select></label>
        {card&&<label>Edition<select value={variantId} disabled={busy} onChange={e=>{setVariantId(e.target.value);setSerial("");}}>{ready(card)&&<option value="">Standard</option>}{variants.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
        {limit!=null&&<label>Physical serial (of {limit})<input type="number" required min={1} max={limit} step={1} value={serial} disabled={busy} onChange={e=>setSerial(e.target.value)}/></label>}
        <button type="submit" className="crowns-action" disabled={busy||!target||!card||(!variant&&!ready(card))||!collectors.length}>Confirm received card</button>
      </form>
      {error&&<p role="alert" className="crowns-alert crowns-alert--error">{error}</p>}{message&&<p role="status" className="crowns-alert">{message}</p>}
      <h3>Confirmed ownership ({records.length})</h3>
      {records.map(copy=><div className="crowns-ownership-record" key={copy.copy_id}><span>{resolveOwned(copy,data)?.label ?? "Card unavailable"}</span>{remove===copy.copy_id?<><button type="button" disabled={busy} onClick={()=>void save(()=>crownsClient().from("crowns_collection_ownership").delete().eq("copy_id",copy.copy_id).eq("profile_id",target),"Ownership removed.")}>Confirm removal</button><button type="button" onClick={()=>setRemove(null)}>Cancel</button></>:<button type="button" disabled={busy} onClick={()=>setRemove(copy.copy_id)}>Remove</button>}</div>)}
    </div>
  </section>;
}
