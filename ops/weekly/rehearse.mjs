import {select,requireOK,demand,sha} from './engine.mjs'
// Isolated, public-bank fixture. It can never supply approval or write a packet.
export function rehearse(source,rows){
 const game='average_fan', league='ufc'
 const available=rows.filter(r=>r.league===league&&r.game===game&&!r.retired&&!r.dynamic)
 const fixtures=available.map(r=>({...r,eligible:true,c:{family:sha(r.id),answer:sha(['answer',r.id]),
   subject:sha(['subject',r.id]),category:sha(r.group)}}))
 const {chosen}=select(fixtures,league,game,'2027-01-10','public-ci-only')
 requireOK(chosen?.length===9)
 const groups=Object.fromEntries(Object.keys(demand[game]).map(g=>[g,chosen.filter(r=>r.group===g).map(r=>
   ({id:r.id,factKey:r.c.family,sourceRef:'fixture only',certification:'approved'}))]))
 const out=source.buildPremierWeeklyOfflineBoard({league,game,groups},league,'2027-01-04','ufc-weekly-premier-v1',0)
 const result=JSON.stringify(out.publicSetup)
 requireOK(!chosen.some(r=>result.includes(r.id))&&out.privateSetupEvidence.source_question_ids.length===8&&
   out.privateSetupEvidence.source_final_question_id===chosen.at(-1).id)
}
