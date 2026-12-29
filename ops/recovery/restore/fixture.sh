#!/usr/bin/env bash
# Reproduce a managed database with an explicit public schema in the archive.
set -euo pipefail
docker run -d --network none --name hq-fixture -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
trap 'docker rm -f hq-fixture >/dev/null' EXIT
for i in {1..60}; do
 if docker exec hq-fixture pg_isready -U postgres -h 127.0.0.1 >/dev/null; then break; fi
 sleep 1
done
docker exec -i hq-fixture psql -U postgres -X -v ON_ERROR_STOP=1 <<'SQL'
create database destination;
drop schema public;
create schema public;
create schema private;
create schema auth;
create schema storage;
create table public.fixture(id int primary key, payload jsonb);
insert into public.fixture values (1,'{"example":true}');
alter table public.fixture enable row level security;
create policy fixture_read on public.fixture for select using(true);
SQL
docker exec hq-fixture pg_dump -U postgres -Fc -n public -n private -n auth -n storage postgres >fixture.dump
docker exec -i hq-fixture psql -U postgres -XqAt -v ON_ERROR_STOP=1 <ops/recovery/restore/control.sql >source.control
docker exec hq-fixture psql -U postgres -d destination -v ON_ERROR_STOP=1 -c 'drop schema public'
docker exec -i hq-fixture pg_restore -U postgres --no-owner --no-acl --exit-on-error -d destination <fixture.dump
docker exec -i hq-fixture psql -U postgres -d destination -XqAt -v ON_ERROR_STOP=1 <ops/recovery/restore/control.sql >destination.control
cmp source.control destination.control
