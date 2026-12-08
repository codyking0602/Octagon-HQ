import { useState } from "react";
import { Link } from "react-router-dom";
import { cardLabel, crownsPlanningCards, crownsPotentialYear, type CrownsData } from "./crownsData";
import { artworkDraftYear } from "./crownsArtwork";

const definitions = {
  base: ["Base cards","The core annual designs of Classic, Eclipse and Nova."],
  insert: ["Inserts","Special designs with their own subject checklists."],
  collection: ["Independent collections","Standalone designs outside the three flagship families."],
  "subject-number": ["Subject number","A permanent checklist number within a release year and series, not a physical print serial."],
  "subject-match": ["Subject Match","The permanent subject number matches the jersey shown on the card."],
  parallel: ["Parallel","An alternate color, border or pattern treatment of the same card."],
  "color-match": ["Color Match","A parallel whose colors match the subject’s team."],
  "numbered-edition": ["Numbered edition","A limited physical edition. A 1/1 is one unique edition, distinct from a subject number."],
  rarity: ["Rarity","Base, Signature, Premium and Ultra Rare describe series selectivity, not physical print quantity."],
  legacy: ["Legacy","Recognizes historic achievements and career-defining moments."],
} as const;
type Term = keyof typeof definitions;

export function CrownsContextHelp({terms,label}: {terms:readonly Term[];label:string}) {
  return <details className="crowns-context-help">
    <summary><span aria-hidden="true">i</span>{label}</summary>
    <dl>{terms.map(term=><div key={term}><dt>{definitions[term][0]}</dt><dd>{definitions[term][1]}</dd></div>)}</dl>
  </details>;
}

const elements = [
  {key:"water",name:"Water",meaning:"Change",description:"Adaptability and versatility",symbol:"≋"},
  {key:"earth",name:"Earth",meaning:"Substance",description:"Resilience and resolve",symbol:"◆"},
  {key:"fire",name:"Fire",meaning:"Power",description:"Passion and dominance",symbol:"▲"},
  {key:"air",name:"Air",meaning:"Freedom",description:"Creativity and fluidity",symbol:"◎"},
  {key:"avatar",name:"Avatar",meaning:"Balance",description:"Mastery of all four · Athlete of the Year",symbol:"✧"},
] as const;
export function CrownsAvatarCycle({year}: {year:string}) {
  return <section className="crowns-avatar-cycle" aria-label="The Avatar Cycle">
    <span className="crowns-eyebrow">CROWNS ECLIPSE · ANNUAL HONORS</span>
    <h2>The Avatar Cycle</h2>
    <p>Five athletes. Four elements. One Avatar.</p>
    <div className="crowns-avatar-elements">{elements.map(e=>
      <div className={`crowns-avatar-element crowns-avatar-element--${e.key}`} key={e.key}>
        <span className="crowns-avatar-element__symbol" aria-hidden="true">{e.symbol}</span>
        <div><strong>{e.name} <span>· {e.meaning}</span></strong><small>{e.description}</small></div>
      </div>
    )}</div>
    <footer>{year==="all" ? "Each release honors performances from the preceding calendar year." : `The ${year} release honors ${Number(year)-1} performances.`} Final selections follow the end of the year.</footer>
  </section>;
}

/** Mounted only inside the owner-authorized Studio branch. Read-only until Studio management PR. */
export function CrownsPrivatePipeline({data,year}: {data:CrownsData;year:string}) {
  const [query,setQuery]=useState("");
  const [kind,setKind]=useState("all");
  const all=crownsPlanningCards(data,year);
  const matching=all.filter(c=>{
    const name=cardLabel(c,data.subjects);
    const design=data.series.find(s=>s.slug===c.series_slug)?.name ?? "";
    const potential=Boolean(crownsPotentialYear(c));
    return (kind==="all" || (kind==="potential" ? potential : !potential)) &&
      [name,design].some(s=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  });
  return <section className="crowns-private-pipeline">
    <header className="crowns-page-intro crowns-page-intro--compact">
      <span className="crowns-eyebrow">PRIVATE · OWNER ONLY</span>
      <h1>Subject pipeline</h1>
      <p>{all.length} planned subjects and design drafts · {year==="all"?"All years":year}</p>
    </header>
    <div className="crowns-pipeline-filters">
      <input type="search" aria-label="Search planning subjects" placeholder="Search subjects or designs" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Filter planning status" value={kind} onChange={e=>setKind(e.target.value)}>
        <option value="all">All stages</option><option value="potential">Design TBD</option><option value="draft">Design development</option>
      </select>
    </div>
    <div className="crowns-pipeline-list" aria-label="Private planning subjects">{matching.map(c=>{
      const design=data.series.find(s=>s.slug===c.series_slug)?.name;
      return <div className="crowns-pipeline-row" key={c.id}>
        <div><strong>{cardLabel(c,data.subjects)}</strong><small>{crownsPotentialYear(c) ?? artworkDraftYear(c)} · {design || "Design TBD"}</small></div>
        {c.series_slug && <Link to={`/crowns/studio?card=${c.id}`}>Upload</Link>}
      </div>;
    })}</div>
    {!matching.length && <p className="crowns-compact-empty">No planning subjects match this selection.</p>}
  </section>;
}
