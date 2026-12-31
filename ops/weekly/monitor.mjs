import {read,sha,key,requireOK,hex,plus,reserve,demand,interval,eligible} from './engine.mjs'
export const windows=JSON.parse(read('windows.json'))
export const leagues=['ufc','nfl','cfb','nba']
export function inspect(live,today,rotation,plans=windows){
 requireOK(live.protected===true&&Array.isArray(live.rows))
 const approved=new Set()
 const byLeague=Object.fromEntries(leagues.map(l=>[l,[]]))
 for(const p of plans){
   const [sport,version]=p.version.split('-weekly-premier-v')
   requireOK(['ufc','football','nba'].includes(sport)&&/^[1-9]\d{0,5}$/.test(version)&&hex(p.digest)&&!approved.has(p.version))
   requireOK(new Date(p.anchor).getUTCDay()===1 && (sport==='football'?
     p.leagues.length===2&&[...p.leagues].sort().join()==='cfb,nfl':p.leagues.join()===sport))
   if(+version>1){
     const previous=plans.find(w=>w.version===sport+'-weekly-premier-v'+(+version-1))
     requireOK(previous&&plus(previous.anchor,previous.leagues.length*84)===p.anchor)
     requireOK(sport!=='nba'||(p.seasonApproval&&p.seasonEnd>=plus(p.anchor,83)&&p.seasonStart<=p.anchor))
   }
   approved.add(p.version)
   const boards=live.rows.filter(b=>b.version===p.version).sort((a,b)=>a.slot-b.slot)
   requireOK(boards.length===12*p.leagues.length)
   for(let i=0;i<boards.length;i++){
     const b=boards[i]
     requireOK(b.digest===p.digest&&b.slot===i&&b.league===p.leagues[Math.floor(i/12)]&&b.day===plus(p.anchor,i*7)
       &&b.ready&&b.sealed&&(!b.installed||b.matches)&&(+version>1||b.installed))
     if(i%12===0) requireOK(boards.slice(i,i+12).map(x=>x.game).sort().join()===[...rotation].sort().join())
     requireOK(!b.published||b.day<=plus(today,1))
     byLeague[b.league].push(b)
   }
 }
 requireOK(live.rows.every(b=>approved.has(b.version)||!b.installed))
 const result={}
 for(const league of leagues){
   const all=byLeague[league].sort((a,b)=>a.day.localeCompare(b.day))
   const future=all.filter(b=>b.day>=today&&!b.published)
   const missing=all.filter(b=>b.day<today&&!b.published).length
   const n=future.filter(b=>b.installed).length,privateCount=future.length-n
   // Finite commitments end at the last approved slot. UFC replenishes continuously;
   // extension still needs a separately approved window and exact digest.
   const needed=league==='ufc'?12:future.length
   result[league]={future,n,privateCount,missing,next:future[0]?.day??'—',state:reserve(future.length,needed),
     published:all.filter(b=>b.published).length}
 }
 return result
}
export function summarize(rows,status,today){
 const groups=new Map(),baseline=new Map()
 for(const l of leagues) for(const line of read('baseline/'+l+'.txt').trim().split('\n')){
   requireOK(line.length===32&&!baseline.has(line.slice(0,16)))
   baseline.set(line.slice(0,16),line.slice(16))
 }
 for(const r of rows){
   const name=r.league+'/'+r.game
   if(!groups.has(name))groups.set(name,[])
   groups.get(name).push(r)
   const k=sha(key(r)).slice(0,16),prior=baseline.get(k)
   r.fresh=!prior
   r.drift=r.changed||!!(prior&&prior!==r.fingerprint.slice(0,16))
   baseline.delete(k)
 }
 const table=[],assignments=[]
 for(const [name,items] of [...groups].sort()){
   const {league,game}=items[0],s=status[league],boards=s.future.filter(b=>b.game===game)
   const count=fn=>items.filter(fn).length
   const end=plus(boards[0]?.day??today,6)
   const pool=items.filter(r=>eligible(r,end))
   const pending=items.filter(r=>r.disposition!=='RETIRED'&&(!r.verified||r.disposition==='REVIEW'))
   const gaps=Object.entries(demand[game]??{}).filter(([g,n])=>pool.filter(r=>r.group===g).length<n*2).map(([g])=>g)
   const input=['find_leader','higher_lower','who_am_i','wavelength'].includes(game)
   const short=input?'pool, rules and native binding':gaps.join(', ')||'Casual checks'
   const urgent=['urgent','replenish'].includes(s.state)&&!!demand[game]
   const priority=r=>[gaps.includes(r.group)?0:1,r.disposition==='PREMIER'?0:1,r.prior?0:1,key(r)].join('/')
   pending.sort((a,b)=>priority(a).localeCompare(priority(b)))
   const batch=pending.slice(0,10)
   const casual=pending.find(r=>r.disposition==='CASUAL'&&!batch.includes(r))
   if(casual)batch.push(casual)
   if(batch.length||urgent)assignments.push({name,urgent,remaining:s.n+s.privateCount,next:s.next,short,
     work:batch.map(r=>({id:r.id,fingerprint:r.fingerprint,group:r.group,history:r.prior??null,
       reason:r.expired?'renew or exclude':r.drift?'compare version':r.fresh?'new':'verify missing evidence'}))})
   const weeks=interval(pool,game)
   const editorial=items.filter(r=>r.disposition==='PREMIER'&&!r.expired)
   const ceiling=weeks===null?null:Math.min(...Object.entries(demand[game]).map(([g,n])=>
     Math.floor(new Set(editorial.filter(r=>r.group===g).map(r=>r.prior?.family||r.id)).size/n)*6))
   table.push([name,items.length,count(r=>r.factual),...['PREMIER','CASUAL'].map(d=>count(r=>r.disposition===d)),
     pending.length,count(r=>r.disposition==='RETIRED'),pool.length,boards.length,boards[0]?.day??'—',
     weeks===null?'—':weeks<12?'short':weeks+'w',ceiling===null?'—':ceiling+'w',count(r=>r.fresh),count(r=>r.drift),count(r=>r.expired)])
 }
 return {table,assignments:assignments.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||a.next.localeCompare(b.next)||Number(b.name.startsWith('ufc/'))-Number(a.name.startsWith('ufc/'))),absent:baseline.size}
}
export function dashboard(summary,status){
 const header=['League / game','Total','Facts','P','C','To verify','Retired','Eligible','Boards','Next CT','Repeat','P ceiling','New','Changed','Expired']
 const lines=['## Weekly operations','', 'League | Installed left | Certified private | Published | Next CT | Reserve | Missed',
   '---|---:|---:|---:|---|---|---:']
 for(const league of leagues){
   const s=status[league]
   lines.push([league,s.n,s.privateCount,s.published,s.next,s.state,s.missing].join(' | '))
 }
 lines.push('', 'December private rehearsals remain on hold. UFC 36, Football 24, NBA 12 outside season. No draft counts toward coverage.',
   '',header.join(' | '),header.map(()=> '---').join('|'),...summary.table.map(row=>row.join(' | ')),
   '', 'P/C are editorial. Facts require current evidence. To verify overlaps P/C. Repeat is the limiting difficulty estimate in active weeks. P ceiling estimates active weeks from editorial candidates alone, before factual and overlap checks. Short means fewer than two boards at a required difficulty. A dash means generated, calibrated or Casual only.',
   '', 'Who Am I counts clues. Football Wavelength shares one pool. Generated games count source inputs, not permutations. '+summary.absent+' baseline IDs absent.',
   '', '### Work queue')
 for(const a of summary.assignments.filter(a=>a.urgent).concat(summary.assignments.filter(a=>!a.urgent).slice(0,1))){
   lines.push('- '+a.name+' · '+a.remaining+' weeks · '+a.short+' · '+a.work.map(r=>sha(a.name+'/'+r.id).slice(0,16)).join(' '))
 }
 lines.push('', 'Work — Run node ops/weekly/run.mjs --work on current main. Follow ops/weekly/README.md. Reuse the linked evidence, verify the listed IDs and add one Casual batch. Return one tested certification PR and keep private evidence offline.')
 return lines.join('\n')
}
