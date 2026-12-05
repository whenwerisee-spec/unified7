#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# -ne 1 ]]; then echo "Usage: AGE_IDENTITY_FILE=/path/to/identity $0 backup.dump.age" >&2; exit 2; fi
archive="$1"
: "${AGE_IDENTITY_FILE:?Set AGE_IDENTITY_FILE to your private age identity file}"
[[ -f "$archive" ]] || { echo "ERROR: backup file missing." >&2; exit 2; }
archive_dir="$(cd -- "$(dirname -- "$archive")" && pwd)"
archive_name="$(basename -- "$archive")"
[[ -f "$archive_dir/$archive_name.sha256" ]] || { echo "ERROR: checksum file missing." >&2; exit 2; }
command -v age >/dev/null || { echo "ERROR: age executable is required." >&2; exit 2; }
command -v pg_restore >/dev/null || { echo "ERROR: pg_restore executable is required." >&2; exit 2; }
cd "$archive_dir"
sha256sum --check "$archive_name.sha256"
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
age -d -i "$AGE_IDENTITY_FILE" -o "$tmp" "$archive_dir/$archive_name"
test -s "$tmp"
pg_restore --list "$tmp" >/dev/null
echo "PASS: checksum valid, decrypt succeeded, archive catalog readable."
echo "NOTE: This verifies archive readability only; it does not restore data or prove application-level integrity."
