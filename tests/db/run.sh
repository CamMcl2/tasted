#!/usr/bin/env bash
# Runs every migration on an empty Postgres 16, then checks the security rules.
# Uses the usual PGHOST/PGPORT/PGUSER/PGPASSWORD settings; creates and drops "tasted_test".
set -euo pipefail
cd "$(dirname "$0")/../.."
export PGOPTIONS='-c client_min_messages=warning'
P="psql -X -q -v ON_ERROR_STOP=1"
$P -d postgres -c 'DROP DATABASE IF EXISTS tasted_test' -c 'CREATE DATABASE tasted_test'
$P -d tasted_test -f tests/db/00_supabase_stub.sql
for f in migrations/*.sql; do
  grep -q 'requires: pg_cron' "$f" && { echo "skip $f (needs pg_cron)"; continue; }
  $P -d tasted_test -f "$f"
done
$P -d tasted_test -f tests/db/security.sql > /dev/null && echo 'Database rules OK'
$P -d postgres -c 'DROP DATABASE tasted_test'
