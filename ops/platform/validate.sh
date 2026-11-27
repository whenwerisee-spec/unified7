#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$1"; }

command -v docker >/dev/null 2>&1 || fail "Docker CLI is not installed."
docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 plugin is unavailable."
pass "Docker Compose v2 is available."

[[ -f .env ]] || fail "Missing ops/platform/.env. Copy .env.example and generate unique secrets locally."
[[ ! -L .env ]] || fail ".env must not be a symbolic link."

# Do not source .env: it is untrusted shell input. Inspect required keys without printing values.
required=(AP_POSTGRES_DATABASE AP_POSTGRES_USERNAME AP_POSTGRES_PASSWORD AP_ENCRYPTION_KEY AP_JWT_SECRET AP_WORKER_TOKEN)
for key in "${required[@]}"; do
  if ! grep -Eq "^[[:space:]]*${key}=" .env; then
    fail "Required setting is missing: ${key}"
  fi
  value="$(sed -n "s/^[[:space:]]*${key}=//p" .env | tail -n 1)"
  [[ -n "$value" ]] || fail "Required setting is empty: ${key}"
  case "$value" in
    *GENERATED_BY_INSTALL_SCRIPT*|CHANGE_ME|changeme|placeholder)
      fail "Placeholder value remains for ${key}"
      ;;
  esac
done
unset value
pass "Required environment keys are present and non-placeholder."

# Compose may interpolate secrets; discard all output to avoid accidental disclosure.
docker compose --env-file .env -f compose.yaml config --quiet >/dev/null 2>&1 \
  || fail "Compose configuration is invalid. Run docker compose config locally to inspect the error without sharing secrets."
pass "Compose configuration validates."

if command -v stat >/dev/null 2>&1; then
  mode="$(stat -c '%a' .env 2>/dev/null || stat -f '%Lp' .env 2>/dev/null || true)"
  if [[ -n "$mode" ]]; then
    # Reject any group/other permission bits.
    (( (8#$mode & 077) == 0 )) || fail ".env permissions are too broad; run chmod 600 .env"
  fi
fi
pass "Local environment file permission check passed."
printf '\nConfiguration validated. This script does not pull images, start containers, or connect to production.\n'
