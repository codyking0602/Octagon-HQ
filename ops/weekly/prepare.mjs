// Private Work input only. The same native compiler and sealed SQL contract own every game.
import {plus,sha,hex,eligible,key,select,exposure,demand,requireOK} from './engine.mjs'
import {windows} from './monitor.mjs'
const bySlot=(a,b)=>a.slot-b.slot
export function usage(events,live,today){
 const last={},seen=new Set()
 for(const e of events){
   requireOK(e.keys.length>0&&e.keys.every(hex)&&plus(e.day,0)===e.day)
   if(e.version){
     const board=live.rows.find(r=>r.version===e.version&&r.slot===e.slot)
     requireOK(board?.sealed&&board.day===e.day&&board.digest===e.digest)
     seen.add(e.version+'/'+e.slot)
   }else requireOK(e.day<=today)
   for(const k of e.keys) if(!last[k]||last[k]<e.day)last[k]=e.day
 }
 // Reserve unpublished slots too. A missing private usage map may never become an empty history.
 requireOK(live.protected&&live.rows.length>=48&&live.rows.every(b=>seen.has(b.version+'/'+b.slot)))
 return last
}
export function approvedOption(option,index,league,game,end,allowed,taken){
 // Exact private serializer bindings and their source dependencies are reviewed as one unit.
 const {slot,binding,dependencies}=option
 if(!allowed.has(sha(option))||slot.league!==league||slot.game!==game||!dependencies.length)return null
 const linked=dependencies.map(k=>index.get(k))
 if(linked.some(r=>!r||!eligible(r,end)||r.game!==game||
    (r.league!==league&&(!['nfl','cfb'].includes(league)||!['nfl','cfb'].includes(r.league)||
     !['who_am_i','find_leader','higher_lower','wavelength'].includes(game)))))return null
 const items=Object.values(slot.groups).flat()
 if(!['find_leader','higher_lower'].includes(game)){
   if(items.length!==linked.length)return null
   for(const [group,qs] of Object.entries(slot.groups)){
     for(const [i,q] of qs.entries()){
       const r=linked.find(r=>r.id===q.id)
       if(!r||q.factKey!==r.c.family||r.group!==(game==='who_am_i'?'clue'+(i+1):group))return null
     }
   }
 }else if(!linked.some(r=>r.group===(game==='find_leader'?'definition':'statistics')))return null
 const unique=['family','answer','subject']
 if(['sports_feud','millionaire','average_fan','bar_trivia'].includes(game)&&
   unique.some(k=>new Set(linked.map(r=>r.c[k])).size!==linked.length))return null
 const keys=[...new Set([...linked.flatMap(exposure),...items.flatMap(x=>[sha(x.id),x.factKey])])]
 if(keys.some(k=>taken.has(k)||!hex(k)))return null
 return {slot,binding,keys,categories:new Set(linked.map(r=>r.c.category)).size}
}
export async function prepare(source,rows,packet,today){
 const {version,anchorMonday,leagues,live,events,options,authority}=packet
 const predecessor=windows.filter(w=>w.version.split('-')[0]===version.split('-')[0]).at(-1)
 requireOK(predecessor&&version===predecessor.version.replace(/\d+$/,n=>String(+n+1))&&
   anchorMonday===plus(predecessor.anchor,84*predecessor.leagues.length)&&anchorMonday>today&&
   packet.observed===today&&hex(packet.seed)&&authority.version===version&&authority.anchor===anchorMonday&&
   sha(leagues)===sha(authority.leagues)&&sha({events,live})===authority.historyDigest)
 const prior=live.rows.filter(r=>r.version===predecessor.version).sort(bySlot)
 requireOK(prior.length===12*leagues.length&&prior.every((b,i)=>b.slot===i&&b.installed&&b.matches&&b.digest===predecessor.digest))
 requireOK(!live.rows.some(b=>b.version===version))
 if(version.startsWith('nba-'))requireOK(authority.seasonApproval&&authority.seasonStart<=anchorMonday&&authority.seasonEnd>=plus(anchorMonday,83))
 const last=usage(events,live,today),taken=new Set(),bindings={},slots=[],journal=[]
 const allowed=new Set(authority.options),index=new Map(rows.map(r=>[key(r),r]))
 for(const league of leagues)for(const game of source.rotation){
   const i=slots.length,day=plus(anchorMonday,7*i),end=plus(day,6),seed=sha([packet.seed,version,i])
   let pick
   if(['average_fan','bar_trivia'].includes(game)){
     const {chosen}=select(rows,league,game,end,seed,last,taken)
     if(chosen){
       const groups=Object.fromEntries(Object.keys(demand[game]).map(g=>[g,chosen.filter(r=>r.group===g).map(r=>
         ({id:r.id,factKey:r.c.family,sourceRef:r.c.evidence[0],certification:'approved'}))]))
       pick={slot:{league,game,groups},keys:chosen.flatMap(exposure)}
     }
   }
   if(!pick){
     const candidates=options.map(o=>approvedOption(o,index,league,game,end,allowed,taken)).filter(Boolean)
     const score=o=>[o.keys.map(k=>last[k]??'').sort().at(-1),10000-o.categories,sha([seed,o.keys])].join('|')
     pick=candidates.sort((a,b)=>score(a).localeCompare(score(b)))[0]
   }
   requireOK(pick)
   slots.push(pick.slot)
   if(pick.binding)bindings[i]=pick.binding
   pick.keys.forEach(k=>taken.add(k))
   journal.push({version,slot:i,day,keys:pick.keys})
 }
 const manifest={version,anchorMonday,certificationRef:sha(authority),slots}
 const compiled=await source.compilePremierWeeklyRelease(manifest,bindings)
 return {manifest,bindings,...compiled,events:journal.map(e=>({...e,digest:compiled.release.certification_sha256}))}
}
