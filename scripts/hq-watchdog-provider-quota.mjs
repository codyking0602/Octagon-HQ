// Classifies provider usage bytes only, never inferred log/content lengths.
export const REQUIRED_COUNTERS = ["uncached_egress","cached_egress","database_size","storage_size","log_ingestion","edge_invocations"];
const CUMULATIVE = new Set(["uncached_egress","cached_egress","log_ingestion","edge_invocations"]);
const DAY = 86_400_000;
const asTime = v => typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : NaN;
function state(status,detail) { return {status,detail}; }
export function assessProviderQuota(snapshot,{now=new Date()}={}) {
  const time=+now, start=asTime(snapshot?.periodStart), end=asTime(snapshot?.periodEnd), stamp=asTime(snapshot?.capturedAt);
  if(snapshot?.provenance!=="provider-usage" || !Number.isFinite(time+start+end+stamp) ||
      end<=start || stamp<start || time>=end || stamp>time || time-stamp>36*60*60_000) {
    return state("unobservable","No fresh provider quota snapshot for the current period");
  }
  const elapsed=stamp-start;
  const flags=[]; const missing=[];
  for(const key of REQUIRED_COUNTERS) {
    const v=snapshot.counters?.[key];
    if(!Number.isSafeInteger(v?.used) || v.used<0 || !Number.isSafeInteger(v?.limit) || v.limit<=0) {
      missing.push(key); continue;
    }
    const ratio=v.used/v.limit;
    if(ratio>=1) flags.push({key,level:"exceeded",ratio});
    else if(ratio>=.90) flags.push({key,level:"critical",ratio});
    else if(ratio>=.75) flags.push({key,level:"high",ratio});
    else if(ratio>=.50) flags.push({key,level:"warning",ratio});
    if (CUMULATIVE.has(key) && elapsed>=3*DAY && ratio<1) {
      const projected=ratio*(end-start)/elapsed;
      if (projected>=.90 || (key==="uncached_egress" && projected*v.limit>3_000_000_000))
        flags.push({key,level:"forecast",ratio,projected});
    }
  }
  return {
    status:flags.some(f=>["exceeded","critical","high"].includes(f.level))?"incident":flags.length?"warning":missing.length?"unobservable":"healthy",
    detail:flags.length?"Provider counters crossed a usage or forecast threshold":missing.length?"Some provider quota counters are unavailable":"Fresh measured provider counters below thresholds",
    flags,missing,
  };
}
