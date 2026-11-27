#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

ROOT="${UNIFIED7_REPO_DIR:-$HOME/work/unified7}"
cd "$ROOT"

echo "UNIFIED7 Termux helper"
echo "Repository: $ROOT"
echo "Branch: $(git branch --show-current)"
echo "Working tree:"
git status --short

if [[ -n "$(git status --porcelain)" ]]; then
  echo "STOP: working tree is not clean. Review changes before running checks." >&2
  exit 2
fi

for cmd in node npm git; do
  command -v "$cmd" >/dev/null 2>&1 || {
    echo "Missing command: $cmd. Install with: pkg install nodejs-lts git" >&2
    exit 3
  }
done

echo "Node: $(node --version)"
echo "npm: $(npm --version)"
echo "Running locked install and project checks..."
npm ci
npm run lint
npm test
npm run build
echo "All configured local checks completed successfully."
