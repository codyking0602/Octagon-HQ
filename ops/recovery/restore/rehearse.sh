#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$PWD/ops/recovery/restore"
work=$(mktemp -d)
trap 'docker rm -f hq-proof >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
cd "$work"
mkdir new previous restored
seal(){ node "$root/seal.mjs" "$@"; }
extract(){
 seal open "$1" "$2.tar"
 tar -xf "$2.tar" -C "$2"
}
if [[ ${1:-} == test ]]; then
 export SUPABASE_ACCESS_TOKEN="$(openssl rand -hex 32)"
 echo fixture > new/fixture
 tar -cf test.tar -C new .
 seal seal test.tar test.enc
 extract test.enc restored
 cmp restored/fixture new/fixture
 printf bad >>test.enc
 if seal open test.enc rejected 2>/dev/null; then exit 1; fi
 test ! -e rejected
 exit
fi
[[ $GITHUB_REPOSITORY == codyking0602/Octagon-HQ && $GITHUB_REF == refs/heads/main && $SUPABASE_PROJECT_ID == rvbspcjvebgwqzssayts ]]
if [[ -f "$RUNNER_TEMP/prior/hq.enc" ]]; then
 extract "$RUNNER_TEMP/prior/hq.enc" previous
else
 [[ $SEED == yes ]]
fi
docker pull postgres:17 >/dev/null
docker run --network none --name hq-proof -d -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
localdb(){ docker exec -i hq-proof psql -XqAt -U postgres -v ON_ERROR_STOP=1 "$@"; }
for i in {1..60}; do
 if docker exec hq-proof pg_isready -U postgres -h 127.0.0.1 >/dev/null; then break; fi
 sleep 1
done
# Do not emit dump, data, object names, connection details or provider error bodies.
echo "Exporting a consistent PG17 snapshot"
curl -fsS --max-time 15 --proto '=https' https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt -o ca.crt
export PGHOST=aws-0-us-east-2.pooler.supabase.com PGPORT=5432 PGUSER="postgres.$SUPABASE_PROJECT_ID" PGDATABASE=postgres
export PGSSLMODE=verify-full PGSSLROOTCERT=/ca.crt PGCONNECT_TIMEOUT=10 PGAPPNAME=hq-recovery
remote(){ docker run --rm -i -v "$work/ca.crt:/ca.crt:ro" -e PGHOST -e PGPORT -e PGUSER -e PGDATABASE -e PGSSLMODE -e PGSSLROOTCERT -e PGCONNECT_TIMEOUT -e PGAPPNAME -e PGPASSWORD postgres:17 "$@"; }
sql(){ remote psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
coproc LIVE { sql 2>snapshot.err; }
infd=${LIVE[1]}
outfd=${LIVE[0]}
echo "begin isolation level repeatable read read only; select pg_export_snapshot();" >&"$infd"
read -rt 45 snap <&"$outfd"
[[ $snap =~ ^[A-Fa-f0-9-]+$ ]]
remote pg_dump -Fc --snapshot="$snap" --lock-wait-timeout=4s -n auth -n public -n private -n storage -n supabase_migrations -n hq_cron_2759 >new/hq.dump 2>export.err || { grep -Eo 'permission denied for [a-z ]+|invalid snapshot identifier|unrecognized configuration parameter|timeout expired' export.err || true; exit 1; }
inside(){ { echo "begin isolation level repeatable read read only; set transaction snapshot '$snap';"; cat; } | sql 2>control.err; }
echo "Comparing authoritative records"
inside < "$root/control.sql" >new/control
inside < "$root/objects.sql" >new/objects.json
inside >new/settings.json <<'SQL'
select json_build_object('jobs',(select json_agg(j) from cron.job j),
 'extensions',(select json_agg(e) from pg_extension e),
 'vault',(select json_agg(json_build_object('name',name,'id',id,'description',description,'secret',decrypted_secret)) from vault.decrypted_secrets),
 'roles',(select json_agg(r) from pg_roles r),
 'membership',(select json_agg(m) from pg_auth_members m),
 'publications',(select json_agg(p) from pg_publication_tables p));
SQL
echo 'rollback; \q' >&"$infd"
echo "$GITHUB_SHA" >new/source
node --input-type=module <<'JS'
import {writeFileSync} from 'node:fs';
for(const part of ['config/auth','functions','secrets']){
 const r=await fetch('https://api.supabase.com/v1/projects/rvbspcjvebgwqzssayts/'+part,
   {headers:{Authorization:'Bearer '+process.env.SUPABASE_ACCESS_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok) throw Error('Configuration inventory '+part+' HTTP '+r.status);
 writeFileSync('new/'+part.replace('/','-')+'.json',JSON.stringify(await r.json()));
}
JS
echo "Rehearsing database recovery without networking"
localdb <<'SQL'
-- Only the empty, network-disabled proof container has this bootstrap schema.
drop schema public;
create role anon;
create role authenticated;
create role service_role bypassrls;
create role supabase_admin;
create role supabase_auth_admin;
create role supabase_storage_admin;
create role authenticator;
create schema extensions;
create extension pgcrypto schema extensions;
create extension "uuid-ossp" schema extensions;
SQL
restore(){
 docker exec -i hq-proof pg_restore --no-owner --no-acl --no-publications --no-subscriptions --exit-on-error -U postgres -d postgres <"$1" 2>restore.err || {
 grep -Eo 'ERROR:  (role|schema|extension|function|relation|type|operator|collation) "[a-zA-Z0-9_.-]+" (does not exist|already exists)|ERROR:  [a-zA-Z ]{1,45}' restore.err | head -3 || true
 exit 1
 }
 localdb <"$root/control.sql" >check 2>check.err
 cmp -s check "$2" || { echo "Control mismatch at row $(paste check "$2" | awk -F '\t' '!found && $1!=$2{print NR;found=1}')"; exit 1; }
}
restore new/hq.dump new/control
echo "Checking Storage against restored inventory"
node "$root/media.mjs" sync
sql <"$root/objects.sql" >current 2>current.err
cmp -s current new/objects.json
tar -cf archive.tar -C new .
seal seal archive.tar "$RUNNER_TEMP/hq.enc"
extract "$RUNNER_TEMP/hq.enc" restored
diff -qr new restored >/dev/null
node "$root/media.mjs" verify
localdb <<'SQL'
do $$
begin
 assert not exists(select 1 from (select unnest(array[front_path,back_path]) path from public.crowns_cards union select unnest(array[front_path,back_path]) from public.crowns_variants) f where path is not null and not exists(select from storage.objects where bucket_id='crowns-card-assets' and name=f.path));
 assert exists(select from auth.users);
 assert exists(select from private.profile_pin_credentials);
 assert exists(select from public.profile_event_picks);
 assert exists(select from private.daily_challenge_attempts);
end $$;
select 'accounts',count(*) from auth.users;
select 'picks',count(*) from public.profile_event_picks;
select 'ownership',count(*) from public.crowns_collection_ownership;
select 'attempts',count(*) from private.daily_challenge_attempts;
select 'policies',count(*) from pg_policies where schemaname in ('public','private','auth','storage');
select 'missing faces',count(*) from (select unnest(array[front_path,back_path]) path from public.crowns_cards union select unnest(array[front_path,back_path]) from public.crowns_variants) f where path is not null and not exists(select from storage.objects where bucket_id='crowns-card-assets' and name=f.path);
SQL
test "$(localdb -c "select count(*) from auth.users")" -gt 0
echo "Rehearsal passed. Control lines $(wc -l < check)"
