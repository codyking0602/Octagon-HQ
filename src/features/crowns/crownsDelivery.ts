import {useEffect, useRef, useState} from "react";
import {crownsClient, CROWNS_ASSETS_BUCKET, type CrownsData} from "./crownsData";

import {useDerivatives, derivativeKey} from "./crownsImagePresets";
export {useDerivatives} from "./crownsImagePresets";
const renewalMs = 50 * 60 * 1000;
async function sign(paths: string[]) {
  const {data,error} = await crownsClient().storage.from(CROWNS_ASSETS_BUCKET).createSignedUrls(paths,3600);
  if(error) throw error;
  const links=new Map<string,string>();
  for(const item of data??[]) if(item.path && item.signedUrl) links.set(item.path,item.signedUrl);
  return links;
}

export function useVisibleThumbnails(catalog: CrownsData | null, retry: number) {
  const root = useRef<HTMLDivElement>(null);
  const [record,setRecord] = useState<{catalog:CrownsData; urls:Record<string,string>}>();
  useEffect(()=>{
    const element=root.current;
    if(!useDerivatives || !element || !catalog) return;
    const currentCatalog=catalog;
    const allowed=new Set([...catalog.cards,...catalog.variants].flatMap(row=>[row.front_path,row.back_path]));
    const visible=new Set<Element>();
    const attempted=new Set<string>();
    let live=true;
    let scheduled=false;
    async function flush() {
      scheduled=false;
      const paths=[...new Set([...visible].map(el=>el.getAttribute("data-crowns-thumb")))]
        .filter((p):p is string=>!!p && allowed.has(p) && !attempted.has(p));
      for(let i=0;i<paths.length && live;i+=48){
        const batch=paths.slice(i,i+48).filter(p=>!attempted.has(p));
        if(!batch.length) continue;
        batch.forEach(p=>attempted.add(p));
        let links=new Map<string,string>();
        try { links=await sign(batch.map(p=>derivativeKey(p,"thumb"))); } catch { /* An unavailable derivative stays a placeholder. */ }
        if(!live) return;
        const next=Object.fromEntries(batch.map(p=>[p,links.get(derivativeKey(p,"thumb"))??""]));
        setRecord(old=>({catalog:currentCatalog,urls:{...(old?.catalog===catalog?old.urls:{}),...next}}));
      }
    }
    function queue(){if(!scheduled && live){scheduled=true;queueMicrotask(()=>void flush());}}
    const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(entries=>{
      for(const entry of entries){if(entry.isIntersecting)visible.add(entry.target);else visible.delete(entry.target);}
      queue();
    },{rootMargin:"0px"});
    const tracked=new Set<Element>();
    function scan(){
      const current=new Set(element!.querySelectorAll("[data-crowns-thumb]"));
      for(const node of tracked) if(!current.has(node)){observer?.unobserve(node);tracked.delete(node);visible.delete(node);}
      for(const node of current) if(!tracked.has(node)){tracked.add(node);observer?.observe(node);}
      queue();
    }
    function handleError(event: Event) {
      const img = event.target;
      if (!(img instanceof HTMLImageElement)) return;
      const source = img.closest("[data-crowns-thumb]")?.getAttribute("data-crowns-thumb");
      if (!source || !allowed.has(source)) return;
      setRecord(old => old?.catalog === currentCatalog && old.urls[source] === img.getAttribute("src")
        ? {catalog:currentCatalog, urls:{...old.urls,[source]:""}} : old);
    }
    element.addEventListener("error", handleError, true);
    scan();
    const mutations=new MutationObserver(scan);
    mutations.observe(element,{childList:true,subtree:true,attributes:true,attributeFilter:["data-crowns-thumb"]});
    const renew=()=>{attempted.clear();queue();};
    const timer=setInterval(renew,renewalMs);
    window.addEventListener("online",renew);
    return ()=>{live=false;element.removeEventListener("error", handleError, true);clearInterval(timer);observer?.disconnect();mutations.disconnect();window.removeEventListener("online",renew);};
  },[catalog,retry]);
  return {root,urls:catalog && record?.catalog===catalog?record.urls:{}};
}

export function useFaceLinks(front:string|undefined,back:string|undefined,kind:"viewer"|"original",enabled:boolean) {
  const [record,setRecord]=useState<{front?:string;back?:string;kind:string;links:Map<string,string>}>();
  useEffect(()=>{
    if(!enabled || !useDerivatives || (!front&&!back)) {
      setRecord(undefined);
      return;
    }
    let live=true;
    const sources=[...new Set([front,back].filter((p):p is string=>!!p))];
    const keys=sources.map(p=>kind==="viewer"?derivativeKey(p,"viewer"):p);
    async function load(){
      let links=new Map<string,string>();
      try {links=await sign(keys);} catch { /* Retain the unavailable face state. */ }
      if(live)setRecord({front,back,kind,links});
    }
    void load();
    // An explicit original is retained as local bytes until the pane closes.
    const timer = kind === "viewer" ? setInterval(() => void load(), renewalMs) : undefined;
    return () => {live=false;clearInterval(timer);};
  },[front,back,kind,enabled]);
  const current=enabled && record?.front===front && record?.back===back && record?.kind===kind ? record:undefined;
  const link=(p?:string)=>p?current?.links.get(kind==="viewer"?derivativeKey(p,"viewer"):p):undefined;
  return {front:link(front),back:link(back),pending:enabled && !!(front||back) && !current};
}
