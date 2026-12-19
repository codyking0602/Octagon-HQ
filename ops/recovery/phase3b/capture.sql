set local timezone='UTC';
set local datestyle='ISO, YMD';
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='2s';
-- Use one REPEATABLE READ transaction, away from natural ticks.
create temp table classified on commit drop as
with latest as (select max(runid) id from cron.job_run_details group by jobid)
select d.runid, d.status, d.end_time, d.runid in (select id from latest) as newest,
  (d.status='succeeded' and d.start_time<=d.end_time and d.end_time < current_setting('hq.cutoff')::timestamptz
  and d.runid not in (select id from latest)) is true as candidate,
  sha256(convert_to(to_jsonb(d)::text,'UTF8')) h
from cron.job_run_details d;
do $$begin
 if exists(select from classified where end_time is null or status is null or status not in ('failed','succeeded'))
 then raise exception 'Wait for stable completed snapshot'; end if;
end$$;
insert into hq_cron_2759.snapshot(cutoff,high_id,latest,kept,kept_hash,failures)
select current_setting('hq.cutoff')::timestamptz,max(runid),array_agg(runid order by runid) filter(where newest),
 count(*) filter(where not candidate),sha256(string_agg(h,''::bytea order by runid) filter(where not candidate)),
 count(*) filter(where status='failed') from classified;
with numbered as (
 select runid,h,((row_number() over(order by runid)-1)/50)::integer part
 from classified where candidate
), packed as (
 select part,array_agg(runid order by runid) ids,string_agg(h,''::bytea order by runid) hashes,
 jsonb_agg(to_jsonb(d) order by runid) payload
 from numbered join cron.job_run_details d using(runid) group by part
)
insert into hq_cron_2759.chunks
select part,ids,hashes,payload,sha256(convert_to(payload::text,'UTF8')) from packed order by part;
