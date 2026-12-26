set local timezone='UTC';
set local datestyle='ISO, YMD';
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='2s';
-- Session-local helpers. Disconnect after use. Never print payloads.
create temp view recovery_root as
select encode(sha256(convert_to(to_jsonb(s)::text,'UTF8') ||
 (select string_agg(sha256(int4send(part)||array_send(ids)||hashes||digest),''::bytea order by part)
 from hq_cron_2759.chunks)),'hex') root from hq_cron_2759.snapshot s;
create temp view recovery_rows as
select c.part,c.ids[i] id,substring(c.hashes from 32*(i-1)+1 for 32) h,
 jsonb_populate_record(null::cron.job_run_details,c.payload->(i-1)) as original
from hq_cron_2759.chunks c cross join lateral generate_subscripts(c.ids,1) g(i);
