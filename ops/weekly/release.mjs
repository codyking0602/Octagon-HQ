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
 // Pass only validated version and digest. No synthetic service claims or grant changes.
 return `do $weekly$
 begin
   if auth.role() is distinct from 'service_role' then
     raise exception 'Requires authorized private intake';
   end if;
   perform pg_advisory_xact_lock(hashtext('premier-weekly-calendar'),hashtext('${p.version.split('-')[0]}'));
   if not exists(select from private.daily_challenge_schedule_versions where version='${p.version}') then
     perform private.install_sealed_premier_weekly_schedule('${p.version}','${p.digest}');
   end if;
   if not exists(select from private.daily_challenge_schedule_versions s
      join private.premier_weekly_releases r using(version)
      join private.premier_weekly_seals z using(version)
      where s.version='${p.version}' and r.certification_sha256='${p.digest}' and s.starts_on=r.anchor_monday
      and s.anchor_day=r.anchor_monday and r.sport=s.sport and s.game_cycle=array(
        select game_type from private.premier_weekly_boards where version=s.version order by slot))
   then raise exception 'Weekly installation mismatch'; end if;
 end $weekly$;`
}
export function inventoryDigest(rows){
 return sha(rows.filter(r=>r.eligible).map(r=>[r.league,r.game,r.id,r.fingerprint,sha(r.c)]).sort())
}
