#!/usr/bin/env sh
# Read-only metadata inventory for UNIFIED7 ledger recovery.
# Does not print file contents or environment-variable values and does not modify files.
set -eu

ROOT=$(pwd)
if [ ! -f "$ROOT/src/db/ledger.ts" ] || [ ! -f "$ROOT/ops/production/RENDER_LIVE_AUDIT_2026-11-27.md" ]; then
  echo "Run this script from the root of a UNIFIED7 checkout." >&2
  exit 1
fi
echo "UNIFIED7 ledger recovery inventory"
echo "timestamp_utc=$(date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null || echo unavailable)"
echo "working_directory=$ROOT"

if command -v mountpoint >/dev/null 2>&1 && mountpoint -q /data; then
  echo "data_mount=mounted"
elif [ -r /proc/mounts ] && awk '$2 == "/data" { found=1 } END { exit !found }' /proc/mounts; then
  echo "data_mount=mounted"
else
  echo "data_mount=not_verified"
fi

show_env_presence() {
  name=$1
  case "$name" in
    NODE_ENV) value=${NODE_ENV:-} ;;
    SOVEREIGN_DB_FILE_PATH) value=${SOVEREIGN_DB_FILE_PATH:-} ;;
    LEDGER_DB_PATH) value=${LEDGER_DB_PATH:-} ;;
    ASSET_SYNC_SNAPSHOT_PATH) value=${ASSET_SYNC_SNAPSHOT_PATH:-} ;;
    SOVEREIGN_ENCRYPTION_KEY) value=${SOVEREIGN_ENCRYPTION_KEY:-} ;;
    SOVEREIGN_DB_ENCRYPTION_KEY) value=${SOVEREIGN_DB_ENCRYPTION_KEY:-} ;;
    ALLOW_EMPTY_LEDGER_BOOTSTRAP) value=${ALLOW_EMPTY_LEDGER_BOOTSTRAP:-} ;;
    RENDER_SERVICE_ID) value=${RENDER_SERVICE_ID:-} ;;
    *) value= ;;
  esac
  if [ -n "$value" ]; then echo "$name=SET"; else echo "$name=UNSET"; fi
  unset value
}

echo
echo "Environment variable presence only (values intentionally hidden):"
for name in NODE_ENV SOVEREIGN_DB_FILE_PATH LEDGER_DB_PATH ASSET_SYNC_SNAPSHOT_PATH SOVEREIGN_ENCRYPTION_KEY SOVEREIGN_DB_ENCRYPTION_KEY ALLOW_EMPTY_LEDGER_BOOTSTRAP RENDER_SERVICE_ID; do
  show_env_presence "$name"
done

hash_file() {
  file=$1
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  else
    echo "unavailable"
  fi
}

inspect_file() {
  label=$1
  file=$2
  if [ -f "$file" ]; then
    printf '\n[%s] PRESENT\n' "$label"
    printf 'path=%s\n' "$file"
    if stat -c 'size_bytes=%s modified_utc=%y mode=%a owner=%U:%G' "$file" 2>/dev/null; then :; else
      echo "metadata=stat_unavailable"
    fi
    printf 'sha256=%s\n' "$(hash_file "$file")"
  else
    printf '\n[%s] MISSING\n' "$label"
    printf 'path=%s\n' "$file"
  fi
}

json_path=${SOVEREIGN_DB_FILE_PATH:-src/db/database.json}
if [ -n "${LEDGER_DB_PATH:-}" ]; then
  sqlite_path=$LEDGER_DB_PATH
elif [ -d /data ]; then
  sqlite_path=/data/ledger.sqlite
else
  sqlite_path=ledger_atomic.sqlite
fi

inspect_file "active JSON ledger candidate" "$json_path"
inspect_file "active transactional SQLite candidate" "$sqlite_path"
inspect_file "legacy interbank vault candidate" "sovereigns_interbank_vault.db"
inspect_file "legacy data ledger candidate" "data_ledger.json"
inspect_file "legacy e-transfer candidate" "etransfers.json"
inspect_file "persistent JSON ledger candidate" "/data/database.json"
inspect_file "persistent SQLite ledger candidate" "/data/ledger.sqlite"

echo
echo "Backup/snapshot filenames under known directories (no contents read):"
for dir in /data ./backups ./backup ./src/db; do
  if [ -d "$dir" ]; then
    find "$dir" -maxdepth 2 -type f \( -name '*.bak' -o -name '*.backup' -o -name '*.snapshot' -o -name '*ledger*' \) -print 2>/dev/null || true
  fi
done

echo
echo "READ-ONLY COMPLETE: no file contents displayed; no files, keys, permissions or databases changed."
