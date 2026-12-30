#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
export HOME="$tmp/home"
mkdir -p "$HOME" "$tmp/source/scripts"
cp scripts/update.sh "$tmp/source/scripts"
cd "$tmp/source"
git init -q -b main
git config user.name QA
git config user.email qa@example.invalid
mkdir -p packages/database/drizzle/meta
cd packages/database/drizzle
echo 'SELECT 1;' > first.sql
echo 'SELECT 2;' > second.sql
echo '{"entries":[{"tag":"first","when":1},{"tag":"second","when":2}]}' > meta/_journal.json
first=$(sha256sum first.sql | cut -d' ' -f1)
second=$(sha256sum second.sql | cut -d' ' -f1)
cd ../../..
cat >docker-compose.prod.yml <<'YAML'
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: qa
      POSTGRES_USER: qa
      POSTGRES_PASSWORD: ephemeral
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "qa"]
      interval: 2s
      retries: 20
  api:
    build: .
    environment:
      PGPASSWORD: ephemeral
    command: ["node", "server.js", "3001"]
  web:
    build: .
    command: ["node", "server.js", "3000"]
  worker:
    build: .
    command: ["sleep", "infinity"]
YAML
echo 'services: {api: {environment: {OVERLAY: required}}}' >docker-compose.test.yml
cat >Dockerfile <<'DOCKER'
FROM node:22-alpine
RUN apk add --no-cache postgresql-client
COPY server.js /
COPY --chmod=755 migrate /usr/local/bin/pnpm
DOCKER
cat >server.js <<'JS'
require("http").createServer((req,res)=>res.end(JSON.stringify({
  status:"ok",database:{mode:"postgresql",connected:true}
}))).listen(Number(process.argv[2]))
JS
cat >migrate <<EOF2
#!/bin/sh
set -eu
test "\$OVERLAY" = required
test "\$*" = "--filter @rubro/database db:migrate"
psql -h postgres -U qa -d qa -c "INSERT INTO drizzle.__drizzle_migrations VALUES (2,2,'$second')"
EOF2
git add .
git commit -qm base
git clone -q . ../vm
echo next >version
git add version
git commit -qm next
cd ../vm
dc=(docker compose -p "qa$$" -f docker-compose.prod.yml -f docker-compose.test.yml)
trap '"${dc[@]}" down -v; rm -rf "$tmp"' EXIT
"${dc[@]}" up -d --wait postgres
sql() { "${dc[@]}" exec -T postgres psql -U qa -d qa -v ON_ERROR_STOP=1 -c "$1"; }
sql "CREATE SCHEMA drizzle; CREATE TABLE drizzle.__drizzle_migrations(id int primary key,created_at bigint,hash text); INSERT INTO drizzle.__drizzle_migrations VALUES (1,1,'bad')"
if ./scripts/update.sh; then exit 1; fi
test ! -f version
sql "UPDATE drizzle.__drizzle_migrations SET hash='$first'"
./scripts/update.sh --check | grep 'second.sql'
test ! -f version
./scripts/update.sh
test -f version
test -s "$HOME"/backups/rubro/*.dump
./scripts/update.sh --check | grep 'requerida: NO'
