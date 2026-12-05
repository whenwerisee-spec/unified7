#!/usr/bin/env bash
set -euo pipefail
umask 077
HERE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
if [[ ! -f .env ]]; then echo "ERROR: .env is missing. Copy .env.example and configure it." >&2; exit 2; fi
set -a
source .env
set +a
: "${BACKUP_AGE_RECIPIENT:?Set BACKUP_AGE_RECIPIENT to your age public recipient}"
: "${BACKUP_DIR:=./backups}"
command -v age >/dev/null || { echo "ERROR: age executable is required." >&2; exit 2; }
mkdir -p "$BACKUP_DIR"
BACKUP_DIR="$(cd -- "$BACKUP_DIR" && pwd)"
chmod 700 "$BACKUP_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
plain="$(mktemp)"
enc_tmp="$(mktemp "$BACKUP_DIR/.unified7-$stamp.XXXXXX")"
trap 'rm -f "$plain" "$enc_tmp"' EXIT
docker compose --env-file .env -f compose.yaml exec -T postgres pg_dump -U "${POSTGRES_USER:-unified7_admin}" -d "${POSTGRES_DB:-unified7}" --format=custom > "$plain"
test -s "$plain"
age -r "$BACKUP_AGE_RECIPIENT" -o "$enc_tmp" "$plain"
test -s "$enc_tmp"
out="$BACKUP_DIR/unified7-$stamp.dump.age"
mv "$enc_tmp" "$out"
cd "$BACKUP_DIR"
sha256sum "$(basename "$out")" > "$(basename "$out").sha256"
chmod 600 "$out" "$out.sha256"
echo "Encrypted backup created: $out"
echo "SHA256 sidecar: $out.sha256"
echo "No previous backup was removed. Copy this artifact off-host."
