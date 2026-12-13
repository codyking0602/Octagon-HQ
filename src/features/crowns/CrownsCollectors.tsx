import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useIdentity } from "../identity/IdentityProvider";
import { memberProfilePath, normalizeMemberName } from "../members/memberProfilesModel";
import { cardLabel, cardOrientation, crownsClient, loadCrowns, signedCrownsImages, type CrownsData } from "./crownsData";
import { CrownsViewer } from "./CrownsViewer";
import { crownsExperience } from "./crownsExperience";
import "../../styles/crowns.css";

export type SharedCollector={profile_id:string;display_name:string;normalized_name:string;initials:string;card_count:number;rushmore_count:number};
export type SharedCard={profile_id:string;copy_id:number;card_id:number;variant_id:number|null;serial_number:number|null;rushmore_slot:number|null};
type ArtworkProps={data:CrownsData;urls:Record<string,string>;onOpen:(id:number,variant:number|null)=>void};
const errorText=(e:unknown)=>typeof e==="object"&&e&&"message" in e?String(e.message):"Could not load collector profiles.";
const collectorPath=(id:string)=>"/crowns/my-cards?view=collectors&collector="+encodeURIComponent(id);
const isProfileId=(id:string|null)=>!!id&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
async function readSharedCards(id:string){
 const result=await crownsClient().from("crowns_shared_cards").select("*").eq("profile_id",id).order("copy_id");
 if(result.error)throw result.error;return (result.data??[]) as SharedCard[];
}
function resolve(row:SharedCard,data:CrownsData){
 const card=data.cards.find(c=>c.id===row.card_id);
 const variant=row.variant_id==null?undefined:data.variants.find(v=>v.id===row.variant_id&&v.card_id===row.card_id);
 if(!card||(row.variant_id!==null&&!variant))return null;
 const series=data.series.find(s=>s.slug===card.series_slug);
 return {card,variant,series,title:cardLabel(card,data.subjects),front:variant?variant.front_path:card.front_path,back:variant?variant.back_path:card.back_path,limit:variant?variant.serial_limit:card.standard_serial_limit};
}
function SharedArtwork({row,data,urls,onOpen,onOpenCopy,hero=false}:ArtworkProps&{row:SharedCard;hero?:boolean;onOpenCopy?:(row:SharedCard)=>void}){
 const r=resolve(row,data);
 if(!r)return <div className="crowns-personal-unavailable">Artwork unavailable</div>;
 const label=[r.title,r.series?.name,r.variant?.name??"Standard",row.serial_number!==null?`#${row.serial_number}/${r.limit??"?"}`:null].filter(Boolean).join(" · ");
 return <button type="button" className={`crowns-personal-art${hero?" crowns-personal-art--hero":""}`} onClick={()=>onOpenCopy?onOpenCopy(row):onOpen(row.card_id,row.variant_id)} aria-label={"View "+label}>
 <span className={`crowns-personal-image crowns-personal-image--${cardOrientation(r.card,data.series)}`}>{r.front&&urls[r.front]?<img src={urls[r.front]} alt={r.title} loading="lazy"/>:<span>Artwork unavailable</span>}</span>
 <strong>{r.title}</strong><small>{r.series?.name??"Crowns"}{r.variant?" · "+r.variant.name:""}{row.serial_number!==null?` · ${row.serial_number}/${r.limit??"?"}`:""}</small>
 </button>;
}
export function SharedRushmore({rows,data,urls,onOpen,onOpenCopy}:ArtworkProps&{rows:SharedCard[];onOpenCopy?:(row:SharedCard)=>void}){
 return <section className="crowns-rushmore crowns-shared-rushmore">
   <span className="crowns-eyebrow">THE PERSONAL FOUR</span><h2>Mount Rushmore</h2>
   <div className="crowns-rushmore-grid">{[1,2,3,4].map(slot=>{
     const row=rows.find(r=>r.rushmore_slot===slot);
     return <div key={slot} className="crowns-rushmore-slot">{row?<SharedArtwork row={row} data={data} urls={urls} onOpen={onOpen} onOpenCopy={onOpenCopy} hero/>:<div className="crowns-rushmore-empty"><span aria-hidden="true">♛</span><small>Slot {slot}</small></div>}</div>;
   })}</div>
 </section>;
}
export function CrownsCollectors({data,urls,onOpen,collectorId,onSelect}:ArtworkProps&{collectorId:string|null;onSelect:(id:string|null)=>void}){
 const profile=useIdentity().profile?.id??"";
 const [directory,setDirectory]=useState<SharedCollector[]>([]),[rows,setRows]=useState<SharedCard[]>([]);
 const [visibility,setVisibility]=useState<boolean|null>(null),[hasSetting,setHasSetting]=useState(false);
 const [loading,setLoading]=useState(true),[detailLoading,setDetailLoading]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[detailError,setDetailError]=useState(""),[feedback,setFeedback]=useState(""),[search,setSearch]=useState(""),[revision,setRevision]=useState(0);
 const lock=useRef(false);
 const target=isProfileId(collectorId)?collectorId:null;
 useEffect(()=>{
   const refresh=()=>setRevision(v=>v+1);
   window.addEventListener("focus",refresh);
   return()=>window.removeEventListener("focus",refresh);
 },[]);
 useEffect(()=>{
   let live=true;setLoading(true);setError("");setDirectory([]);setVisibility(null);
   if(!profile){setLoading(false);return;}
   void (async()=>{
     try{
       const [members,setting]=await Promise.all([crownsClient().from("crowns_shared_collectors").select("*").order("display_name"),crownsClient().from("crowns_collector_visibility").select("shared").eq("profile_id",profile).maybeSingle()]);
       if(!live)return;if(members.error)throw members.error;if(setting.error)throw setting.error;
       setDirectory((members.data??[]) as SharedCollector[]);setVisibility(setting.data?.shared===true);setHasSetting(!!setting.data);
     }catch(e){if(live)setError(errorText(e));}finally{if(live)setLoading(false);}
   })();
   return()=>{live=false;};
 },[profile,revision]);
 useEffect(()=>{
   let live=true;setRows([]);setDetailError("");setDetailLoading(!!target);
   if(!target)return;
   void readSharedCards(target).then(next=>{if(live)setRows(next);}).catch(e=>{if(live)setDetailError(errorText(e));}).finally(()=>{if(live)setDetailLoading(false);});
   return()=>{live=false;};
 },[target,profile,revision]);
 const collector=directory.find(c=>c.profile_id===target);
 const filtered=directory.filter(c=>c.display_name.toLowerCase().includes(search.trim().toLowerCase()));
 async function changeVisibility(next:boolean){
   if(lock.current||!profile||visibility===null)return;lock.current=true;setBusy(true);setError("");setFeedback("");
   try{
     const result=hasSetting?await crownsClient().from("crowns_collector_visibility").update({shared:next}).eq("profile_id",profile).select("shared").single():await crownsClient().from("crowns_collector_visibility").insert({profile_id:profile,shared:next}).select("shared").single();
     if(result.error)throw result.error;
     setVisibility(result.data?.shared===true);setHasSetting(true);setFeedback(next?"Your released collection is now shared with signed-in HQ members.":"Your collection is private again.");setRevision(v=>v+1);
   }catch(e){setError(errorText(e));}finally{setBusy(false);lock.current=false;}
 }
 return <section className="crowns-collectors">
   <div className="crowns-personal-heading"><h2>{target?"Collector Collection":"Collectors"}</h2>{target&&<button type="button" className="crowns-action crowns-action--outline" onClick={()=>onSelect(null)}>All collectors</button>}</div>
   {!target&&<div className="crowns-collector-privacy">
     <div><strong>Share my collection</strong><p>Allow signed-in HQ members to see your released physical cards, numbered editions and Mount Rushmore. Wishlists and requests are always private.</p></div>
     <button type="button" role="switch" aria-label="Share my collection" aria-checked={visibility===true} disabled={busy||visibility===null} onClick={()=>void changeVisibility(!visibility)}>{visibility===null?"…":visibility?"Shared":"Private"}</button>
     {feedback&&<p role="status">{feedback}</p>}
   </div>}
   {error&&<p role="alert" className="crowns-alert crowns-alert--error">{error} <button type="button" onClick={()=>setRevision(v=>v+1)}>Retry</button></p>}
   {loading?<p>Loading collectors…</p>:target?(!collector?<div className="crowns-compact-empty">This collection is private or unavailable.</div>:<>
      <div className="crowns-collector-hero"><span className="crowns-collector-initials">{collector.initials}</span><div><h2>{collector.display_name}</h2><p>{collector.card_count} {collector.card_count===1?"card":"cards"} owned · {collector.rushmore_count}/4 favorites</p><Link className="crowns-link-subtle" to={memberProfilePath(collector.display_name)}>View HQ profile ↗</Link></div></div>
      {detailError?<p role="alert" className="crowns-alert crowns-alert--error">{detailError} <button type="button" onClick={()=>setRevision(v=>v+1)}>Retry</button></p>:detailLoading?<p>Loading collection…</p>:<>
      <SharedRushmore rows={rows} data={data} urls={urls} onOpen={onOpen}/>
      <div className="crowns-personal-heading"><h2>Collection</h2><span>{rows.length} confirmed</span></div>
      {rows.length?<div className="crowns-personal-grid">{rows.map(row=><SharedArtwork key={row.copy_id} row={row} data={data} urls={urls} onOpen={onOpen}/>)}</div>:<div className="crowns-compact-empty">No released physical cards confirmed yet.</div>}
      </>}
   </>):<>
     <p>Explore the collections members choose to share.</p>
     <input className="crowns-collector-search" type="search" aria-label="Find a collector" placeholder="Find a collector…" value={search} onChange={e=>setSearch(e.target.value)}/>
     {filtered.length?<div className="crowns-collector-directory">{filtered.map(c=><button type="button" key={c.profile_id} className="crowns-collector-tile" onClick={()=>onSelect(c.profile_id)}><span className="crowns-collector-initials">{c.initials}</span><span><strong>{c.display_name}{c.profile_id===profile?" (You)":""}</strong><small>{c.card_count} {c.card_count===1?"card":"cards"} · {c.rushmore_count}/4 Rushmore</small></span><span aria-hidden="true">›</span></button>)}</div>:<div className="crowns-compact-empty">{directory.length?"No matching collectors.":"No collectors have shared their collection yet."}</div>}
   </>}
 </section>;
}

// HQ profile integration uses the member-safe catalog even for owners. Only
// selected, shared Rushmore artwork is loaded and signed for this preview.
export function CrownsProfileShowcase({displayName,isOwnProfile}:{displayName:string;isOwnProfile:boolean}){
 const profile=useIdentity().profile?.id??"";
 const [showcase,setShowcase]=useState<{collector:SharedCollector;rows:SharedCard[];data:CrownsData;urls:Record<string,string>}|null>(null);
 const [ownAvailable,setOwnAvailable]=useState(false);
 const [selected,setSelected]=useState<SharedCard|null>(null);
 const [face,setFace]=useState<"front"|"back">("front");
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
   const refresh=()=>setRevision(v=>v+1);window.addEventListener("focus",refresh);return()=>window.removeEventListener("focus",refresh);
 },[]);
 useEffect(()=>{
   let live=true;setShowcase(null);setOwnAvailable(false);setSelected(null);
   if(!profile)return;
   void (async()=>{
     try{
       const client=crownsClient();
       if(isOwnProfile){const access=await client.rpc("crowns_access");if(live&&!access.error&&access.data?.can_view===true)setOwnAvailable(true);}
       const result=await client.from("crowns_shared_collectors").select("*").eq("normalized_name",normalizeMemberName(displayName)).maybeSingle();
       if(!live||result.error||!result.data)return;
       const collector=result.data as SharedCollector;
       const rows=(await readSharedCards(collector.profile_id)).filter(row=>row.rushmore_slot!==null);
       const catalog=await loadCrowns(false);
       const cardIds=new Set(rows.map(row=>row.card_id)),variantIds=new Set(rows.map(row=>row.variant_id));
       const data={...catalog,cards:catalog.cards.filter(c=>cardIds.has(c.id)),variants:catalog.variants.filter(v=>variantIds.has(v.id))};
       const urls=await signedCrownsImages(data);
       if(live)setShowcase({collector,rows,data,urls});
     }catch{/* Optional profile section never blocks the rest of the HQ profile. */}
   })();
   return()=>{live=false;};
 },[profile,displayName,isOwnProfile,revision]);
 if(!showcase&&!ownAvailable)return null;
 const art=selected&&showcase?resolve(selected,showcase.data):null;
 const open=(id:number,variant:number|null)=>{const row=showcase?.rows.find(c=>c.card_id===id&&c.variant_id===variant);if(row){setFace("front");setSelected(row);}};
 return <section className="crowns-profile-showcase surface-card" aria-label="Crowns collector profile">
   <span className="crowns-eyebrow">CROWNS CARD COMPANY</span>
   <div className="crowns-personal-heading"><h2>{isOwnProfile?"My Cards":"Collector Profile"}</h2>{showcase&&<span>{showcase.collector.card_count} owned</span>}</div>
   {showcase?<><SharedRushmore rows={showcase.rows} data={showcase.data} urls={showcase.urls} onOpen={open} onOpenCopy={row=>{setFace("front");setSelected(row);}}/>
     <Link className="crowns-action crowns-action--outline" to={collectorPath(showcase.collector.profile_id)}>View full collection ↗</Link></>:<p>Your collection is private. You can share it with HQ members from My Cards.</p>}
   {isOwnProfile&&<Link className="crowns-action crowns-action--outline" to="/crowns/my-cards">Open My Cards</Link>}
   {art&&selected&&showcase&&<CrownsViewer key={selected.copy_id} title={art.title} face={face} src={(face==="front"?art.front:art.back)?showcase.urls[(face==="front"?art.front:art.back)!]:undefined} frontSrc={art.front?showcase.urls[art.front]:undefined} backSrc={art.back?showcase.urls[art.back]:undefined}
      orientation={cardOrientation(art.card,showcase.data.series)} experience={crownsExperience({family:art.series?.family,series:art.card.series_slug,rarity:art.series?.rarity,serialLimit:art.limit,signatureOneOfOne:art.variant?.signature_one_of_one})}
      preview={<div className="crowns-profile-viewer-preview">{(face==="front"?art.front:art.back)&&showcase.urls[(face==="front"?art.front:art.back)!]?<img alt={art.title} src={showcase.urls[(face==="front"?art.front:art.back)!]}/>:<span>Artwork unavailable</span>}</div>}
      onFaceChange={setFace} onClose={()=>setSelected(null)}><div className="crowns-modal__copy"><span className="crowns-eyebrow">{art.series?.name??"Crowns"}</span><h2>{art.title}</h2><p>{art.variant?.name??"Standard"}{selected.serial_number!==null?` · #${selected.serial_number}/${art.limit??"?"}`:""}</p><p>From {showcase.collector.display_name}'s confirmed collection.</p></div></CrownsViewer>}
 </section>;
}
