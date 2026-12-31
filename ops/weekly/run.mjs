import {load} from './load.mjs'
import {read,sha,key,indexCatalog,certify,requireOK} from './engine.mjs'
import {inspect,summarize,dashboard,windows} from './monitor.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date())
async function production(){
  const ref=process.env.SUPABASE_PROJECT_ID,token=process.env.SUPABASE_ACCESS_TOKEN
  requireOK(ref==='rvbspcjvebgwqzssayts'&&token)
  const response=await fetch('https://api.supabase.com/v1/projects/'+ref+'/database/query',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({query:read('live.sql'),read_only:false}),signal:AbortSignal.timeout(20000)})
  requireOK(response.ok)
  const result=await response.json()
  return (Array.isArray(result)?result:result.result??result.rows)[0].health
}
async function main(){
 const mode=process.argv[2]
 const ledger=JSON.parse(read('ledger.json'))
 const source=await load()
 const rows=certify(indexCatalog(source),ledger,today)
 requireOK(rows.filter(x=>x.retired).every(x=>x.disposition==='RETIRED'))
 let live
 if(mode==='--live'){
   requireOK(process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_REPOSITORY==='codyking0602/Octagon-HQ')
   try{live=await production()}catch{await sleep(5000);live=await production()}
 }else if(mode==='--snapshot'||mode==='--work'&&process.argv[3]){
   live=JSON.parse(readFileSync(process.argv[3]))
 }else if(mode==='--prepare'){
   const {prepare}=await import('./prepare.mjs')
   const output=resolve(process.argv[4])
   requireOK(!process.env.CI&&!output.startsWith(process.cwd()+'/'))
   const packet=JSON.parse(readFileSync(process.argv[3]))
   const result=await prepare(source,rows,packet,today)
   writeFileSync(output,JSON.stringify(result),{mode:0o600,flag:'wx'})
   return
 }else{
   requireOK(mode==='--test'||mode==='--work')
   live={protected:true,rows:windows.flatMap(w=>w.leagues.flatMap((league,i)=>source.rotation.map((game,j)=>{
     const slot=i*12+j
     return {league,game,slot,version:w.version,digest:w.digest,ready:true,installed:true,sealed:true,matches:true,
       day:new Date(Date.parse(w.anchor)+604800000*slot).toISOString().slice(0,10)}
   })))}
 }
 const status=inspect(live,today,source.rotation)
 const summary=summarize(rows,status,today)
 if(mode==='--work'){
   requireOK(!process.env.CI)
   console.log(JSON.stringify({basis:process.argv[3]?'snapshot':'calendar projection, verify live before release',assignments:summary.assignments},null,2))
   return
 }
 if(mode==='--test'){
   requireOK(summary.table.length>=39)
   console.log('Offline inventory',rows.length,'source rows,',summary.table.length,'scopes')
   return
 }
 const body=dashboard(summary,status)
 if(mode==='--snapshot'){console.log(body);return}
 const receipt={version:1,observed:new Date().toISOString(),run:process.env.GITHUB_RUN_ID,head:process.env.GITHUB_SHA,
    digest:sha(rows.map(r=>[key(r),r.fingerprint,r.disposition,r.verified])),table:summary.table,
    coverage:Object.fromEntries(Object.entries(status).map(([league,{future,...s}])=>[league,s])),
    needsWork:summary.assignments.some(a=>a.urgent)}
 writeFileSync('weekly-receipt.json',JSON.stringify(receipt))
 writeFileSync('weekly-report.md',body)
 requireOK(Object.values(status).every(s=>!s.missing))
}
main().catch(()=>{console.error('Weekly validation stopped. Verify the ledger, current inventory, release authority and live schedule privately.');process.exitCode=1})
