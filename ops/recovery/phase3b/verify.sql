-- Run before any cleanup and again before resuming a partial cleanup.
create temp table checked on commit drop as select * from pg_temp.recovery_rows;
alter table pg_temp.checked add primary key(id);
do $proof$
declare
 s hq_cron_2759.snapshot;
begin
 select * into strict s from hq_cron_2759.snapshot;
 if not exists(select from pg_temp.checked) or exists(
   select from hq_cron_2759.chunks where digest<>sha256(convert_to(payload::text,'UTF8')))
 or exists(select from pg_temp.checked a
   left join cron.job_run_details d on d.runid=a.id
   left join hq_cron_2759.journal j using(part)
   where (a.original).runid is distinct from a.id or (a.original).status is distinct from 'succeeded'
    or ((a.original).start_time<=(a.original).end_time and (a.original).end_time<s.cutoff) is not true
    or a.id>s.high_id or a.id=any(s.latest)
    or a.id in (select max(runid) from cron.job_run_details group by jobid)
    or a.h is distinct from sha256(convert_to(to_jsonb(a.original)::text,'UTF8'))
    or (j.part is null and (d.runid is null or d is distinct from a.original))
    or (j.part is not null and d.runid is not null))
 or exists(select from hq_cron_2759.journal j join hq_cron_2759.chunks c using(part)
   where committed_ids<>ids)
 then raise exception 'Archive or live source mismatch'; end if;
 if exists(
   select from cron.job_run_details d where d.runid<=s.high_id and not exists(select from pg_temp.checked a where a.id=d.runid)
   having count(*)<>s.kept or count(*) filter(where status='failed')<>s.failures
   or bool_or(status='succeeded' and start_time<=end_time and end_time<s.cutoff and not(runid=any(s.latest)))
   or sha256(string_agg(sha256(convert_to(to_jsonb(d)::text,'UTF8')),''::bytea order by runid)) is distinct from s.kept_hash)
 then raise exception 'Retained source mismatch'; end if;
end $proof$;
select root,(select count(*) from pg_temp.checked) verified from pg_temp.recovery_root;
