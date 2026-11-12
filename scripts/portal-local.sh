#!/usr/bin/env bash
# Local serve and smoke of the portal's standalone build (F-01 phase 2).
#   scripts/portal-local.sh serve <port>   run .next/standalone/server.js in the foreground (after `pnpm build`)
#   scripts/portal-local.sh smoke <port>   start it in the background, check it, always stop it (a healthy portal already on the port is checked and left running)
# Ports 3000 and 4321 are the maintainer's and are refused.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2

usage() { echo "usage: portal-local.sh serve|smoke <port 1024-65535, not 3000 or 4321>" >&2; exit 2; }

mode="${1:-}"
port="${2:-}"
[[ $# -eq 2 ]] || usage
[[ "$mode" == serve || "$mode" == smoke ]] || usage
[[ "$port" =~ ^[0-9]+$ ]] || usage
((port >= 1024 && port <= 65535)) || usage
[[ "$port" != 3000 && "$port" != 4321 ]] || { echo "portal-local: port $port is protected" >&2; exit 2; }
[[ -f .next/standalone/server.js ]] || { echo "portal-local: no build output; run pnpm build" >&2; exit 2; }

prepare() {
  rm -rf .next/standalone/.next/static .next/standalone/public
  mkdir -p .next/standalone/.next
  cp -R .next/static .next/standalone/.next/static
  [[ -d public ]] && cp -R public .next/standalone/public
  return 0
}

if [[ "$mode" == serve ]]; then
  prepare
  cd .next/standalone && PORT="$port" HOSTNAME=127.0.0.1 NEXT_TELEMETRY_DISABLED=1 exec node server.js
fi

base="http://127.0.0.1:$port"
if lsof -ti ":$port" >/dev/null 2>&1; then
  # A portal already serving on the port (the autonomous-run baseline starts `serve` first) is checked, never
  # restarted or stopped; anything else on the port is refused.
  [[ "$(curl -fsS "$base/api/health" 2>/dev/null)" == ok ]] || { echo "portal-local: port $port is already in use" >&2; exit 1; }
  echo "portal-local: reusing the portal already serving on $port"
else
  prepare
  (cd .next/standalone && PORT="$port" HOSTNAME=127.0.0.1 NEXT_TELEMETRY_DISABLED=1 exec node server.js) >/dev/null 2>&1 &
  pid=$!
  trap 'kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null' EXIT
fi

fail() { echo "FAIL: $*"; exit 1; }
up=0
for _ in $(seq 1 60); do
  if [[ "$(curl -fsS "$base/api/health" 2>/dev/null)" == ok ]]; then up=1; break; fi
  sleep 0.5
done
((up)) || fail "/api/health did not answer ok within 30 s"
echo "PASS: /api/health ok"

page="$(curl -fsS "$base/")" || fail "GET / is not 200"
[[ "$page" == *">AI Digest<"* ]] || fail "GET / does not render >AI Digest<"
echo "PASS: / renders AI Digest"

css="$(printf '%s' "$page" | grep -o '/_next/static/[^"]*\.css' | head -1)"
[[ -n "$css" ]] || fail "no stylesheet link in /"
curl -fsS -o /dev/null "$base$css" || fail "static asset $css is not 200"
echo "PASS: static asset 200"
echo "portal-local: ok"
