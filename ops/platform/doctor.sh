#!/usr/bin/env sh
# Read-only diagnostics for the isolated Activepieces lab.
# Does not pull images, start/stop containers, change credentials, or touch UNIFIED7 production data.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$ROOT"

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$1"; }

command -v docker >/dev/null 2>&1 || fail "Docker CLI is not installed."
docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 is unavailable."
docker info >/dev/null 2>&1 || fail "Docker daemon is unavailable or permission denied."
[ -f .env ] || fail "Missing ops/platform/.env. Review install.sh before running it."
[ -r .env ] || fail ".env is not readable by the current user."

# Do not print or source the environment file: it contains credentials.
for key in AP_POSTGRES_DATABASE AP_POSTGRES_USERNAME AP_POSTGRES_PASSWORD AP_ENCRYPTION_KEY AP_JWT_SECRET AP_WORKER_TOKEN; do
  value=$(grep -F "${key}=" .env | cut -d= -f2- || true)
  [ -n "$value" ] && [ "$value" != GENERATED_BY_INSTALL_SCRIPT ] || fail "Missing or placeholder setting: $key"
done
pass "Required local settings exist (values withheld)."

docker compose --env-file .env -f compose.yaml config --quiet || fail "Compose configuration validation failed."
pass "Compose configuration validates."

# Inspect only container state/health. Never dump container config, environment or logs.
for service in activepieces activepieces-worker postgres redis; do
  container_id=$(docker compose --env-file .env -f compose.yaml ps -q "$service")
  [ -n "$container_id" ] || fail "$service: container not created."
  inspection=$(docker inspect --format '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$container_id") || fail "$service: inspection failed."
  state=${inspection%%|*}
  health=${inspection#*|}
  [ "$state" = running ] || fail "$service: state is $state."
  case "$service" in
    activepieces|postgres|redis)
      [ "$health" = healthy ] || fail "$service: health is $health."
      ;;
  esac
  pass "$service: running${health:+ (health: $health)}."
done

if command -v curl >/dev/null 2>&1; then
  curl --silent --show-error --fail --max-time 5 http://127.0.0.1:8080/api/v1/health >/dev/null || fail "Local Activepieces health endpoint failed."
  pass "Local Activepieces health endpoint responds."
else
  printf 'WARN: curl is unavailable; skipped HTTP health probe.\n'
fi

printf '\nDiagnostics complete. No containers or credentials were changed.\n'
