-- Canonical table digests cover all authoritative rows, including PIN hashes.
set timezone='UTC';
set datestyle='ISO, MDY';
set extra_float_digits=3;
set bytea_output='hex';
select format('select %L, count(*), md5(string_agg(d,''''
 order by d collate "C")) from (select md5(to_jsonb(t)::text) d from %I.%I t) s;',
 n.nspname||'.'||c.relname,n.nspname,c.relname)
 from pg_class c join pg_namespace n on c.relnamespace=n.oid
 where n.nspname in ('private','public','auth','storage','hq_cron_2759','supabase_migrations')
 and c.relkind='r' order by n.nspname collate "C",c.relname collate "C"
\gexec
select count(*) from pg_policies where schemaname in ('public','private','storage','auth');
select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid
 where not t.tgisinternal and c.relnamespace in ('public'::regnamespace,'private'::regnamespace,'auth'::regnamespace,'storage'::regnamespace);
select count(*) from pg_proc where pronamespace in ('public'::regnamespace,'private'::regnamespace,'auth'::regnamespace,'storage'::regnamespace);
