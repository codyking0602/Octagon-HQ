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

