import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
export const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
export const sha=value=>createHash('sha256').update(JSON.stringify(value,(_,v)=>
  v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex')
export const plus=(day,n)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
const day=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && plus(d,0)===d
export const hex=x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x)
export function requireOK(ok){if(!ok)throw Error('Weekly verification failed closed')}
export const key=r=>[r.league,r.game,r.id].join('/')
const authored=['millionaire','average_fan','bar_trivia','sports_feud']
export const demand={
 millionaire:Object.fromEntries(Array.from({length:8},(_,i)=>['q'+(i+1),1])),
 average_fan:{grade2:2,grade3:2,grade4:2,grade5:2,final:1},
 sports_feud:{main:2,fast:5},bar_trivia:{round1:3,round2:3,round3:3,lastCall:1},
 who_am_i:{round1:10,round2:10},wavelength:{cluePool:8},find_leader:{round1:1,round2:1},higher_lower:{round1:10,round2:10}
}
export function history(){
 const old=new Map(),sources=JSON.parse(read('sources.json')).sources
 for(const game of authored){
   const [header,...rows]=read(game+'.tsv').trimEnd().split('\n')
   for(const line of rows){
     const values=line.split('\t'),r=Object.fromEntries(header.split('\t').map((s,i)=>[s,values[i]]))
     requireOK(r.game===game && sources[r.source] && !old.has(key(r)))
     old.set(key(r),r)
   }
 }
 const counts=['PREMIER','CASUAL','REVIEW','RETIRED'].map(d=>[...old.values()].filter(r=>r.disposition===d).length)
 requireOK(old.size===2992 && counts.join()==='1323,832,744,93')
 return old
}
export function indexCatalog(catalog){
 const rows=new Map()
 catalog.inventory((league,game,group,row,id=row.id,retired=false)=>{
   const entry={league,game,id,group,retired,dynamic:!!(row.contentType && row.contentType!=='evergreen'),
     start:row.activeFrom?.slice(0,10),end:row.expiresAt?.slice(0,10),
     fingerprint:sha({league,game,group,id,row})}
   requireOK(['ufc','nfl','cfb','nba'].includes(league)&&!!id&&!rows.has(key(entry)))
   rows.set(key(entry),entry)
 })
 return rows
}
export function certify(rows,ledger,today,old=history()){
 requireOK(ledger.schema===1 && day(today))
 const approvals=new Map()
 for(const c of ledger.certificates){
   requireOK(!approvals.has(key(c)) && hex(c.fingerprint) && day(c.checked) && c.checked<=today &&
     ['PREMIER','CASUAL','RETIRED','REVIEW'].includes(c.disposition) &&
     ['verified','pending','invalid'].includes(c.factual) && ['verified','pending','invalid'].includes(c.editorial) &&
     ['historical','dynamic'].includes(c.scope) && (c.expires===undefined||day(c.expires)) &&
     (c.scope!=='dynamic'||(day(c.asOf)&&c.asOf<=c.checked&&day(c.expires)&&c.checked<c.expires)) &&
     Array.isArray(c.evidence) && c.evidence.length>0 && c.evidence.every(x=>typeof x==='string'&&x.trim().length>6) &&
     [c.family,c.answer,c.subject,c.category,c.group].every(hex))
   approvals.set(key(c),c)
 }
 return [...rows.values()].map(row=>{
   const k=key(row),c=approvals.get(k),prior=old.get(k)
   const retired=row.retired||prior?.disposition==='RETIRED'||c?.disposition==='RETIRED'
   const changed=!!c&&(c.fingerprint!==row.fingerprint||c.group!==sha(row.group))
   const expired=!!((row.end&&row.end<=today)||(c?.expires&&c.expires<=today))
   const valid=!!c&&!changed&&!expired&&!retired&&(!row.dynamic||c.scope==='dynamic')&&(!row.start||row.start<=today)
   const factual=valid&&c.factual==='verified'
   const verified=factual&&c.editorial==='verified'
   const disposition=retired?'RETIRED':changed?'REVIEW':c?.disposition??prior?.disposition??'REVIEW'
   return {...row,prior,c,changed,expired,disposition,factual,verified,eligible:verified&&disposition==='PREMIER'&&!!demand[row.game]}
 })
}
export const eligible=(r,end)=>r.eligible&&(!r.c.expires||end<r.c.expires)&&(!r.end||end<r.end)
export function interval(rows,game){
 if(!authored.includes(game))return null
 return Math.min(...Object.entries(demand[game]).map(([group,n])=>{
   const pool=rows.filter(r=>r.group===group)
   return Math.floor(Math.min(...['family','answer','subject'].map(k=>new Set(pool.map(r=>r.c[k])).size))/n)*6
 }))
}
export const exposure=r=>[sha(r.id),r.c.family,r.c.answer,r.c.subject]
function rank(keys,used,last,seed){
 const dates=keys.map(k=>last[k]??'').sort().reverse()
 return [dates[0],dates.filter(Boolean).length,used,sha([seed,keys])].join('|')
}
// Keys and usage stay in the private workspace. Never log the seed, plan or selections.
export function select(rows,league,game,end,seed,last={},taken=new Set()){
 requireOK(!!demand[game]&&day(end)&&!!seed)
 const chosen=[],categories=new Map(),used=new Set(taken)
 for(const [group,n] of Object.entries(demand[game])){
   for(let i=0;i<n;i++){
     const options=rows.filter(r=>r.league===league&&r.game===game&&r.group===group&&eligible(r,end)&&
       !exposure(r).some(x=>used.has(x)))
     const score=r=>rank(exposure(r),String(categories.get(r.c.category)??0).padStart(3,'0'),last,seed)
     options.sort((a,b)=>score(a).localeCompare(score(b)))
     const pick=options[0]
     if(!pick) return {shortage:group,missing:n-i}
     chosen.push(pick)
     exposure(pick).forEach(x=>used.add(x))
     categories.set(pick.c.category,1+(categories.get(pick.c.category)??0))
   }
 }
 return {chosen}
}
export function reserve(remaining,needed){
 if(!needed)return 'window closed'
 if(remaining>=Math.min(12,needed))return 'covered'
 return remaining<=4?'urgent':remaining<=8?'replenish':'watch'
}
