-- Destructive. One transaction per approved range. Adapted from #2763.
do $batch$
declare expected integer; actual integer;
begin
 select count(*) into expected from pg_temp.batch b
 where not exists(select from hq_cron_2759.journal j where j.part=b.part);
 with latest_per_job as materialized (
   select max(runid) runid from cron.job_run_details group by jobid
 ), eligible as (
   select d.runid,b.part from cron.job_run_details d join pg_temp.batch b on d.runid=b.id
   where d.status='succeeded' and d.end_time < now()-interval '720 hours'
     and not exists(select from hq_cron_2759.journal j where j.part=b.part)
     and not exists(select from latest_per_job l where l.runid=d.runid)
     and d is not distinct from b.original
     and b.h=sha256(convert_to(to_jsonb(d)::text,'UTF8'))
   order by d.runid limit 500 for update of d skip locked
 ), removed as (
   delete from cron.job_run_details d using eligible e where d.runid=e.runid returning d.runid,e.part
 ), logged as (
   insert into hq_cron_2759.journal(part,committed_ids)
   select part,array_agg(runid order by runid) from removed group by part returning committed_ids
 )
 select coalesce(sum(cardinality(committed_ids)),0) into actual from logged;
 if actual<>expected then raise exception 'Incomplete batch. Rolling back.'; end if;
end $batch$;
