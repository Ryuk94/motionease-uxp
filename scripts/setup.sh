#!/usr/bin/env bash
# Prepares the repo so tests + builds can run. Safe to re-run; used by the
# Claude Code SessionStart hook and handy for fresh clones.
set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

install_dir() {
  local dir="$1"
  echo "→ Installing dependencies in $dir"
  if [ -f "$root/$dir/package-lock.json" ]; then
    (cd "$root/$dir" && npm ci --no-audit --no-fund) \
      || (cd "$root/$dir" && npm install --no-audit --no-fund)
  else
    (cd "$root/$dir" && npm install --no-audit --no-fund)
  fi
}

install_dir plugin
install_dir local-server

echo "✓ Setup complete. Run tests with:"
echo "    (cd plugin && npm test)"
echo "    (cd local-server && npm test)"
