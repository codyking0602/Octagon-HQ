import {useState,type CSSProperties} from "react";
import {postseasonTeamBrand} from "./cfbPostseasonBranding";

export function PostseasonTeamMark({team,cachedLogo}:{team:string;cachedLogo?:string}){
 const brand=postseasonTeamBrand(team,cachedLogo);
 const [failed,setFailed]=useState<string|null>(null);
 const logo=failed===brand.logo?cachedLogo&&cachedLogo!==brand.logo?cachedLogo:null:brand.logo;
 const [failedFallback,setFailedFallback]=useState<string|null>(null);
 const src=logo===failedFallback?null:logo;
 return <span className={`football-pick-team-mark${src?"":" is-empty"}`} aria-hidden="true">
  {src?<img src={src} alt="" loading="lazy" onError={()=>src===brand.logo?setFailed(src):setFailedFallback(src)}/>:null}
 </span>;
}
export function PostseasonTeamButton({team,seed,selected,disabled,label,onClick,cachedLogo,side="away",result}:{team:string;seed?:number;selected:boolean;disabled:boolean;label:string;onClick:()=>void;cachedLogo?:string;side?:"home"|"away";result?:"correct"|"incorrect"}){
 const brand=postseasonTeamBrand(team,cachedLogo);
 return <button type="button" className={`football-pick-team cfb-postseason__team is-${side}${selected?" is-selected":""}${result?" is-"+result:""}`} style={{"--football-pick-team-color":brand.color} as CSSProperties} disabled={disabled} aria-pressed={selected} aria-label={label} onClick={onClick}>
   <PostseasonTeamMark key={team} team={team} cachedLogo={cachedLogo}/>
   <span className="football-pick-team-copy"><strong>{seed?<span className="cfb-postseason__seed">#{seed} </span>:null}{brand.school}</strong></span>
   <b className="cfb-postseason__check" aria-hidden="true">{result==="incorrect"?"×":selected?"✓":"○"}</b>
 </button>;
}
