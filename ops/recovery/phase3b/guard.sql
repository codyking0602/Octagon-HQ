-- Explicitly set hq.approved_root and hq.first_part locally, following approval.
set local statement_timeout='15s';
do $$begin
 if not pg_try_advisory_xact_lock(2759,3) or current_setting('hq.first_part')::integer<0
 or (select root from pg_temp.recovery_root) is distinct from current_setting('hq.approved_root')
 then raise exception 'Invalid receipt or concurrent maintenance'; end if;
end$$;
create temp table batch on commit drop as
select * from pg_temp.recovery_rows where part between current_setting('hq.first_part')::integer
 and current_setting('hq.first_part')::integer+9;
alter table pg_temp.batch add primary key(id);
do $$begin
 if (select count(*) from pg_temp.batch) not between 1 and 500
 or exists(select from hq_cron_2759.chunks c where part in(select part from pg_temp.batch)
 and digest<>sha256(convert_to(payload::text,'UTF8')))
 or exists(select from pg_temp.batch b cross join hq_cron_2759.snapshot s
 where (b.original).runid is distinct from b.id or (b.original).status is distinct from 'succeeded'
 or ((b.original).start_time<=(b.original).end_time and (b.original).end_time<s.cutoff
 and s.cutoff<=now()-interval '720 hours') is not true or b.id=any(s.latest)
 or b.h is distinct from sha256(convert_to(to_jsonb(b.original)::text,'UTF8')))
 then raise exception 'Batch rejected'; end if;
end$$;
