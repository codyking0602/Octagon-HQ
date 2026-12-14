import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { CrownsHome } from "../../src/features/crowns/CrownsHome";
import { CrownsVault, OwnedArtwork, resolveOwned } from "../../src/features/crowns/CrownsVault";
import { crownsHomeFeatures } from "../../src/features/crowns/crownsHomeFeatures";
import type { CrownsData } from "../../src/features/crowns/crownsData";
import { createRoot } from "react-dom/client";
import { CrownsViewer } from "../../src/features/crowns/CrownsViewer";
import { crownsExperience } from "../../src/features/crowns/crownsExperience";
import "../../src/styles/global.css";
import "../../src/styles/crowns.css";

function Fixture() {
  const [open,setOpen] = useState(false);
  const [face,setFace] = useState<"front"|"back">("front");
  const imageFor = (face: "front" | "back") => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="275" height="375"><rect width="275" height="375" fill="${face==="front"?"#876441":"#21466a"}"/><text x="20" y="50" fill="white">${face}</text></svg>`);
  const width = new URLSearchParams(location.search).get("width");
  const experience = crownsExperience(width==="320" ? {family:"classic",series:"classic-base"} : width==="390" ? {family:"eclipse",series:"lunar",rarity:"signature"} : {family:"nova",series:"dreamscape",serialLimit:1});
  return <main className="crowns-page" data-crowns-viewer-fixture="ready">
    <button className="crowns-checklist-row__main" onClick={()=>{setFace("front");setOpen(true);}}>Michael Scott</button>
    {open && <CrownsViewer title="Michael Scott" experience={experience} face={face} collection="2026 · Classic · Classic Base" detail="Subject 001" frontSrc={imageFor("front")} backSrc={imageFor("back")} onFaceChange={setFace} onClose={()=>setOpen(false)}
      >
      <div className="crowns-modal__copy">
        <div className="crowns-official-name"><span>OFFICIAL CARD NAME</span><strong>2026 CROWNS POSTER COLLECTION Michael Scott Extraordinary Collector Edition With A Very Long Name</strong><button className="crowns-action crowns-action--outline">COPY CARD NAME</button></div>
      </div>
    </CrownsViewer>}
  </main>;
}
function HomeFixture() {
  const [seen] = useState(() => new Set<string>());
  const [selected,setSelected] = useState<number|null>(null);
  const series = ["classic-base","eclipse-base","nova-base","poster-collection"].map((slug,i)=>({
    slug, family:["classic","eclipse","nova","independent"][i],name:["Classic Base","Eclipse Base","Nova Base","Poster Collection"][i],
    orientation:i===3?"landscape":"portrait",sort_order:i,
  }));
  const cards = series.map((item,i)=>({
    id:i+1,subject_id:i+1,title:["Vince Young","Jon Jones","Joe Rogan","Good Will Hunting"][i],series_slug:item.slug,
    status:"finished",release_year:2026,subject_number:i+1,front_path:"front-"+i,back_path:"back-"+i,
  }));
  const data = {cards,series,subjects:[],variants:[],templates:[],copies:[]} as unknown as CrownsData;
  const urls = Object.fromEntries(cards.map((card,i)=>{
    const width=i===3?375:275,height=i===3?275:375;
    const artwork='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><rect width="'+width+'" height="'+height+'" fill="'+["#876441","#343b4a","#524077","#765c45"][i]+'"/><text x="15" y="44" fill="white">'+card.title+'</text></svg>';
    return [card.front_path,"data:image/svg+xml,"+encodeURIComponent(artwork)];
  }));
  return <MemoryRouter><main className="crowns-page crowns-page--home" data-crowns-home-fixture="ready" data-selected-card={selected}>
    <CrownsHome data={data} urls={urls} features={crownsHomeFeatures(data,3)} seen={seen} signing={false}
      onOpen={setSelected} onExplore2026={()=>{}}/>
  </main></MemoryRouter>;
}
function VaultFixture() {
  const [seen] = useState(() => new Set<string>());
  const [selected,setSelected] = useState("");
  const series = ["classic-base","eclipse-base","nova-base","poster-collection"].map((slug,i)=>({
    slug, family:["classic","eclipse","nova","independent"][i],name:["Classic Base","Eclipse Base","Nova Base","Poster Collection"][i],
    orientation:i===3?"landscape":"portrait",sort_order:i,
  }));
  const cards = series.map((item,i)=>({
    id:i+1,subject_id:i+1,title:["Vince Young","Jon Jones","Joe Rogan","Good Will Hunting"][i],series_slug:item.slug,
    status:"finished",release_year:2026,subject_number:i+1,front_path:"front-"+i,back_path:"back-"+i,
  }));
  const variants = [{id:10,card_id:2,name:"Gold",variant_kind:"parallel",serial_limit:1,signature_one_of_one:true,front_path:"front-unique",status:"finished"},
    {id:11,card_id:3,name:"Silver",variant_kind:"parallel",serial_limit:25,front_path:"front-parallel",status:"finished"}];
  const data = {cards,series,subjects:[],variants,templates:[],copies:[]} as unknown as CrownsData;
  const urls = Object.fromEntries(["front-0","front-1","front-2","front-3","front-unique","front-parallel"].map((path,i)=>{
    const w=i===3?375:275,h=i===3?275:375;
    return [path,"data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="'+w+'" height="'+h+'" fill="#343b4a"/></svg>')];
  }));
  const items=cards.map((card,i)=>resolveOwned({copy_id:50+i,profile_id:"fixture",card_id:card.id,variant_id:i===1?10:i===2?11:null,serial_number:i===1?1:i===2?3:null,confirmed_at:"2026-12-13"},data)).filter(item=>item!==null);
  const onOpen=(id:number,variant:number|null,serial?:number|null)=>setSelected([id,variant,serial].join(":"));
  return <MemoryRouter><main className="crowns-page crowns-page--personal" data-crowns-vault-fixture="ready" data-selected-copy={selected}>
    <section className="crowns-rushmore crowns-my-four"><h1>Mount Rushmore</h1><div className="crowns-rushmore-grid">{items.map((item,i)=><div key={item.copy.copy_id} className="crowns-rushmore-slot"><OwnedArtwork item={item} urls={urls} onOpen={onOpen} hero slot={i+1} seen={seen}/></div>)}</div></section>
    <CrownsVault items={items} total={items.length} urls={urls} onOpen={onOpen}/>
  </main></MemoryRouter>;
}
const fixture = new URLSearchParams(location.search);
createRoot(document.getElementById("root")!).render(fixture.has("home") ? <HomeFixture/> : fixture.has("vault") ? <VaultFixture/> : <Fixture/>);
