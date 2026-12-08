import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import CrownsStudio from "./CrownsStudio";
import { cardLabel, crownsPlanningCards, crownsPotentialYear, crownsStudioCatalog, studioCreatePotential, studioUpdatePlan, studioUpdateConfirmed, studioSuggestedNumber, type CrownsCard, type CrownsData, type CrownsSeries } from "./crownsData";
import { artworkDraftYear } from "./crownsArtwork";
import { crownsSeriesFilterLabel } from "./crownsCatalog";
import { studioHasArtwork, studioPlanPatch, studioProduction, studioSeriesOptions, studioYear } from "./crownsManagement";

type Props={data:CrownsData;release:CrownsData;year:string;refresh:()=>Promise<void>;urls:Record<string,string>;view:string;cardId:number};
const link=(view:string)=>"/crowns/studio?view="+view;
const tabs=[["dashboard","Overview"],["upload","Artwork"],["planning","Subjects"],["collections","Collections"],["production","Production"]];
function useSave(refresh:()=>Promise<void>) {
  const lock=useRef(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const run=async(fn:()=>Promise<unknown>,success:string)=>{
    if(lock.current)return false;
    lock.current=true;setBusy(true);setMessage("");setError("");
    try {await fn();await refresh();setMessage(success);return true;}
    catch(e){setError(e instanceof Error?e.message:"Unable to save.");return false;}
    finally{lock.current=false;setBusy(false);}
  };
  return {busy,run,feedback:<>{message&&<p className="crowns-alert" role="status">{message}</p>}{error&&<p className="crowns-alert crowns-alert--error" role="alert">{error}</p>}</>};
}
export function CrownsOwnerStudio({data,release,year,refresh,urls,view,cardId}:Props) {
  const current=tabs.some(([id])=>id===view)?view:"dashboard";
  const production=studioProduction(data,year);
  const planning=crownsPlanningCards(data,year);
  const directCard=data.cards.find(c=>c.id===cardId);
  const uploadYear=directCard ? String(directCard.release_year ?? artworkDraftYear(directCard) ?? year) : year;
  const uploadRelease=uploadYear===year?release:{...release,cards:data.cards.filter(c=>String(c.release_year)===uploadYear),variants:data.variants,copies:data.copies};
  return <section className="crowns-owner-studio">
    <header className="crowns-page-intro crowns-page-intro--compact"><span className="crowns-eyebrow">PRIVATE · OWNER ONLY</span><h1>CROWNS Studio</h1></header>
    <nav className="crowns-studio-switch crowns-owner-tabs" aria-label="Private Studio sections">{tabs.map(([id,label])=><Link key={id} to={link(id!)} className={current===id?"is-current":""} aria-current={current===id?"page":undefined}>{label}</Link>)}</nav>
    {current==="dashboard"&&<>
      <div className="crowns-gallery-summary"><div><strong>{production.length}</strong><span>NUMBERED</span></div><div><strong>{production.filter(p=>p.complete).length}</strong><span>ARTWORK READY</span></div><div><strong>{production.filter(p=>p.printed).length}</strong><span>PRINTED</span></div></div>
      <div className="crowns-owner-actions">{[
        ["upload","Upload artwork","Add or replace card fronts and backs."],
        ["planning","Subject pipeline",planning.length+" potential subjects and unnumbered drafts."],
        ["collections","Manage collections","Edit descriptions and choose featured artwork."],
        ["production","Production progress","Track missing artwork, finished and printed editions."],
      ].map(([id,title,desc])=><Link key={id} to={link(id!)}><div><strong>{title}</strong><small>{desc}</small></div><span aria-hidden="true">›</span></Link>)}</div>
    </>}
    {current==="upload"&&<CrownsStudio key={uploadYear+":"+cardId} data={crownsStudioCatalog(data,uploadRelease,uploadYear)} refresh={refresh} urls={urls} initialCardId={cardId}/>}
    {current==="planning"&&<Planning data={data} year={year} refresh={refresh}/>}
    {current==="collections"&&<Collections data={data} release={release} year={year} refresh={refresh}/>}
    {current==="production"&&<Production data={data} year={year} refresh={refresh}/>}
  </section>;
}
function Planning({data,year,refresh}:{data:CrownsData;year:string;refresh:()=>Promise<void>}) {
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("all");
  const [adding,setAdding]=useState(false);
  const [name,setName]=useState("");
  const [kind,setKind]=useState("athlete");
  const [sport,setSport]=useState("");
  const [target,setTarget]=useState(year==="all"||year==="2026"?"2027":year);
  const [editing,setEditing]=useState<number|null>(null);
  const save=useSave(refresh);
  const rows=crownsPlanningCards(data,year);
  const matching=rows.filter(c=>(filter==="all"||(filter==="potential"?!!crownsPotentialYear(c):!!artworkDraftYear(c)))&&[cardLabel(c,data.subjects),data.series.find(s=>s.slug===c.series_slug)?.name||""].some(s=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
  return <section className="crowns-private-pipeline">
    <div className="crowns-owner-section-title"><h2>Subject pipeline</h2><button type="button" className="crowns-action crowns-action--outline" onClick={()=>setAdding(!adding)}>{adding?"Cancel":"+ Add subject"}</button></div>
    {adding&&<form className="crowns-owner-form" onSubmit={async e=>{e.preventDefault();const ok=await save.run(()=>studioCreatePotential(name,kind,sport,studioYear(target)),"Subject saved to "+target+" planning.");if(ok){setName("");setSport("");setAdding(false);}}}>
      <label>Subject name<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Pat Tillman"/></label>
      <label>Subject type<select value={kind} onChange={e=>setKind(e.target.value)}>{["athlete","person","character","event","group","other"].map(k=><option key={k}>{k}</option>)}</select></label>
      <label>Sport / category<input maxLength={80} value={sport} onChange={e=>setSport(e.target.value)} placeholder="e.g. NFL"/></label>
      <label>Planning year<input required inputMode="numeric" pattern="20[0-9]{2}" value={target} onChange={e=>setTarget(e.target.value)}/></label>
      <button className="crowns-action" disabled={save.busy}>Save potential subject</button>
    </form>}
    {save.feedback}
    <p className="crowns-owner-note">{rows.length} private planning records. Assign a design to start artwork, then confirm a permanent number only when ready.</p>
    <div className="crowns-pipeline-filters"><input type="search" aria-label="Search planning subjects" placeholder="Search subjects or designs" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter planning status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All stages</option><option value="potential">Design TBD</option><option value="draft">Design development</option></select></div>
    <div className="crowns-pipeline-list">{matching.map(c=><div key={c.id}>
      <div className="crowns-pipeline-row"><div><strong>{cardLabel(c,data.subjects)}</strong><small>{crownsPotentialYear(c)??artworkDraftYear(c)} · {data.series.find(s=>s.slug===c.series_slug)?.name||"Design TBD"}</small></div><div className="crowns-owner-row-actions">{c.series_slug&&<Link to={"/crowns/studio?card="+c.id}>Upload</Link>}<button type="button" onClick={()=>setEditing(editing===c.id?null:c.id)}>{editing===c.id?"Close":"Assign"}</button></div></div>
      {editing===c.id&&<Assignment key={c.id+":"+c.updated_at} data={data} card={c} refresh={refresh} close={()=>setEditing(null)}/>}
    </div>)}</div>
    {!matching.length&&<p className="crowns-compact-empty">No planning subjects match this selection.</p>}
  </section>;
}
function Assignment({data,card,refresh,close}:{data:CrownsData;card:CrownsCard;refresh:()=>Promise<void>;close:()=>void}) {
  const [year,setYear]=useState(crownsPotentialYear(card)??artworkDraftYear(card)??"2027");
  const [slug,setSlug]=useState(card.series_slug??"");
  const [finalize,setFinalize]=useState(false);
  const [number,setNumber]=useState("");
  const [match,setMatch]=useState(false);
  const [confirmed,setConfirmed]=useState(false);
  const [suggesting,setSuggesting]=useState(false);
  const [numberError,setNumberError]=useState("");
  const locked=studioHasArtwork(data,card);
  const save=useSave(refresh);
  const options=studioSeriesOptions(data.series,year);
  return <form className="crowns-owner-form crowns-assignment-form" onSubmit={async e=>{
    e.preventDefault();if(finalize&&!confirmed)return;
    const ok=await save.run(()=>studioUpdatePlan(card,studioPlanPatch(data,card,year,slug,number,match,finalize)),finalize?"Permanent checklist assignment saved.":"Private draft saved.");
    if(ok)close();
  }}>
    <label>Target year<input inputMode="numeric" required pattern="20[0-9]{2}" value={year} disabled={locked||suggesting} onChange={e=>{setYear(e.target.value);setSlug("");setNumber("");setConfirmed(false);}}/></label>
    <label>Design<select value={slug} disabled={locked||suggesting} onChange={e=>{setSlug(e.target.value);setNumber("");setConfirmed(false);}}><option value="">Design TBD</option>{options.map(s=><option key={s.slug} value={s.slug}>{crownsSeriesFilterLabel(s)}</option>)}</select></label>
    {locked&&<small>Year and design are locked while this draft has artwork or physical copies.</small>}
    <label className="crowns-owner-check"><input type="checkbox" checked={finalize} disabled={!slug} onChange={e=>{setFinalize(e.target.checked);setConfirmed(false);}}/> Add to official numbered checklist</label>
    {finalize&&<><label>Permanent subject number<input required inputMode="numeric" pattern="[1-9][0-9]{0,5}" value={number} placeholder="Enter a number" onChange={e=>{setNumber(e.target.value);setConfirmed(false);}}/></label>
      <button type="button" className="crowns-action crowns-action--outline" disabled={suggesting||save.busy} onClick={async()=>{setSuggesting(true);setNumberError("");try {setNumber(String(await studioSuggestedNumber(studioYear(year),slug)));setConfirmed(false);}catch(e){setNumberError(e instanceof Error?e.message:"Could not find next number.");}finally{setSuggesting(false);}}}>Use next number</button>{numberError&&<small role="alert">{numberError}</small>}
      <label className="crowns-owner-check"><input type="checkbox" checked={match} onChange={e=>{setMatch(e.target.checked);setConfirmed(false);}}/> Subject Match (jersey number)</label>
      <label className="crowns-owner-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I confirm this permanent year, series and subject number.</label>
    </>}
    <button className="crowns-action" disabled={save.busy||suggesting||(finalize&&!confirmed)}>{finalize?"Confirm official card":"Save planning assignment"}</button>
    {save.feedback}
  </form>;
}
function Collections({data,release,year,refresh}:{data:CrownsData;release:CrownsData;year:string;refresh:()=>Promise<void>}) {
  const [selected,setSelected]=useState("");
  return <section><div className="crowns-owner-section-title"><h2>Manage collections</h2></div><p className="crowns-owner-note">Edit collector-facing descriptions and open the design page to select annual featured artwork. Collection identity and closed editions stay locked.</p>
    <div className="crowns-pipeline-list">{data.series.map(s=><div key={s.slug}><div className="crowns-pipeline-row"><div><strong>{crownsSeriesFilterLabel(s)}</strong><small>{s.family} · {s.rarity}{release.series.some(r=>r.slug===s.slug&&r.active)?" · available in selection":""}</small></div><div className="crowns-owner-row-actions">{release.series.some(r=>r.slug===s.slug)&&<Link to={"/crowns/series/"+s.slug}>View</Link>}<button type="button" onClick={()=>setSelected(selected===s.slug?"":s.slug)}>{selected===s.slug?"Close":"Edit"}</button></div></div>{selected===s.slug&&<Description key={s.slug+":"+s.description} series={s} refresh={refresh}/>}</div>)}</div>
    {year==="all"&&<p className="crowns-owner-note">Choose a specific release year to set its featured example.</p>}
  </section>;
}
function Description({series,refresh}:{series:CrownsSeries;refresh:()=>Promise<void>}) {
  const [value,setValue]=useState(series.description);
  const save=useSave(refresh);
  return <form className="crowns-owner-form" onSubmit={e=>{e.preventDefault();void save.run(()=>studioUpdateConfirmed("crowns_series","slug",series.slug,{description:value.trim()}),"Description saved.");}}><label>Series description<textarea required maxLength={240} rows={3} value={value} onChange={e=>setValue(e.target.value)}/></label><small>{value.length}/240 characters</small><button className="crowns-action" disabled={save.busy||!value.trim()||value.trim()===series.description}>Save description</button>{save.feedback}</form>;
}
function Production({data,year,refresh}:{data:CrownsData;year:string;refresh:()=>Promise<void>}) {
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("all");
  const [open,setOpen]=useState<number|null>(null);
  const save=useSave(refresh);
  const rows=studioProduction(data,year);
  const filtered=rows.filter(p=>(filter==="all"||(filter==="missing"?!p.complete&&!p.printed:filter==="printed"?p.printed:p.complete&&!p.printed))&&cardLabel(p.card,data.subjects).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section><div className="crowns-owner-section-title"><h2>Production progress</h2></div>
    <div className="crowns-gallery-summary"><div><strong>{rows.filter(p=>!p.complete&&!p.printed).length}</strong><span>ARTWORK MISSING</span></div><div><strong>{rows.filter(p=>p.complete&&!p.printed).length}</strong><span>READY</span></div><div><strong>{rows.filter(p=>p.printed).length}</strong><span>PRINTED</span></div></div>
    <p className="crowns-owner-note">Artwork ready means both faces are uploaded for the same edition. Printed is a manual production confirmation, not a print quantity.</p>
    <div className="crowns-pipeline-filters"><input aria-label="Search production cards" placeholder="Search cards" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter production status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All cards</option><option value="missing">Missing artwork</option><option value="ready">Ready</option><option value="printed">Printed</option></select></div>{save.feedback}
    <div className="crowns-pipeline-list">{filtered.map(p=><div key={p.card.id}><div className="crowns-pipeline-row"><div><strong>{cardLabel(p.card,data.subjects)}</strong><small>{p.card.release_year} · {data.series.find(s=>s.slug===p.card.series_slug)?.name} · {p.printed?"Printed":p.complete?"Artwork ready":"Artwork missing"}</small></div><div className="crowns-owner-row-actions"><Link to={"/crowns/studio?card="+p.card.id}>Upload</Link><button type="button" onClick={()=>setOpen(open===p.card.id?null:p.card.id)}>{open===p.card.id?"Close":"Details"}</button></div></div>
      {open===p.card.id&&<div className="crowns-owner-form">{p.editions.map(e=><div className="crowns-production-edition" key={e.kind+":"+e.id}><div><strong>{e.name}</strong><small>Front {e.front?"✓":"missing"} · Back {e.back?"✓":"missing"} · {e.status}</small></div><button className="crowns-action crowns-action--outline" type="button" disabled={save.busy||!e.front||!e.back||e.status==="printed"} onClick={()=>void save.run(()=>studioUpdateConfirmed(e.kind==="cards"?"crowns_cards":"crowns_variants","id",e.id,{status:"printed",...(e.kind==="cards"?{updated_at:new Date().toISOString()}:{})}),"Marked printed.")}>Mark printed</button></div>)}</div>}
    </div>)}</div>{!filtered.length&&<p className="crowns-compact-empty">No cards match this selection.</p>}
  </section>;
}
