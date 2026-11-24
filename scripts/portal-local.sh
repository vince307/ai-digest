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
  # `next build` copies the repo .env (engine secrets, real SMTP) into the standalone tree and the server would load it;
  # the image never has it, so neither does a local portal: every name it needs comes from the process environment.
  rm -f .next/standalone/.env
  rm -rf .next/standalone/.next/static .next/standalone/public
  mkdir -p .next/standalone/.next
  cp -R .next/static .next/standalone/.next/static
  [[ -d public ]] && cp -R public .next/standalone/public
  return 0
}

# A local portal must never spend the maintainer's Claude subscription (item chat): the token and the API key are
# unset and CLAUDE_CONFIG_DIR is a fresh empty directory (removed on exit), so the owner's own login is not read.
# Chat then answers "disabled" unless the E2E scripted query is accepted (AI_DIGEST_CHAT_FAKE and AI_DIGEST_E2E_DIR).
claude_config="$(mktemp -d)" || { echo "portal-local: cannot create a temporary directory" >&2; exit 2; }
trap 'rm -rf "$claude_config"' EXIT

if [[ "$mode" == serve ]]; then
  prepare
  (cd .next/standalone && exec env -u CLAUDE_CODE_OAUTH_TOKEN -u ANTHROPIC_API_KEY -u YOUTUBE_API_KEY CLAUDE_CONFIG_DIR="$claude_config" \
    PORT="$port" HOSTNAME=127.0.0.1 NEXT_TELEMETRY_DISABLED=1 node server.js) &
  pid=$!
  # Not `exec`: the shell stays to remove the directory; a stop signal stops the server first.
  trap 'kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null; rm -rf "$claude_config"' EXIT
  trap 'exit 143' TERM INT
  wait "$pid"
  exit $?
fi

base="http://127.0.0.1:$port"
fail() { echo "FAIL: $*"; exit 1; }
# Bash's own /dev/tcp probe, not lsof: the CI runner container has no lsof, and a missing tool must not read as
# "port free" (the smoke would then start a second server and check whatever already answers there).
if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
  # A portal already serving on the port (the autonomous-run baseline starts `serve` first) is checked, never
  # restarted or stopped; anything else on the port is refused.
  [[ "$(curl -fsS "$base/api/health" 2>/dev/null)" == ok ]] || { echo "portal-local: port $port is already in use" >&2; exit 1; }
  echo "portal-local: reusing the portal already serving on $port"
  reused=1
else
  reused=0
  prepare
  # A temporary engine root and the loopback public URL are the session config (`readSessionConfig`): the proxy's
  # `hasSession` then opens `<root>/data/portal/portal.db` for any session cookie. No mail variable is given, so
  # readiness stays 503 `ready=no` (the login config is not valid here). Test values only; removed on exit.
  smoke_root="$(mktemp -d)" || { echo "portal-local: cannot create a temporary directory" >&2; exit 2; }
  trap 'rm -rf "$claude_config" "$smoke_root"' EXIT
  # One valid session, made before the server starts (no concurrent writer); the token is kept in a variable and is
  # never printed.
  cat >"$smoke_root/mk-session.ts" <<TS
import { consumeLoginToken, issueLoginToken, openPortalDb } from "$PWD/src/core/db/portal-auth";
const db = openPortalDb({ AI_DIGEST_ROOT: process.argv[2] });
const session = consumeLoginToken(db, issueLoginToken(db, new Date()), new Date());
db.close();
if (!session) process.exit(1);
process.stdout.write(session);
TS
  session_token="$(node_modules/.bin/tsx "$smoke_root/mk-session.ts" "$smoke_root")" || fail "cannot make a test session"
  (cd .next/standalone && exec env -u SMTP_HOST -u SMTP_PORT -u SMTP_USER -u SMTP_PASS -u MAIL_FROM -u MAIL_TO \
    -u PORTAL_LOGIN_EMAIL -u CLAUDE_CODE_OAUTH_TOKEN -u ANTHROPIC_API_KEY -u YOUTUBE_API_KEY AI_DIGEST_ROOT="$smoke_root" \
    PORTAL_PUBLIC_URL="http://127.0.0.1:$port/" CLAUDE_CONFIG_DIR="$claude_config" PORT="$port" HOSTNAME=127.0.0.1 NEXT_TELEMETRY_DISABLED=1 node server.js) >/dev/null 2>&1 &
  pid=$!
  trap 'kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null; rm -rf "$claude_config" "$smoke_root"' EXIT
fi

up=0
for _ in $(seq 1 60); do
  if [[ "$(curl -fsS "$base/api/health" 2>/dev/null)" == ok ]]; then up=1; break; fi
  sleep 0.5
done
((up)) || fail "/api/health did not answer ok within 30 s"
echo "PASS: /api/health ok"

# Readiness is public on loopback and never prerendered: the smoke server has no config, so it is 503 `ready=no`.
ready="$(curl -sS -w '\n%{http_code}' "$base/api/health/ready")" || fail "GET /api/health/ready failed"
if ((reused)); then
  [[ "${ready%%$'\n'*}" == ready=yes || "${ready%%$'\n'*}" == ready=no ]] || fail "/api/health/ready first line is neither ready=yes nor ready=no"
else
  [[ "${ready%%$'\n'*}" == ready=no && "${ready##*$'\n'}" == 503 ]] || fail "/api/health/ready is not 503 ready=no: ${ready%%$'\n'*}"
fi
echo "PASS: /api/health/ready answers"

# Without a session `/` is the static landing (rewrite, one URL for two audiences: private, no-store), and
# every other page is redirected to /login (no -L: the redirect itself is the assertion).
needle='<a class="login" href="/login"><span>Zaloguj</span>'
landing_h1='<h1>Mniej szumu.<'
# The served value is Next's own `private, no-cache, no-store, max-age=0, must-revalidate` (the prerender's header wins
# over the proxy's `private, no-store`), so the rule is on the tokens: `private` and `no-store` present, no `public`,
# no `s-maxage`, and any `max-age` is 0. A shared cache may then never keep the landing.
exact_private() { # <header block>: first Cache-Control line, name case-insensitive
  local value token
  value="$(printf '%s' "$1" | tr -d '\r' | grep -i '^cache-control:' | head -1)"
  value="$(printf '%s' "${value#*:}" | tr '[:upper:]' '[:lower:]' | tr -d ' ')"
  [[ -n "$value" ]] || return 1
  local private=0 nostore=0
  local IFS=,
  for token in $value; do
    case "$token" in
      private) private=1 ;;
      no-store) nostore=1 ;;
      public | s-maxage=*) return 1 ;;
      max-age=0) ;;
      max-age=*) return 1 ;;
    esac
  done
  ((private && nostore))
}
landing_head="$(curl -sS -D - -o "$claude_config/landing.html" -w '%{http_code}' "$base/")" || fail "GET / failed"
[[ "${landing_head##*$'\n'}" == 200 ]] || fail "GET / is not 200: ${landing_head##*$'\n'}"
[[ "$(<"$claude_config/landing.html")" == *"$needle"* ]] || fail "GET / does not render the login link $needle"
[[ "$(<"$claude_config/landing.html")" == *"$landing_h1"* ]] || fail "GET / does not render $landing_h1"
exact_private "$landing_head" || fail "GET / Cache-Control is not private, no-store (and no public, s-maxage or max-age above 0): $(printf '%s' "$landing_head" | tr -d '\r' | grep -i '^cache-control:' | head -1)"
head_head="$(curl -sS -I "$base/")" || fail "HEAD / failed"
exact_private "$head_head" || fail "HEAD / Cache-Control is not private, no-store"
echo "PASS: / renders the landing"

if ((reused)); then
  echo "SKIP: session branch (portal not started by this smoke)"
else
  # The bogus cookie goes through the proxy's hasSession (portal.db under the temp root) and still gets the landing.
  # That hasSession really reads the store is proven by the valid session below; portal.db already exists here (the
  # session was made before the server started), so its presence proves nothing and is not asserted.
  bogus="$(curl -sS -H 'Cookie: ai_digest_session=bogus' -w '\n%{http_code}' "$base/")" || fail "GET / with a bogus session failed"
  [[ "${bogus##*$'\n'}" == 200 && "$bogus" == *"$needle"* ]] || fail "a bogus session did not get the landing"
  echo "PASS: a bogus session gets the landing"
  valid="$(curl -sS -H "Cookie: ai_digest_session=$session_token" -w '\n%{http_code}' "$base/")" || fail "GET / with a valid session failed"
  [[ "${valid##*$'\n'}" == 200 ]] || fail "GET / with a valid session is not 200: ${valid##*$'\n'}"
  [[ "$valid" != *"$needle"* && "$valid" != *"$landing_h1"* ]] || fail "a valid session still got the landing"
  [[ "$valid" == *">Przegląd<"* ]] || fail "a valid session does not render the dashboard heading >Przegląd<"
  echo "PASS: a valid session skips the landing"
fi

location="$(curl -sS -o /dev/null -w '%{http_code} %header{location}' "$base/items")" || fail "GET /items failed"
[[ "$location" == "307 /login?next=%2Fitems" ]] || fail "GET /items is not a 307 to /login?next=%2Fitems: $location"
echo "PASS: /items redirects to /login"

page="$(curl -fsS "$base/login")" || fail "GET /login is not 200"
[[ "$page" == *">Wróć do czytelni<"* ]] || fail "GET /login does not render >Wróć do czytelni<"
echo "PASS: /login renders Wróć do czytelni"

css="$(printf '%s' "$page" | grep -o '/_next/static/[^"]*\.css' | head -1)"
[[ -n "$css" ]] || fail "no stylesheet link in /login"
if ((reused)); then
  # A stale server (an older build) would pass the checks above: its stylesheet is not in this build.
  [[ -f ".next/${css#/_next/}" ]] || { echo "portal-local: port $port serves another build" >&2; exit 1; }
fi
curl -fsS -o /dev/null "$base$css" || fail "static asset $css is not 200"
echo "PASS: static asset 200"
# The stylesheet names its self-hosted fonts; one of them must be served (a missing file is a silent fallback font).
font="$(curl -fsS "$base$css" | grep -o '/fonts/[^")]*\.woff2' | head -1)"
[[ -n "$font" ]] || fail "no /fonts/*.woff2 url in $css"
curl -fsS -o /dev/null "$base$font" || fail "font $font is not 200"
echo "PASS: font 200"
echo "portal-local: ok"
