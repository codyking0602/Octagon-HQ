\set ON_ERROR_STOP on
-- Disposable database only. No managed resources or production credentials.
begin isolation level repeatable read;
create role anon;
create role authenticated;
create role authenticator;
create role service_role bypassrls;
create schema cron;
create table cron.job_run_details(jobid bigint,runid bigint primary key,job_pid integer,database text,username text,command text,status text,return_message text,start_time timestamptz,end_time timestamptz);
insert into cron.job_run_details
select case when i=1 then 9 else i%3 end,i,null,'example','test',repeat('fixture',30),
 case when i%17=0 then 'failed' else 'succeeded' end,null,now()-interval '45 days',now()-interval '44 days'
from generate_series(1,1200) i;
insert into cron.job_run_details values(4,1201,null,null,null,null,'succeeded',null,now(),now());

select set_config('hq.cutoff',(now()-interval '31 days')::text,true);

\ir schema.sql
\ir capture.sql
\ir views.sql
\ir verify.sql
select set_config('hq.approved_root',root,true) from pg_temp.recovery_root;
set local hq.first_part='0';
create temp table baseline as select * from cron.job_run_details;
savepoint rehearsal;
\ir guard.sql
\ir prune.sql

do $$begin
 if (select count(*) from cron.job_run_details)<>701 or (select count(*) from hq_cron_2759.journal)<>10
 or exists(select from baseline where (status='failed' or runid in(1,1198,1199,1200,1201)) and runid not in (select runid from cron.job_run_details))
 then raise exception 'retention failure'; end if;
end$$;
\ir prune.sql
\ir replay.sql
\ir replay.sql

do $$begin
 if exists(select * from baseline except select * from cron.job_run_details) or (select count(*) from cron.job_run_details)<>1201
 then raise exception 'replay failure'; end if;
end$$;
rollback to rehearsal;
do $$begin
 if exists(select from hq_cron_2759.journal) or (select count(*) from cron.job_run_details)<>1201
 then raise exception 'rollback failure'; end if;
end$$;

savepoint reject_changed;
update cron.job_run_details set status='running',end_time=null where runid=2;
\ir guard.sql
do $$begin
 if not exists(select from pg_temp.batch where id=2) then raise exception 'bad fixture'; end if;
end$$;
\set ON_ERROR_STOP off
\ir prune.sql
\set caught :SQLSTATE
\set ON_ERROR_STOP on
rollback to reject_changed;
select 1 / (:'caught' = 'P0001')::int as changed_run_rejected;
savepoint reject_tamper;
update hq_cron_2759.chunks set payload=jsonb_set(payload,'{0,command}','"changed"') where part=0;
\set ON_ERROR_STOP off
\ir guard.sql
\set caught :SQLSTATE
\set ON_ERROR_STOP on
rollback to reject_tamper;
select 1 / (:'caught' = 'P0001')::int as altered_archive_rejected;

rollback;
