import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CrownsViewer } from "../../src/features/crowns/CrownsViewer";
import { crownsExperience } from "../../src/features/crowns/crownsExperience";
import "../../src/styles/global.css";
import "../../src/styles/crowns.css";

function Fixture() {
  const [open,setOpen] = useState(false);
  const [face,setFace] = useState<"front"|"back">("front");
  const imageFor = (face: "front" | "back") => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="275" height="375"><rect width="275" height="375" fill="${face==="front"?"#876441":"#21466a"}"/><text x="20" y="50" fill="white">${face}</text></svg>`);
  const src = imageFor(face);
  const width = new URLSearchParams(location.search).get("width");
  const experience = crownsExperience(width==="320" ? {family:"classic",series:"classic-base"} : width==="390" ? {family:"eclipse",series:"lunar",rarity:"signature"} : {family:"nova",series:"dreamscape",serialLimit:1});
  return <main className="crowns-page" data-crowns-viewer-fixture="ready">
    <button className="crowns-checklist-row__main" onClick={()=>{setFace("front");setOpen(true);}}>Michael Scott</button>
    {open && <CrownsViewer title="Michael Scott" experience={experience} face={face} src={src} frontSrc={imageFor("front")} backSrc={imageFor("back")} onFaceChange={setFace} onClose={()=>setOpen(false)}
      preview={<div className="crowns-artwork crowns-artwork--portrait"><img src={src} alt={face}/></div>}>
      <div className="crowns-modal__copy">
        <h2>Michael Scott</h2>
        <div className="crowns-official-name"><span>OFFICIAL CARD NAME</span><strong>2026 CROWNS POSTER COLLECTION Michael Scott Extraordinary Collector Edition With A Very Long Name</strong><button className="crowns-action crowns-action--outline">COPY CARD NAME</button></div>
      </div>
    </CrownsViewer>}
  </main>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
