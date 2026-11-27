#!/usr/bin/env sh
set -eu

echo "UNIFIED7 host preflight — read-only checks"
echo "This script does not install software, change firewall rules, or modify data."
echo

if [ "$(uname -s)" != "Linux" ]; then
  echo "BLOCKED: Coolify requires a Linux host (or a Linux VM)."
  exit 2
fi

echo "OS:"
if [ -r /etc/os-release ]; then
  sed -n '1,8p' /etc/os-release
else
  uname -a
fi

echo
echo "Architecture: $(uname -m)"
echo "CPU cores: $(getconf _NPROCESSORS_ONLN 2>/dev/null || echo unknown)"
echo "Memory:"
if [ -r /proc/meminfo ]; then
  awk '/MemTotal|MemAvailable/ {print}' /proc/meminfo
else
  echo "unavailable"
fi

echo
echo "Filesystem capacity:"
df -h /
if [ -d /data ]; then
  df -h /data
else
  echo "/data does not exist yet (not creating it)."
fi

echo
echo "Container tooling:"
if command -v docker >/dev/null 2>&1; then
  docker --version
  docker compose version 2>/dev/null || echo "Docker Compose plugin not available"
else
  echo "Docker not installed"
fi

echo
echo "Network tools:"
for tool in curl openssl git; do
  if command -v "$tool" >/dev/null 2>&1; then
    printf '%s: available\n' "$tool"
  else
    printf '%s: missing\n' "$tool"
  fi
done

echo
echo "Preflight complete. Compare capacity with ops/platform/BOOTSTRAP_PLAN.md."
echo "No installation or deployment was performed."
