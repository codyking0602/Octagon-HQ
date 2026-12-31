// This step only consumes sealed, individually authorized successors. Never writes board JSON.
import {requireOK,plus,hex,sha} from './engine.mjs'
import {windows} from './monitor.mjs'
export function installation(p,authority,rows,live,today,plans=windows){
 const prior=plans[plans.indexOf(p)-1]
 const previous=plans.find(x=>x.version===p.version.replace(/\d+$/,n=>String(+n-1)))
 requireOK(prior&&previous&&/^(football|ufc|nba)-weekly-premier-v[1-9]\d{0,5}$/.test(p.version)&&hex(p.digest))
 requireOK(p.anchor===plus(previous.anchor,previous.leagues.length*84)&&p.anchor>today&&
   authority?.version===p.version&&authority.digest===p.digest&&authority.anchor===p.anchor&&
   hex(authority.privateProof)&&hex(authority.historyDigest)&&authority.validThrough>=plus(p.anchor,p.leagues.length*84-1)&&
   authority.inventoryDigest===inventoryDigest(rows)&&authority.authenticatedBoards===12*p.leagues.length&&
   authority.ownerApproved===true&&authority.secrecy===true&&authority.replay===true&&authority.standings===true&&
   authority.isolation===true&&authority.scoring===true&&authority.resume===true)
 const staged=live.rows.filter(b=>b.version===p.version)
 requireOK(live.protected&&staged.length===p.leagues.length*12&&staged.every(b=>b.ready&&b.sealed&&b.digest===p.digest&&!b.installed&&!b.published))
 requireOK(hex(authority.plan)&&/^\d{4}-\d{2}-\d{2}$/.test(authority.validThrough)&&plus(authority.validThrough,0)===authority.validThrough)
 return {p_version:p.version,p_digest:p.digest,p_approval:sha({window:p,authorization:authority})}
}
async function callInstaller(request,credentials,send){
 const {project,token}=credentials
 requireOK(project==='rvbspcjvebgwqzssayts'&&token)
 const options=()=>({redirect:'error',signal:AbortSignal.timeout(20000)})
 // Same protected service-key lookup as Crowns retention. Never serialize responses into logs.
 const keys=await send('https://api.supabase.com/v1/projects/'+project+'/api-keys?reveal=true',
   {...options(),headers:{Authorization:'Bearer '+token}})
 requireOK(keys.ok)
 const all=await keys.json()
 const service=all.find(k=>k.type==='secret'&&!k.disabled&&k.api_key)??
   all.find(k=>k.type==='legacy'&&!k.disabled&&/service[_-]?role/i.test(k.name??'')&&k.api_key)
 requireOK(service)
 const response=await send('https://'+project+'.supabase.co/rest/v1/rpc/activate_authorized_premier_successor',{
   ...options(),method:'POST',headers:{apikey:service.api_key,'Content-Type':'application/json',
     ...(service.type==='legacy'?{Authorization:'Bearer '+service.api_key}:{})},body:JSON.stringify(request)})
 requireOK(response.ok)
 return response.json()
}
export async function activate(request,credentials,send=fetch){
 requireOK(await callInstaller(request,credentials,send)===true)
}
export async function denialProbe(credentials,send=fetch){
 // The schema forbids this version. No release or approval can match it.
 const probe={p_version:'no-such-version',p_digest:'0'.repeat(64),p_approval:'0'.repeat(64)}
 requireOK(await callInstaller(probe,credentials,send)===false)
}
export function inventoryDigest(rows){
 return sha(rows.filter(r=>r.eligible).map(r=>[r.league,r.game,r.id,r.fingerprint,sha(r.c)]).sort())
}
