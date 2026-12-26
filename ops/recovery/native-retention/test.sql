\set ON_ERROR_STOP on
begin;
create role anon; create role authenticated; create role service_role; create role authenticator;
create schema cron; create schema hq_cron_2759;
create table cron.job(jobid bigint primary key,jobname text unique,username text,schedule text,command text,active boolean default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $mock$
  insert into cron.job(jobid,jobname,username,schedule,command) values(10,job_name,current_user,schedule,command) returning jobid
$mock$;
create table cron.job_run_details(runid bigint primary key,jobid bigint,username text,status text,start_time timestamptz,end_time timestamptz);
create table hq_cron_2759.snapshot(high_id bigint);
insert into hq_cron_2759.snapshot values(151505);
create table hq_cron_2759.chunks(part integer);
create table hq_cron_2759.journal(part integer);
insert into hq_cron_2759.chunks select generate_series(1,1564);
insert into hq_cron_2759.journal select generate_series(1,1564);
insert into cron.job(jobid,jobname,username) values (2,'octagon-hq-pick-monitoring','postgres'),(4,'octagon-hq-football-editorial-publish','postgres'),(9,'unknown-audit-job','postgres');
insert into cron.job_run_details values
(151505,2,'postgres','succeeded',now()-interval '12 days',now()-interval '11 days'),
(151506,2,'postgres','succeeded',now()-interval '9 days',now()-interval '8 days'),
(151507,2,'postgres','failed',now()-interval '100 days',now()-interval '99 days'),
(151508,2,'postgres','failed',now()-interval '100 days',now()-interval '99 days'),
(151509,2,'postgres','succeeded',now()-interval '10 days',now()-interval '9 days'),
(151510,2,'postgres','running',now()-interval '10 days',null),
(151511,2,'postgres','succeeded',now()-interval '6 days',now()-interval '5 days'),
(151512,4,'postgres','succeeded',now()-interval '10 days',now()-interval '9 days'),
(151513,9,'postgres','succeeded',now()-interval '10 days',now()-interval '9 days'),
(151514,9,'postgres','succeeded',now(),now()),
(151515,2,'postgres','succeeded',now(),now()),
(151516,2,'postgres','failed',now()-interval '100 days',now()-interval '99 days'),
(151517,2,'postgres','succeeded',now(),now());
\ir install.sql
insert into hq_cron_2759.retention_dispositions values
(151508,'resolved_failure',now()-interval '95 days','Reviewed incident resolution'),
(151509,'protect',now(),'Protected audit record'),
(151516,'resolved_failure',now()-interval '1 day','Recently resolved incident');
do $$begin
 if (select array_agg(runid order by runid) from hq_cron_2759.retention_candidates(now())) is distinct from array[151506,151508]::bigint[] then raise exception 'Classification failed'; end if;
 if hq_cron_2759.prune_completed_history(true)<>2 then raise exception 'Dry-run count mismatch'; end if;
 if (select count(*) from cron.job_run_details)<>13 then raise exception 'Dry-run mutated data'; end if;
 if has_function_privilege('anon','hq_cron_2759.prune_completed_history(boolean)','EXECUTE') then raise exception 'Public privilege leak'; end if;
end$$;
savepoint rehearsal;
do $$begin
 if hq_cron_2759.prune_completed_history(false)<>2 then raise exception 'Prune mismatch'; end if;
 if (select count(*) from cron.job_run_details)<>11 or exists(select from cron.job_run_details where runid in(151506,151508)) then raise exception 'Protected data mismatch'; end if;
end$$;
rollback to rehearsal;
do $$begin
 if (select count(*) from cron.job_run_details)<>13 then raise exception 'Rollback mismatch'; end if;
end$$;
savepoint activation;
\ir activate.sql
do $fixture$ begin
 if not exists(select from cron.job where jobname='octagon-hq-cron-retention' and username='postgres' and schedule='17 8 * * *' and command='set statement_timeout = ''15s''; set lock_timeout = ''2s''; select hq_cron_2759.prune_completed_history(false);' and active) then raise exception 'Incorrect activation'; end if;
 if (select count(*) from cron.job)<>4 then raise exception 'Existing jobs changed'; end if;
end $fixture$;
rollback to activation;
do $fixture$ begin
 if (select count(*) from cron.job)<>3 then raise exception 'Activation rollback failed'; end if;
end $fixture$;
insert into cron.job_run_details
select i,2,'postgres','succeeded',now()-interval '9 days',now()-interval '8 days' from generate_series(151518,154519) i;
do $fixture$ begin
 if hq_cron_2759.prune_completed_history(true)<>3000 then raise exception 'Bounded batch failed'; end if;
end $fixture$;
rollback;
