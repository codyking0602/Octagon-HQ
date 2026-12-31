const HOUR=3600000
export function proof(runs,artifacts,now){
 const [latest]=runs
 const incident=detail=>({status:'incident',detail:detail+'. Inspect Weekly certification → #2877. Run node ops/weekly/run.mjs --work privately. Do not deploy from Cloudy.'})
 if(!latest)return incident('Missing Weekly execution')
 const age=now-Date.parse(latest.created_at)
 if(!Number.isFinite(age)||age<0||age>30*HOUR)return incident('Missing fresh Weekly execution')
 if(latest.status!=='completed')return age<0.5*HOUR?{status:'not-due',detail:'Weekly observation pending, no success yet'}:incident('Weekly observation stalled')
 if(latest.conclusion!=='success')return incident('Weekly execution '+latest.id+' ended '+latest.conclusion)
 if(!artifacts.some(a=>a.name==='weekly-coverage-'+latest.id+'-'+latest.run_attempt&&!a.expired&&a.size_in_bytes>0))
   return incident('Missing receipt for Weekly execution '+latest.id)
 const scheduled=runs.find(r=>r.event==='schedule')
 if((scheduled&&now-Date.parse(scheduled.created_at)>30*HOUR)||(!scheduled&&now-Date.parse(runs.at(-1).created_at)>30*HOUR))
   return incident('Missing scheduled Weekly observation')
 if(scheduled?.status==='completed'&&scheduled.conclusion!=='success')return incident('Last scheduled Weekly execution failed '+scheduled.id)
 return {status:'healthy',detail:'Weekly observation '+latest.id+' verified ('+latest.event+'). Coverage, gaps and Work queue in #2877. Check individual league status before reporting readiness.'}
}
