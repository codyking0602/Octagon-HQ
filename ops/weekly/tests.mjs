import {test} from 'node:test'
import assert from 'node:assert/strict'
import {certify,select,reserve,history,sha,plus,interval,exposure,demand} from './engine.mjs'
import {inspect,windows} from './monitor.mjs'
import {usage,approvedOption} from './prepare.mjs'
const today='2026-12-30',league='ufc',game='millionaire'
const rotation=Object.keys(demand).concat(['millionaire','average_fan','sports_feud','bar_trivia'])
const sample=()=>({protected:true,rows:windows.flatMap(p=>p.leagues.flatMap((league,i)=>rotation.map((game,j)=>{
 const slot=i*12+j
 return {game,league,version:p.version,slot,day:plus(p.anchor,slot*7),ready:true,matches:true,installed:true,sealed:true,digest:p.digest}
})))})
const input=new Map(), certificates=[]
for(let i=0;i<24;i++){
 const id='fixture-'+i,group='q'+(1+i%8),fingerprint=sha(id)
 input.set(league+'/'+game+'/'+id,{id,game,league,group,fingerprint})
 certificates.push({id,league,game,group:sha(group),fingerprint,checked:today,scope:'historical',disposition:'PREMIER',
   factual:'verified',editorial:'verified',evidence:['fixture evidence'],answer:sha('a'+i),subject:sha('s'+i),family:sha('f'+i),category:sha(i%3)})
}
const rows=(cs=certificates,source=input)=>certify(source,{schema:1,certificates:cs},today,new Map())
const draw=(rs,last={})=>select(rs,league,game,'2027-01-10','seed',last)
test('historical records stay separate from eligibility',()=>{
 const old=history()
 assert.equal(old.size,2992)
 assert.equal([...old.values()].filter(r=>r.factual==='CERTIFIED').length,7)
 assert.equal(draw(rows([])).shortage,'q1')
})
test('reproducible by grade, unused before repeats and oldest first',()=>{
 const rs=rows(),first=draw(rs).chosen
 assert.equal(interval(rs,game),18)
 assert.deepEqual(draw([...rs].reverse()).chosen,first)
 assert.deepEqual(first.map(r=>r.group),Object.keys(demand.millionaire))
 const last=Object.fromEntries(first.map(r=>[sha(r.id),'2026-12-01']))
 assert.ok(draw(rs,last).chosen.every(r=>!first.includes(r)))
 for(const r of rs)last[sha(r.id)]??='2026-12-28'
 assert.deepEqual(draw(rs,last).chosen,first)
})
test('reject changed, expired, Casual, missing facts, retired and duplicate evidence',()=>{
 for(const patch of [{disposition:'CASUAL'},{disposition:'RETIRED'},{factual:'pending'},{editorial:'invalid'},
  {expires:today},{fingerprint:sha('changed')},{group:sha('q2')}]){
   assert.equal(draw(rows(certificates.map(c=>c.group===sha('q1')?{...c,...patch}:c))).shortage,'q1')
 }
 assert.throws(()=>rows([...certificates,certificates[0]]))
 assert.throws(()=>rows([{...certificates[0],scope:'dynamic'}]))
 assert.equal(draw(rows(certificates.map(c=>({...c,answer:sha('same')})))).shortage,'q2')
 assert.equal(draw(rows(certificates.map(c=>({...c,family:sha('same')})))).shortage,'q2')
 const near=certificates.map(c=>({...c,scope:'dynamic',asOf:today,expires:'2027-01-07'}))
 assert.equal(draw(rows(near)).shortage,'q1')
})
test('private pack is byte-bound and every member needs an active certificate',()=>{
 const chosen=draw(rows()).chosen, index=new Map(chosen.map(r=>[r.id,r]))
 const o={dependencies:[...index.keys()],binding:{run:[]},slot:{league,game,groups:Object.fromEntries(chosen.map(r=>[r.group,[{id:r.id,factKey:r.c.family}]]))}}
 const allowed=new Set([sha(o)])
 const check=(taken=new Set())=>approvedOption(o,index,league,game,today,allowed,taken)
 assert.ok(check())
 assert.equal(check(new Set(exposure(chosen[0]))),null)
 o.binding.run.push(1);assert.equal(check(),null);o.binding.run.pop()
 chosen[0].eligible=false;assert.equal(check(),null)
})
test('calendar, protection, seal drift, early publication and missing usage fail closed',()=>{
 const live=sample()
 assert.equal(inspect(live,today,rotation).ufc.n,12)
 assert.equal(inspect(live,'2027-04-12',rotation).nba.state,'window closed')
 assert.equal(inspect(live,'2027-01-05',rotation).nfl.missing,1)
 const events=live.rows.map(b=>({...b,keys:[sha(b.slot)]}))
 assert.ok(usage(events,live,today))
 assert.throws(()=>usage(events.slice(1),live,today))
 for(const change of [{ready:false},{matches:false},{digest:sha('x')},{installed:false},{sealed:false},{published:true},{slot:1},{league:'nba'}]){
  const copy=sample();Object.assign(copy.rows[0],change)
  assert.throws(()=>inspect(copy,today,rotation))
 }
 assert.throws(()=>inspect({...live,protected:false},today,rotation))
 assert.throws(()=>inspect({...live,rows:live.rows.slice(1)},today,rotation))
})
test('reserve boundaries account for finite seasons',()=>{
 assert.equal(reserve(12,12),'covered')
 assert.equal(reserve(8,12),'replenish')
 assert.equal(reserve(4,12),'urgent')
 assert.equal(reserve(3,3),'covered')
 assert.equal(reserve(0,0),'window closed')
})
import {proof} from './proof.mjs'
test('a green badge without a fresh machine receipt is not proof',()=>{
 const now=new Date('2027-01-05T12:00Z')
 const r={id:1,run_attempt:2,created_at:'2027-01-05T09:20Z',event:'schedule',status:'completed',conclusion:'success'}
 const a={name:'weekly-coverage-1-2',size_in_bytes:505,expired:false}
 assert.equal(proof([r],[a],now).status,'healthy')
 for(const [runs,artifacts] of [[[],[]],[[r],[]],[[r],[{...a,expired:true}]],[[{...r,conclusion:'failure'}],[a]],[[{...r,created_at:'2027-01-02T00:00Z'}],[a]]]){
   assert.equal(proof(runs,artifacts,now).status,'incident')
 }
})
import {activate,inventoryDigest,installation} from './release.mjs'
test('successor installation is exact, one time and gated by authenticated evidence',()=>{
 const live=sample(),p={...windows[0],version:'ufc-weekly-premier-v2',anchor:'2027-03-29',digest:sha('private proof')}
 const staged=live.rows.slice(0,12).map(b=>({...b,version:p.version,day:plus(p.anchor,b.slot*7),installed:false,digest:p.digest}))
 live.rows.push(...staged)
 const plans=windows.concat(p)
 const ok={...p,plan:sha(42),authenticatedBoards:12,ownerApproved:true,secrecy:true,replay:true,standings:true,isolation:true,scoring:true,resume:true,
   privateProof:sha(1),historyDigest:sha(2),inventoryDigest:inventoryDigest(rows()),validThrough:'2027-06-20'}
 const run=a=>installation(p,a,rows(),live,today,plans)
 assert.equal(inspect(live,today,rotation,plans).ufc.privateCount,12)
 assert.deepEqual(run(ok),{p_version:p.version,p_digest:p.digest,p_approval:sha({window:p,authorization:ok})})
 for(const patch of [{ownerApproved:false},{secrecy:false},{authenticatedBoards:11},{inventoryDigest:sha('stale')},{digest:sha('drift')},{validThrough:today}]){
   assert.throws(()=>run({...ok,...patch}))
 }
 staged[0].installed=true;assert.throws(()=>run(ok))
})
import {summarize} from './monitor.mjs'
test('urgent thresholds generate an ID-level assignment even with no eligible content',()=>{
 const s=inspect(sample(),'2027-03-01',rotation)
 const {assignments}=summarize(rows([]),s,today)
 assert.equal(assignments[0].remaining,4)
 assert.equal(assignments[0].urgent,true)
 assert.match(assignments[0].short,/q8/)
 assert.ok(assignments[0].work.every(r=>r.id&&r.fingerprint&&r.reason))
})
test('service handoff uses the expected project and refuses ambiguous responses without a second write',async()=>{
 const credentials={project:'rvbspcjvebgwqzssayts',token:'management-fixture'}
 const request={p_version:'ufc-weekly-premier-v2',p_digest:sha(55),p_approval:sha(66)}
 for(const type of ['secret','legacy'])for(const outcome of [true,false,null,'true']){
   let writes=0
   const send=async(url,opts)=>{
     assert.equal(opts.redirect,'error')
     if(url.includes('/api-keys?')){
       assert.equal(opts.headers.Authorization,'Bearer management-fixture')
       return {ok:true,json:async()=>[{type,api_key:'test-only',name:'service_role'}]}
     }
     writes++
     assert.equal(url,'https://rvbspcjvebgwqzssayts.supabase.co/rest/v1/rpc/activate_authorized_premier_successor')
     assert.equal(opts.headers.Authorization,type==='secret'?undefined:'Bearer test-only')
     assert.deepEqual(JSON.parse(opts.body),request)
     return {ok:true,json:async()=>outcome}
   }
   if(outcome===true)await activate(request,credentials,send)
   else await assert.rejects(activate(request,credentials,send))
   assert.equal(writes,1)
 }
})
