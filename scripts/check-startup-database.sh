#!/usr/bin/env bash
set -euo pipefail

root=$1
db_dir=$2
expected=$(sed -n 's/^export const CURRENT_SCHEMA_VERSION = \([0-9][0-9]*\);$/\1/p' "$root/src/domain/shared/schema-version.ts")
[[ -n $expected ]]

for (( attempt = 0; attempt < 45; attempt++ )); do
  if [[ -d $db_dir ]]; then
    db=$(find "$db_dir" -type f -name 'mitsumori-desk.db' -print -quit)
    if [[ -n $db ]] &&
      version=$(sqlite3 -readonly -cmd '.timeout 1000' "$db" 'SELECT MAX(version) FROM _sqlx_migrations WHERE success = 1;' 2>/dev/null) &&
      [[ $version == "$expected" ]]; then
      [[ $(sqlite3 -readonly "$db" 'PRAGMA quick_check;') == ok ]]
      echo "SQLite initialized and passed quick_check (schema version $version)"
      exit 0
    fi
  fi
  sleep 1
done

echo "Application did not initialize SQLite schema version $expected: $db_dir" >&2
exit 1
