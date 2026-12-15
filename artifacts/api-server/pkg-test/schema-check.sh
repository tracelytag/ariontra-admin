#!/usr/bin/env bash
# Packages Phase 1: proves the two ways of making the pkg_* tables give the SAME database.
#   A = tables made by the server at start (ensurePkgTables, CREATE TABLE IF NOT EXISTS)
#   B = tables made by `db push` from lib/db/src/schema/pkg.ts
# Usage: schema-check.sh <DATABASE_URL A> <DATABASE_URL B>   (both test databases)
# Prints "same" and exits 0, or prints the difference and exits 1.
set -euo pipefail
A="$1"; B="$2"
for u in "$A" "$B"; do
  case "$u" in *test*) ;; *) echo "Refusing: $u is not a test database"; exit 2;; esac
done
dump() {
  psql "$1" -At -c "
    select 'col '||table_name||'.'||column_name||' '||data_type||' '||coalesce(numeric_precision::text,'')||','||coalesce(numeric_scale::text,'')||' null='||is_nullable||' def='||coalesce(column_default,'')
      from information_schema.columns where table_schema='public' and table_name like 'pkg\_%'
    union all
    select 'con '||conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid)
      from pg_constraint where conrelid::regclass::text like 'pkg\_%'
    union all
    select 'idx '||tablename||' '||indexname||' '||indexdef
      from pg_indexes where schemaname='public' and tablename like 'pkg\_%'
    order by 1"
}
dump "$A" > /tmp/pkg-schema-a.txt
dump "$B" > /tmp/pkg-schema-b.txt
echo "A: $(grep -c '^col' /tmp/pkg-schema-a.txt) columns, $(grep -c '^con' /tmp/pkg-schema-a.txt) constraints, $(grep -c '^idx' /tmp/pkg-schema-a.txt) indexes"
echo "B: $(grep -c '^col' /tmp/pkg-schema-b.txt) columns, $(grep -c '^con' /tmp/pkg-schema-b.txt) constraints, $(grep -c '^idx' /tmp/pkg-schema-b.txt) indexes"
if diff /tmp/pkg-schema-a.txt /tmp/pkg-schema-b.txt; then echo "same"; else echo "DIFFERENT"; exit 1; fi
