#!/usr/bin/env bash
# Smoke checks of the engine image (plan: vps-agent-ops Phase 3). Used by workflow `Image`, ci-local job `image` and by hand;
# the server-side smoke of `ad-deploy-root` keeps the same hardening flags (gated-server-deploy):
#   scripts/image-smoke.sh <image-ref>
# Claude checks (S-04): the SDK-bundled binary version, no global claude, summarise offline (no model call, no token).
# Send check (S-06): send loads (nodemailer, markdown-it) and fails closed with exit 2 and no network; smtp-server (test only) is absent.
# Digest check (S-05): build-digest on a fresh root prints a Polish month header (full ICU in the image).
# Probe checks (F-01, F-03): youtube-transcript loads, yt-dlp starts under the probe hardening flags, probe-transcripts runs offline and through a fake proxy on an internal network.
# Schedule checks (S-07): check-sent on an empty root, notify-failure and check-mail failing closed, summarise under the root wrapper's flags (read-only, tmpfs Claude home).
# Blog libraries (S-09): fast-xml-parser, linkedom and @mozilla/readability import in the image.
# Portal checks (F-01, owner-login-link): the portal runs detached under the server container flags (the set deploy/systemd/ai-digest-run.sh copies) plus a state dir mounted at /srv/ai-digest/data/portal, on an --internal network; a second container fetches /api/health, / (the static landing, also with a bogus session cookie, which makes the proxy open portal.db), /items (307 to /login), /login and a static asset, then the smoke reads portal.db (user_version 1: native binding and traced migrations are in the image), then Docker reports it healthy; the server process is then SIGSTOPped and the health command must kill it (the container exits 137).
# Session config of the portal here: AI_DIGEST_ROOT (the image sets it) plus PORTAL_PUBLIC_URL (`readSessionConfig`), so the proxy's `hasSession` opens portal.db (`openPortalDb`) for the bogus cookie; readiness `config=invalid` is the LOGIN config (SMTP and login address), not the session config.
# Landing needle: `root 200 landing` means the exact header link `<a class="login" href="/login"><span>Zaloguj</span>`, pinned by scripts/landing-needle.test.ts.
# Engine mount checks (run-and-source-status): the portal gets the engine root read-only at /srv/engine with its data/ nested read-write (the two mounts mode_portal adds); the smoke proves, in the image, that `record-run` writes runs.db, that the portal reads the idle engine database through a read-only handle (write refused, file unchanged), that the root is read-only and data/ writable, and that a missing engine database is refused without creating anything.
# Backup check (F-02): build-digest then backup under the server container flags; the staged snapshot holds SHA256SUMS and the database.
# Runs from the repo root (needs the tracked sources.yaml). Never mounts .env and prints no secret.
set -euo pipefail
img="${1:?usage: image-smoke.sh <image-ref>}"
cd "$(dirname "$0")/.."

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "PASS: $*"; }

docker run --rm --entrypoint node -w /app "$img" -e "new (require('better-sqlite3'))(':memory:').prepare('select 1 as x').get()" >/dev/null \
  || fail "better-sqlite3 does not load"
ok "better-sqlite3 loads"
docker run --rm --entrypoint node -w /app "$img" --input-type=module \
  -e "await import('fast-xml-parser'); await import('linkedom'); await import('@mozilla/readability')" >/dev/null \
  || fail "blog libraries do not load"
ok "blog libraries load (fast-xml-parser, linkedom, @mozilla/readability)"

v="$(docker run --rm --entrypoint yt-dlp "$img" --version)" || fail "yt-dlp does not run"
[ "$v" = "2026.10.26" ] || fail "yt-dlp version is '$v'"
ok "yt-dlp $v"

# The only Claude binary is the one bundled with @anthropic-ai/claude-agent-sdk (glibc platform package); no global claude.
bin="$(docker run --rm --entrypoint find "$img" /app/node_modules -path '*claude-agent-sdk-linux-x64*' -type f -name claude)" \
  || fail "cannot search for the bundled claude binary"
[ "$(printf '%s\n' "$bin" | grep -c .)" = 1 ] || fail "expected exactly one bundled claude binary, found: '$bin'"
v="$(docker run --rm --entrypoint "$bin" "$img" --version)" || fail "the bundled claude binary does not run"
case "$v" in 2.1.322*) ;; *) fail "bundled claude version is '$v'" ;; esac
ok "claude-agent-sdk binary $v"
docker run --rm --entrypoint sh "$img" -c 'command -v claude' >/dev/null 2>&1 && fail "a global claude is on PATH"
ok "no claude on PATH"

rc=0
out="$(docker run --rm "$img" summarise 2>&1)" || rc=$?
[ "$rc" = 0 ] || fail "summarise exit code $rc, expected 0"
case "$out" in *"No videos waiting for a summary"*) ;; *) fail "summarise output lacks 'No videos waiting for a summary'" ;; esac
ok "summarise loads in the image: nothing waiting, exit 0"

rc=0
out="$(docker run --rm -e ANTHROPIC_API_KEY=smoke-key "$img" summarise 2>&1)" || rc=$?
[ "$rc" = 2 ] || fail "summarise with ANTHROPIC_API_KEY exit code $rc, expected 2"
case "$out" in *ANTHROPIC_API_KEY*) ;; *) fail "summarise refusal does not name ANTHROPIC_API_KEY" ;; esac
case "$out" in *smoke-key*) fail "summarise refusal leaks the key value" ;; esac
ok "summarise refuses ANTHROPIC_API_KEY"

out="$(docker run --rm --entrypoint sh "$img" -c 'node_modules/.bin/tsx src/core/cli.ts build-digest >/dev/null && cat /srv/ai-digest/digest/*.md')" \
  || fail "build-digest in the image failed"
first="$(printf '%s\n' "$out" | head -n 1)"
printf '%s\n' "$first" | grep -qE '^# AI Digest — tydzień [0-9]+ \([0-9]+[^()]* (stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia) [0-9]{4}\)$' \
  || fail "build-digest header is not Polish: '$first'"
ok "build-digest in the image: Polish header"

rc=0
out="$(docker run --rm --network none "$img" send 2>&1)" || rc=$?
[ "$rc" = 2 ] || fail "send without SMTP configuration exit code $rc, expected 2"
case "$out" in *SMTP_HOST*) ;; *) fail "send refusal does not name SMTP_HOST" ;; esac
ok "send fails closed without SMTP configuration"
docker run --rm --entrypoint sh "$img" -c 'test ! -d /app/node_modules/smtp-server' \
  || fail "smtp-server (a test dependency) is in the image"
ok "smtp-server not in the image"

# S-07: the engine commands the root wrapper (deploy/systemd/ai-digest-run.sh) calls. Same hardening flags as its steps.
# shellcheck disable=SC2054 # the commas belong to the --tmpfs option values
wrap=(--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000
  --tmpfs /srv/ai-digest:rw,nosuid,nodev,size=64m,uid=1000,gid=1000 --cap-drop ALL --security-opt no-new-privileges
  -e CLAUDE_CONFIG_DIR=/home/node/.claude -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 --network none)

rc=0
out="$(docker run --rm "${wrap[@]}" "$img" check-sent 2>&1)" || rc=$?
[ "$rc" = 1 ] || fail "check-sent on an empty root exit code $rc, expected 1"
case "$out" in *"not built"*) ;; *) fail "check-sent output lacks 'not built': $out" ;; esac
ok "check-sent on an empty root: not built, exit 1"

# F-02: backup under the same flags: build-digest creates the database and a digest file, backup snapshots them into backup-staging.
out="$(docker run --rm "${wrap[@]}" -v "$PWD/sources.yaml:/srv/ai-digest/sources.yaml:ro" --entrypoint sh "$img" -c \
  'node_modules/.bin/tsx src/core/cli.ts build-digest >/dev/null && node_modules/.bin/tsx src/core/cli.ts backup && ls /srv/ai-digest/backup-staging/ai-digest-*/ && cd /srv/ai-digest/backup-staging/ai-digest-*/ && sha256sum -c --strict SHA256SUMS >/dev/null && test -s data/ai-digest.db')" \
  || fail "backup in the image failed: $out"
printf '%s\n' "$out" | grep -qE '^backup: name=ai-digest-[0-9]{8}T[0-9]{6}Z user_version=[0-9]+ integrity=ok db_bytes=[0-9]+ files=[0-9]+$' || fail "backup line missing: $out"
printf '%s\n' "$out" | grep -qx 'SHA256SUMS' || fail "staging lacks SHA256SUMS: $out"
ok "backup in the image: snapshot verified"
# S-05: the share track ships in the image, and a root with a migrated share.db gets it snapshotted (an absent one changes nothing, above).
# shellcheck disable=SC2016 # JavaScript, not shell
share_js='import { existsSync, readdirSync } from "node:fs"; import { shareMigrationsDir } from "/app/src/core/db/share.ts"; console.log("share track " + (existsSync(shareMigrationsDir) && readdirSync(shareMigrationsDir).includes("0001_shares.sql") && existsSync("/app/src/core/prompts/share.md") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$share_js" 2>&1)" || fail "share track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "share track present" ] || fail "the image lacks the share migration track or the share prompt: $out"
ok "portal image carries the share track"
# shellcheck disable=SC2016 # shell for the container
out="$(docker run --rm "${wrap[@]}" -v "$PWD/sources.yaml:/srv/ai-digest/sources.yaml:ro" --entrypoint sh "$img" -c \
  'node_modules/.bin/tsx src/core/cli.ts build-digest >/dev/null && node_modules/.bin/tsx --input-type=module -e "import { openDatabase } from \"./src/core/db/open.ts\"; import { shareMigrationsDir } from \"./src/core/db/share.ts\"; openDatabase(\"/srv/ai-digest/data/share.db\", shareMigrationsDir).close()" && node_modules/.bin/tsx src/core/cli.ts backup && cd /srv/ai-digest/backup-staging/ai-digest-*/ && sha256sum -c --strict SHA256SUMS >/dev/null && ls data && grep -x "share_user_version=1" meta')" \
  || fail "backup with share.db in the image failed: $out"
printf '%s\n' "$out" | grep -qx 'share.db' || fail "the snapshot lacks data/share.db: $out"
ok "backup in the image: share.db snapshotted when present"
# S-07: the settings track and both summarise prompts ship in the image, and a root with a migrated settings.db gets it snapshotted.
# shellcheck disable=SC2016 # JavaScript, not shell
settings_js='import { existsSync, readdirSync } from "node:fs"; import { settingsMigrationsDir } from "/app/src/core/db/settings.ts"; console.log("settings track " + (existsSync(settingsMigrationsDir) && readdirSync(settingsMigrationsDir).includes("0001_settings.sql") && existsSync("/app/src/core/prompts/summarise.md") && existsSync("/app/src/core/prompts/summarise-post.md") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$settings_js" 2>&1)" || fail "settings track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "settings track present" ] || fail "the image lacks the settings migration track or a summarise prompt: $out"
ok "portal image carries the settings track"
# shellcheck disable=SC2016 # shell for the container
out="$(docker run --rm "${wrap[@]}" -v "$PWD/sources.yaml:/srv/ai-digest/sources.yaml:ro" --entrypoint sh "$img" -c \
  'node_modules/.bin/tsx src/core/cli.ts build-digest >/dev/null && node_modules/.bin/tsx --input-type=module -e "import { openDatabase } from \"./src/core/db/open.ts\"; import { settingsMigrationsDir } from \"./src/core/db/settings.ts\"; openDatabase(\"/srv/ai-digest/data/settings.db\", settingsMigrationsDir).close()" && node_modules/.bin/tsx src/core/cli.ts backup && cd /srv/ai-digest/backup-staging/ai-digest-*/ && sha256sum -c --strict SHA256SUMS >/dev/null && ls data && grep -x "settings_user_version=1" meta')" \
  || fail "backup with settings.db in the image failed: $out"
printf '%s\n' "$out" | grep -qx 'settings.db' || fail "the snapshot lacks data/settings.db: $out"
ok "backup in the image: settings.db snapshotted when present"
# usage-metering: the usage track ships in the image; a root with a migrated usage.db keeps it out of the snapshot
# (meta usage_db=not_requested, the file set an old wrapper accepts) until AI_DIGEST_BACKUP_USAGE=1 opts it in.
# shellcheck disable=SC2016 # JavaScript, not shell
usage_js='import { existsSync, readdirSync } from "node:fs"; import { usageMigrationsDir } from "/app/src/core/db/usage.ts"; console.log("usage track " + (existsSync(usageMigrationsDir) && readdirSync(usageMigrationsDir).includes("0001_usage.sql") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$usage_js" 2>&1)" || fail "usage track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "usage track present" ] || fail "the image lacks the usage migration track: $out"
ok "usage track in the image"

# plan-usage-meter: the plan track ships in the image (plan.db itself is created by the first recorded reading).
plan_js='import { existsSync, readdirSync } from "node:fs"; import { planMigrationsDir } from "/app/src/core/db/plan.ts"; console.log("plan track " + (existsSync(planMigrationsDir) && readdirSync(planMigrationsDir).includes("0001_plan.sql") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$plan_js" 2>&1)" || fail "plan track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "plan track present" ] || fail "the image lacks the plan migration track: $out"
ok "plan track in the image"

# guest-access: the guests track ships in the image (guests.db itself is created by the first invitation).
guests_js='import { existsSync, readdirSync } from "node:fs"; import { guestsMigrationsDir } from "/app/src/core/db/guests.ts"; console.log("guests track " + (existsSync(guestsMigrationsDir) && readdirSync(guestsMigrationsDir).includes("0001_guests.sql") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$guests_js" 2>&1)" || fail "guests track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "guests track present" ] || fail "the image lacks the guests migration track: $out"
ok "guests track in the image"

# demo-account: the demo track ships in the image (demo.db itself is created by the first demo request).
demo_js='import { existsSync, readdirSync } from "node:fs"; import { demoMigrationsDir } from "/app/src/core/db/demo.ts"; console.log("demo track " + (existsSync(demoMigrationsDir) && readdirSync(demoMigrationsDir).includes("0001_demo.sql") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$demo_js" 2>&1)" || fail "demo track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "demo track present" ] || fail "the image lacks the demo migration track: $out"
ok "demo track in the image"

# newsletter-signup: the newsletter track ships in the image (newsletter.db itself is created by the first sign-up).
newsletter_js='import { existsSync, readdirSync } from "node:fs"; import { newsletterMigrationsDir } from "/app/src/core/db/newsletter.ts"; console.log("newsletter track " + (existsSync(newsletterMigrationsDir) && readdirSync(newsletterMigrationsDir).includes("0001_subscribers.sql") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$newsletter_js" 2>&1)" || fail "newsletter track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "newsletter track present" ] || fail "the image lacks the newsletter migration track: $out"
ok "newsletter track in the image"

# two-weekly-editions: the editions track ships in the image (editions.db itself is created by the first edition build).
editions_js='import { existsSync, readdirSync } from "node:fs"; import { editionsMigrationsDir } from "/app/src/core/db/editions.ts"; console.log("editions track " + (existsSync(editionsMigrationsDir) && readdirSync(editionsMigrationsDir).includes("0001_editions.sql") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$editions_js" 2>&1)" || fail "editions track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "editions track present" ] || fail "the image lacks the editions migration track: $out"
ok "editions track in the image"

# newsletter-delivery: the delivery track ships in the image (newsletter-sends.db itself is created by the first list send).
sends_js='import { existsSync, readdirSync } from "node:fs"; import { newsletterSendsMigrationsDir } from "/app/src/core/db/newsletter-sends.ts"; console.log("newsletter-sends track " + (existsSync(newsletterSendsMigrationsDir) && readdirSync(newsletterSendsMigrationsDir).includes("0001_deliveries.sql") ? "present" : "missing"))'
out="$(docker run --rm "${wrap[@]}" --entrypoint node -w /app "$img" --import tsx --input-type=module -e "$sends_js" 2>&1)" || fail "newsletter-sends track check failed: $out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "newsletter-sends track present" ] || fail "the image lacks the newsletter-sends migration track: $out"
ok "newsletter-sends track in the image"
# shellcheck disable=SC2016 # shell for the container
out="$(docker run --rm "${wrap[@]}" -v "$PWD/sources.yaml:/srv/ai-digest/sources.yaml:ro" --entrypoint sh "$img" -c \
  'node_modules/.bin/tsx src/core/cli.ts build-digest >/dev/null && node_modules/.bin/tsx --input-type=module -e "import { openDatabase } from \"./src/core/db/open.ts\"; import { usageMigrationsDir } from \"./src/core/db/usage.ts\"; openDatabase(\"/srv/ai-digest/data/usage.db\", usageMigrationsDir).close()" && node_modules/.bin/tsx src/core/cli.ts backup >/dev/null && cd /srv/ai-digest/backup-staging/ai-digest-*/ && echo "off: $(ls data | tr "\n" " ")" && grep -x "usage_db=not_requested" meta && cd /app && AI_DIGEST_BACKUP_USAGE=1 node_modules/.bin/tsx src/core/cli.ts backup >/dev/null && cd /srv/ai-digest/backup-staging/ai-digest-*/ && sha256sum -c --strict SHA256SUMS >/dev/null && echo "on: $(ls data | tr "\n" " ")" && grep -x "usage_user_version=1" meta')" \
  || fail "backup with usage.db in the image failed: $out"
printf '%s\n' "$out" | grep -qx 'off: ai-digest.db ' || fail "the snapshot without the flag holds more than ai-digest.db: $out"
printf '%s\n' "$out" | grep -qx 'on: ai-digest.db usage.db ' || fail "the snapshot with the flag lacks data/usage.db: $out"
ok "backup in the image: usage.db only with AI_DIGEST_BACKUP_USAGE=1"

rc=0
out="$(docker run --rm -i "${wrap[@]}" "$img" notify-failure --unit ai-digest-daily.service --status failed </dev/null 2>&1)" || rc=$?
[ "$rc" = 2 ] || fail "notify-failure without SMTP configuration exit code $rc, expected 2"
case "$out" in *SMTP_HOST*) ;; *) fail "notify-failure refusal does not name SMTP_HOST: $out" ;; esac
ok "notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)"

rc=0
out="$(docker run --rm "${wrap[@]}" "$img" check-mail 2>&1)" || rc=$?
[ "$rc" = 2 ] || fail "check-mail without SMTP configuration exit code $rc, expected 2"
case "$out" in *SMTP_HOST*) ;; *) fail "check-mail refusal does not name SMTP_HOST: $out" ;; esac
ok "check-mail fails closed without SMTP configuration (exit 2, names SMTP_HOST)"

rc=0
out="$(docker run --rm "${wrap[@]}" "$img" summarise 2>&1)" || rc=$?
[ "$rc" = 0 ] || fail "summarise under the wrapper flags exit code $rc, expected 0: $out"
case "$out" in *"No videos waiting for a summary"*) ;; *) fail "summarise under the wrapper flags lacks 'No videos waiting for a summary': $out" ;; esac
ok "summarise starts read-only with a tmpfs Claude home"

c="$(docker run --rm --entrypoint cat "$img" /etc/yt-dlp.conf)" || fail "/etc/yt-dlp.conf is unreadable"
[ "$c" = "--js-runtimes node" ] || fail "/etc/yt-dlp.conf is '$c'"
ok "yt-dlp.conf"

rc=0
out="$(docker run --rm -v "$PWD/sources.yaml:/srv/ai-digest/sources.yaml:ro" "$img" fetch 2>&1)" || rc=$?
[ "$rc" = 2 ] || fail "fetch exit code $rc, expected 2"
case "$out" in *YOUTUBE_API_KEY*) ;; *) fail "fetch output lacks the YOUTUBE_API_KEY message" ;; esac
ok "fetch exits 2 with the YOUTUBE_API_KEY message"

docker run --rm --entrypoint sh "$img" -c 'test -z "$(find /app -path /app/node_modules -prune -o -name ".env*" -print)" && test ! -e /app/data && test ! -e /app/context && test ! -e /app/.git && test "$(id -u)" = 1000' \
  || fail "image contains .env*, data, context, .git or runs as root"
ok "no .env*/data/context/.git under /app, uid 1000"

env_dump="$(docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$img")"
printf '%s\n' "$env_dump" | grep -qx 'DISABLE_UPDATES=1' || fail "DISABLE_UPDATES=1 missing"
printf '%s\n' "$env_dump" | grep -qx 'AI_DIGEST_ROOT=/srv/ai-digest' || fail "AI_DIGEST_ROOT missing"
if printf '%s\n' "$env_dump" | grep -q '^ANTHROPIC_API_KEY'; then fail "ANTHROPIC_API_KEY is set in the image"; fi
if printf '%s\n' "$env_dump" | grep -qiE '^(https?_proxy|all_proxy|no_proxy|NODE_USE_ENV_PROXY|NODE_OPTIONS)='; then fail "a proxy variable or NODE_OPTIONS is baked into the image"; fi
ok "image env"

# shellcheck disable=SC2054 # the commas belong to the --tmpfs option value
hard=(--network none --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges)

docker run --rm --entrypoint node -w /app "$img" -e "import('youtube-transcript').then(m=>{if(!m.YoutubeTranscript)process.exit(1)})" \
  || fail "youtube-transcript does not load"
ok "youtube-transcript loads"

v="$(docker run --rm "${hard[@]}" --entrypoint yt-dlp "$img" --version)" || fail "yt-dlp does not start under the probe hardening flags"
[ "$v" = "2026.10.26" ] || fail "yt-dlp under the probe hardening flags printed '$v'"
ok "yt-dlp starts under the probe hardening flags"

rc=0
out="$(docker run --rm "${hard[@]}" "$img" probe-transcripts 2>&1)" || rc=$?
[ "$rc" = 1 ] || fail "probe-transcripts offline exit code $rc, expected 1"
rows="$(printf '%s\n' "$out" | grep -cE '^video=[A-Za-z0-9_-]{11} lang=(pl|en) mechanism=(youtube-transcript|yt-dlp) result=error ' || true)"
[ "$rows" = 8 ] || fail "probe-transcripts offline printed $rows error rows, expected 8"
sums="$(printf '%s\n' "$out" | grep -cE '^summary mechanism=(youtube-transcript|yt-dlp) ok=0 blocked=0 no_captions=0 unavailable=0 error=4 of=4' || true)"
[ "$sums" = 2 ] || fail "probe-transcripts offline printed $sums summary lines, expected 2"
ok "probe-transcripts offline: 8 error rows, exit 1"
# F-03: both mechanisms must honour the proxy env-file. The proxy is a container of the same image on an --internal Docker
# network (no egress at all), answering every CONNECT with 403 and logging it; no real YouTube request can happen.
net="ad-smoke-px-$$"
pxname="$net-proxy"
pnet="ad-smoke-portal-$$"
pname="$pnet-portal"
envfile=""
pstate=""
eroot=""
cleanup_px() {
  [ -z "$pstate" ] || rm -rf "$pstate"
  # files the engine container wrote are owned by uid 1000; fall back to removing them from inside a container
  if [ -n "$eroot" ]; then
    rm -rf "$eroot" 2>/dev/null || docker run --rm --entrypoint sh -v "$eroot:/x" "$img" -c 'rm -rf /x/data' >/dev/null 2>&1 || true
    rm -rf "$eroot" 2>/dev/null || true
  fi
  docker rm -f "$pxname" "$pname" >/dev/null 2>&1 || true
  docker network rm "$net" "$pnet" >/dev/null 2>&1 || true
  [ -z "$envfile" ] || rm -f "$envfile"
}
trap cleanup_px EXIT
docker network create --internal "$net" >/dev/null || fail "cannot create the internal network"
# shellcheck disable=SC2016 # JavaScript, not shell
proxy_js='require("http").createServer().on("connect",(req,sock)=>{console.log("CONNECT "+req.url);sock.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")}).listen(3128,()=>console.log("listening"))'
docker run -d --name "$pxname" --network "$net" --read-only --cap-drop ALL --security-opt no-new-privileges \
  --entrypoint node "$img" -e "$proxy_js" >/dev/null || fail "cannot start the fake proxy"
for _ in $(seq 1 30); do
  docker logs "$pxname" 2>&1 | grep -qx listening && break
  sleep 1
done
docker logs "$pxname" 2>&1 | grep -qx listening || fail "the fake proxy did not start"
envfile="$(mktemp)"
px="http://smoke:smoke-secret@$pxname:3128"
{
  echo "HTTPS_PROXY=$px"
  echo "HTTP_PROXY=$px"
  echo "NO_PROXY=localhost,127.0.0.1"
  echo "NODE_USE_ENV_PROXY=1"
  echo "NODE_OPTIONS=--disable-warning=UNDICI-EHPA"
} >"$envfile"
# shellcheck disable=SC2054 # the commas belong to the --tmpfs option value
hardpx=(--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges)
rc=0
out="$(docker run --rm "${hardpx[@]}" --network "$net" --env-file "$envfile" "$img" probe-transcripts 2>&1)" || rc=$?
[ "$rc" = 1 ] || fail "probe-transcripts through the fake proxy exit code $rc, expected 1"
printf '%s\n' "$out" | grep -q '^probe-transcripts: .* proxy=set$' || fail "probe header lacks proxy=set"
rows="$(printf '%s\n' "$out" | grep -E '^video=[A-Za-z0-9_-]{11} lang=(pl|en) mechanism=(youtube-transcript|yt-dlp) result=error ' || true)"
[ "$(printf '%s\n' "$rows" | grep -c .)" = 8 ] || fail "probe through the fake proxy did not print 8 error rows"
printf '%s\n' "$out" | grep -q 'result=blocked' && fail "probe through the fake proxy printed a blocked row"
ytd="$(printf '%s\n' "$rows" | grep 'mechanism=yt-dlp' || true)"
[ "$(printf '%s\n' "$ytd" | grep -c 'Unable to connect to proxy')" = 4 ] || fail "yt-dlp rows do not all mention 'Unable to connect to proxy'"
ytt="$(printf '%s\n' "$rows" | grep 'mechanism=youtube-transcript' || true)"
[ "$(printf '%s\n' "$ytt" | grep -c 'fetch failed: Request was cancelled\.')" = 4 ] \
  || fail "youtube-transcript rows do not all carry the CONNECT-403 cause 'fetch failed: Request was cancelled.'"
[ "$(printf '%s\n' "$ytt" | grep -c 'Proxy response (403)')" = 4 ] \
  || fail "youtube-transcript rows do not all carry the text 'Proxy response (403)'"
if printf '%s\n' "$ytt" | grep -qE 'ENOTFOUND|EAI_AGAIN'; then fail "youtube-transcript rows show a DNS error"; fi
connects="$(docker logs "$pxname" 2>&1 | grep -c '^CONNECT www\.youtube\.com:443$' || true)"
[ "$connects" -ge 8 ] || fail "the fake proxy saw $connects CONNECT www.youtube.com:443, expected at least 8"
case "$out" in *smoke-secret*) fail "probe output contains the proxy credentials" ;; *UNDICI-EHPA*) fail "probe output contains UNDICI-EHPA" ;; esac
ok "probe-transcripts through a fake proxy: both mechanisms CONNECT www.youtube.com:443, proxy=set, no credentials in output"

# F-01: the portal under the flags the server will use (the same set as PORTAL_FLAGS in deploy/systemd/ai-digest-run.sh).
# shellcheck disable=SC2054 # the commas belong to the --tmpfs option values
portal_flags=(--pull never --read-only --tmpfs /tmp:rw,nosuid,nodev,size=64m
  --tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000
  --tmpfs /app/portal/.next/cache:rw,nosuid,nodev,size=64m,uid=1000,gid=1000 --cap-drop ALL --security-opt no-new-privileges
  --memory 1g --cpus 1 --pids-limit 256 --init --entrypoint node -w /app/portal
  -e HOSTNAME=0.0.0.0 -e PORT=3000 -e NEXT_TELEMETRY_DISABLED=1 -e AI_DIGEST_ENGINE_ROOT=/srv/engine
  -e CLAUDE_CONFIG_DIR=/home/node/.claude -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
  -e AI_DIGEST_MANUAL_DIR=/srv/manual)
# shellcheck disable=SC2016 # JavaScript, not shell
health_js='const fs=require("fs"),f="/tmp/hc";const done=ok=>{if(ok){fs.writeFileSync(f,"0");process.exit(0)}let n;try{n=+fs.readFileSync(f)+1}catch{process.exit(1)}fs.writeFileSync(f,""+n);if(n>=3)for(const d of fs.readdirSync("/proc"))try{const s=fs.readFileSync("/proc/"+d+"/stat","utf8");if(d!=="1"&&s.slice(s.lastIndexOf(")")+2).split(" ")[1]==="1"){try{fs.writeFileSync("/proc/1/fd/2","portal: health-kill pid="+d+" failures="+n+"\n")}catch{}process.kill(+d,"SIGKILL")}}catch{}process.exit(1)};fetch("http://127.0.0.1:3000/api/health",{signal:AbortSignal.timeout(4000)}).then(r=>done(r.ok),()=>done(false))'
docker network create --internal "$pnet" >/dev/null || fail "cannot create the portal network"
# The state dir the server mounts for portal.db (runbook § 16); world-writable only because this temp dir is not owned by uid 1000 here.
pstate="$(mktemp -d)"
chmod 0777 "$pstate"
# The engine root the server mounts (runbook § 16): an engine container creates ai-digest.db (check-sent, then it exits: no -wal/-shm
# left, the idle state) and runs.db (record-run) under the engine's own hardening flags; world-writable only because this temp dir is
# not owned by uid 1000 here.
eroot="$(mktemp -d)"
chmod 0777 "$eroot"
mkdir "$eroot/data"
chmod 0777 "$eroot/data"
# shellcheck disable=SC2054 # the commas belong to the --tmpfs option value
eng=(--rm --network none --read-only --tmpfs /tmp:rw,nosuid,nodev,size=64m --cap-drop ALL --security-opt no-new-privileges -v "$eroot:/srv/ai-digest")
rc=0
out="$(docker run "${eng[@]}" "$img" check-sent 2>&1)" || rc=$?
[ "$rc" = 1 ] || fail "check-sent on the engine root exit code $rc, expected 1: $out"
out="$(docker run "${eng[@]}" "$img" record-run --mode daily --started 1700000000 --ended 1700000100 --exit 0 \
  --tag 0123456789abcdef0123456789abcdef01234567 --alert no --step fetch:0:5 2>&1)" || fail "record-run in the image failed: $out"
printf '%s\n' "$out" | grep -qx 'record-run: ok mode=daily steps=1' || fail "record-run printed '$out'"
# shellcheck disable=SC2016 # JavaScript, not shell
rv_js='const D=require("better-sqlite3");const d=new D("/s/data/runs.db",{readonly:true,fileMustExist:true});console.log("user_version "+d.pragma("user_version",{simple:true}))'
out="$(docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges -v "$eroot:/s" --entrypoint node -w /app "$img" -e "$rv_js" 2>&1)" \
  || fail "runs.db is not readable after record-run: $out"
printf '%s\n' "$out" | grep -qx 'user_version 1' || fail "runs.db user_version is '$out', expected 'user_version 1'"
ok "record-run in the image: runs.db user_version 1"
ls "$eroot/data/ai-digest.db-wal" "$eroot/data/ai-digest.db-shm" >/dev/null 2>&1 && fail "the engine container left -wal/-shm (the idle state is not idle)"
edb_sum="$(cksum <"$eroot/data/ai-digest.db")"
# The manual-run spool the server mounts (runbook § 18): state/ read-only through the parent mount, requests/ writable.
mroot="$(mktemp -d)"
mkdir "$mroot/requests" "$mroot/state"
chmod 0777 "$mroot/requests"
docker run -d --name "$pname" --network "$pnet" "${portal_flags[@]}" \
  -v "$pstate:/srv/ai-digest/data/portal" -v "$eroot:/srv/engine:ro" -v "$eroot/data:/srv/engine/data" \
  -v "$mroot:/srv/manual:ro" -v "$mroot/requests:/srv/manual/requests" \
  -e PORTAL_PUBLIC_URL=http://127.0.0.1:3000 \
  --health-cmd "node -e '$health_js'" --health-interval 30s --health-start-period 20s --health-start-interval 2s \
  --health-timeout 5s --health-retries 3 \
  "$img" server.js >/dev/null || fail "cannot start the portal"
# shellcheck disable=SC2016 # JavaScript, not shell
client_js='
const base = "http://" + process.argv[1] + ":3000";
const get = async (path) => {
  for (let i = 0; i < 30; i++) {
    try { return await fetch(base + path); } catch { await new Promise((r) => setTimeout(r, 1000)); }
  }
  throw new Error("no answer for " + path);
};
(async () => {
  const h = await get("/api/health");
  console.log("health " + h.status + " " + (await h.text()).trim());
  const rd = await get("/api/health/ready");
  console.log("ready " + rd.status + " " + (await rd.text()).trim().split("\n").join(" "));
  const r = await fetch(base + "/", { redirect: "manual", headers: { cookie: "ai_digest_session=bogus" } });
  console.log("root " + r.status + " " + ((await r.text()).includes("<a class=\"login\" href=\"/login\"><span>Zaloguj</span>") ? "landing" : "no-landing"));
  const it = await fetch(base + "/items", { redirect: "manual" });
  console.log("items " + it.status + " " + ((it.headers.get("location") || "").startsWith("/login") ? "login" : "no-login"));
  const p = await get("/login");
  const html = await p.text();
  console.log("login " + p.status + " " + (html.includes(">Wróć do czytelni<") ? "screen" : "no-screen"));
  const m = html.match(/\/_next\/static\/[^"\x27 ]+\.(?:css|js)/);
  if (!m) { console.log("asset none"); return; }
  const a = await get(m[0]);
  console.log("asset " + a.status);
})().catch((e) => { console.log("error " + e.message); process.exit(1); });
'
out="$(docker run --rm --network "$pnet" --read-only --cap-drop ALL --security-opt no-new-privileges --entrypoint node "$img" -e "$client_js" "$pname" 2>&1)" \
  || fail "portal client failed: $out"
printf '%s\n' "$out" | grep -qx 'health 200 ok' || fail "portal /api/health did not answer ok: $out"
ok "portal /api/health ok"
printf '%s\n' "$out" | grep -Eq '^ready 503 ready=no config=invalid problems=[A-Z0-9_,]+ db=ok version=0/1 smtp=skipped engine_db=ok version=8/8 runs_db=ok version=1/1 chat_db=absent share_db=absent usage_db=absent settings_db=absent plan_db=absent guests_db=absent newsletter_db=absent editions_db=absent demo_db=absent chat=disabled reason=no_token bin=found sources_channels=disabled demo=disabled$' || fail "portal /api/health/ready does not answer 503 ready=no with names only: $out"
ok "portal readiness answers 503 ready=no with names only (config=invalid, db=ok)"
printf '%s\n' "$out" | grep -qx 'root 200 landing' || fail "portal / does not render the landing: $out"
ok "portal / renders the landing"
# The ops landing word (`predates`) tells an image without the Signal header from a broken one by this prerendered file.
docker run --rm --entrypoint node -w /app/portal "$img" -e 'process.exit(require("fs").readFileSync(".next/server/app/landing.html","utf8").includes("<a class=\"login\" href=\"/login\"><span>Zaloguj</span>")?0:1)' \
  || fail "portal image does not ship the prerendered landing (.next/server/app/landing.html lacks the needle)"
ok "portal image ships the prerendered landing (landing.html carries the needle)"
printf '%s\n' "$out" | grep -qx 'items 307 login' || fail "portal /items does not redirect to /login: $out"
ok "portal /items redirects to /login"
printf '%s\n' "$out" | grep -qx 'login 200 screen' || fail "portal /login does not render the login screen: $out"
ok "portal /login renders the login screen"
printf '%s\n' "$out" | grep -qx 'asset 200' || fail "portal static asset is not 200: $out"
ok "portal static asset 200"
# The bogus-cookie request made the proxy open portal.db: the file and its migration level prove the native binding and the traced migrations.
# shellcheck disable=SC2016 # JavaScript, not shell
uv_js='const D=require("better-sqlite3");const d=new D("/s/portal.db",{readonly:true});console.log("user_version "+d.pragma("user_version",{simple:true}))'
out="$(docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges -v "$pstate:/s" --entrypoint node -w /app "$img" -e "$uv_js" 2>/dev/null)" \
  || fail "portal.db is not readable or not opened by the proxy"
[ "$out" = "user_version 1" ] || fail "portal.db user_version is '$out', expected 'user_version 1'"
ok "portal opens portal.db in the image (user_version 1)"
state=""
for _ in $(seq 1 30); do
  state="$(docker inspect --format '{{.State.Health.Status}}' "$pname" 2>/dev/null)" || state="gone"
  [ "$state" = healthy ] && break
  sleep 2
done
[ "$state" = healthy ] || fail "portal health is '$state', expected healthy: $(docker logs "$pname" 2>&1 | tail -n 5)"
ok "portal healthy under the server flags"
# portal-error-alarms: the client bundle carries the window error reporter (src/instrumentation-client.ts is copied into the
# build stage; an image without it ships no reporter) and the release identity is the same word in the env and the start line.
# shellcheck disable=SC2016 # shell for the container
docker exec "$pname" sh -c 'grep -lF window_error /app/portal/.next/static/chunks/*.js | xargs grep -lF unhandled_rejection | grep -q .' \
  || fail "the portal client bundle lacks the client error reporter (instrumentation-client.ts not in the image build?)"
ok "portal bundle carries the client error reporter"
bsha="$(docker run --rm --entrypoint sh "$img" -c 'printf %s "$AI_DIGEST_BUILD_SHA"')" || fail "cannot read AI_DIGEST_BUILD_SHA from the image"
case "$bsha" in
  "") bword=none ;;
  *) printf '%s' "$bsha" | grep -Eq '^[0-9a-f]{40}$' || fail "AI_DIGEST_BUILD_SHA in the image is not 40 hex"; bword="${bsha:0:12}" ;;
esac
# the log goes to a variable first: grep -q closing the pipe early would fail docker logs under pipefail
plogs="$(docker logs "$pname" 2>&1)"
printf '%s\n' "$plogs" | grep -qx "portal: start config=invalid build=$bword" \
  || fail "the portal start line lacks build=$bword: $(printf '%s\n' "$plogs" | grep '^portal: start' | head -n 2)"
ok "build id $bword in env and start line"
# The client bundle inlines the same release id (NEXT_PUBLIC_AI_DIGEST_BUILD): the sha is in some client chunk, or the image has none.
if [ -n "$bsha" ]; then
  docker exec "$pname" grep -rlF "$bsha" /app/portal/.next/static/chunks >/dev/null 2>&1 \
    || fail "no client chunk carries the build id $bword"
  ok "client bundle carries the build id"
else
  ok "client bundle build id none (image built without AI_DIGEST_BUILD_SHA)"
fi
# S-04 item chat: the portal's own code starts the bundled Claude CLI under the same flags (read-only root, tmpfs /home/node,
# /tmp without exec, no token, an --internal network). `--version` must exit 0 and one adapter call with no token must end
# in an auth or network failure, never in a spawn error (ENOENT, EACCES, EROFS, ENOEXEC) or a hang.
# shellcheck disable=SC2016 # JavaScript, not shell
claude_js='
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createChatAgent, childEnv } from "/app/src/core/chat/agent.ts";
import { resolveClaudeExecutable } from "/app/src/core/chat/claude-bin.ts";
const bin = resolveClaudeExecutable();
if (!bin) { console.log("binary none"); process.exit(1); }
console.log("binary found");
console.log("version " + execFileSync(bin, ["--version"], { encoding: "utf8" }).trim());
// The CLI keeps its settings and sessions in CLAUDE_CONFIG_DIR: the tmpfs home must make it writable.
try { mkdirSync(process.env.CLAUDE_CONFIG_DIR, { recursive: true }); writeFileSync(process.env.CLAUDE_CONFIG_DIR + "/probe", "x"); console.log("config writable"); }
catch (e) { console.log("config " + (e.code || "error")); process.exit(1); }
const { query } = await import("@anthropic-ai/claude-agent-sdk");
const agent = createChatAgent({ query, claudeExecutable: bin, env: childEnv(process.env) });
const out = await agent({ systemPrompt: "smoke", prompt: "hi", signal: AbortSignal.timeout(90000), onDelta() {} });
console.log("outcome " + out.kind + " " + out.reason);
'
rc=0
out="$(docker run --rm --network "$pnet" "${portal_flags[@]}" "$img" --import tsx --input-type=module -e "$claude_js" 2>&1)" || rc=$?
[ "$rc" = 0 ] || fail "the portal's Claude check exited $rc: $out"
printf '%s\n' "$out" | grep -qx 'binary found' || fail "the portal does not resolve the bundled Claude binary: $out"
printf '%s\n' "$out" | grep -qx 'config writable' || fail "the Claude config dir is not writable under the server flags: $out"
printf '%s\n' "$out" | grep -Eq '^version 2\.1\.322' || fail "the bundled Claude CLI does not print its version under the server flags: $out"
printf '%s\n' "$out" | grep -Eq '^outcome (auth|error|limit) ' || fail "the Claude query did not end in an auth or network failure: $out"
if printf '%s\n' "$out" | grep -E '^outcome ' | grep -Eq 'ENOENT|EACCES|EROFS|ENOEXEC|spawn'; then fail "the Claude query ended in a spawn error: $out"; fi
ok "portal starts the bundled Claude CLI under the server flags"
# The portal's own better-sqlite3 (cwd /app/portal) opens the idle engine database read-only through the nested rw data/ mount.
# shellcheck disable=SC2016 # JavaScript, not shell
ro_js='const D=require("better-sqlite3");const d=new D("/srv/engine/data/ai-digest.db",{readonly:true,fileMustExist:true});const v=d.pragma("user_version",{simple:true});let w="allowed";try{d.prepare("create table smoke_x(a)").run()}catch(e){w=e.code}console.log("user_version "+v+" write "+w)'
out="$(docker exec "$pname" node -e "$ro_js" 2>&1)" || fail "the portal cannot read the idle engine database: $out"
printf '%s\n' "$out" | grep -qx 'user_version 8 write SQLITE_READONLY' || fail "the portal's engine read printed '$out', expected 'user_version 8 write SQLITE_READONLY'"
[ "$(cksum <"$eroot/data/ai-digest.db")" = "$edb_sum" ] || fail "the engine database changed under the portal's read-only open"
ok "portal reads the idle engine database read-only (user_version 8, write refused)"
# shellcheck disable=SC2016 # JavaScript, not shell
mnt_js='const fs=require("fs");let r="written";try{fs.writeFileSync("/srv/engine/smoke-x","x")}catch(e){r=e.code}let d="refused";try{fs.writeFileSync("/srv/engine/data/smoke-x","x");fs.unlinkSync("/srv/engine/data/smoke-x");d="writable"}catch(e){d=e.code}console.log("root "+r+" data "+d)'
out="$(docker exec "$pname" node -e "$mnt_js" 2>&1)" || fail "the mount check did not run: $out"
printf '%s\n' "$out" | grep -qx 'root EROFS data writable' || fail "engine mounts behave as '$out', expected 'root EROFS data writable'"
ok "portal engine root read-only, data writable"
# shellcheck disable=SC2016 # JavaScript, not shell
man_js='const fs=require("fs");let q="refused";try{fs.writeFileSync("/srv/manual/requests/smoke-x","");fs.unlinkSync("/srv/manual/requests/smoke-x");q="writable"}catch(e){q=e.code}let s="written";try{fs.writeFileSync("/srv/manual/state/smoke-x","x")}catch(e){s=e.code}console.log("requests "+q+" state "+s)'
out="$(docker exec "$pname" node -e "$man_js" 2>&1)" || fail "the manual mount check did not run: $out"
printf '%s\n' "$out" | grep -qx 'requests writable state EROFS' || fail "manual mounts behave as '$out', expected 'requests writable state EROFS'"
ok "portal manual requests writable, state read-only"
# A missing engine database is refused at open and nothing is created (the dashboard's "unavailable" state).
# shellcheck disable=SC2016 # JavaScript, not shell
miss_js='const D=require("better-sqlite3");let c="opened";try{new D("/srv/engine/data/missing.db",{readonly:true,fileMustExist:true})}catch(e){c=e.code||"CANTOPEN"}console.log(c+" "+require("fs").existsSync("/srv/engine/data/missing.db"))'
out="$(docker exec "$pname" node -e "$miss_js" 2>&1)" || fail "the missing-database check did not run: $out"
printf '%s\n' "$out" | grep -qx 'SQLITE_CANTOPEN false' || fail "a missing engine database printed '$out', expected 'SQLITE_CANTOPEN false'"
ok "portal refuses a missing engine database and creates nothing"
# A hung server (SIGSTOP; the only child of PID 1 under --init, found by its ppid, never by its cmdline) is killed by the health command itself: the container exits 137.
# shellcheck disable=SC2016 # JavaScript, not shell
stop_js='const fs=require("fs"),m=[];for(const d of fs.readdirSync("/proc"))try{const s=fs.readFileSync("/proc/"+d+"/stat","utf8");if(d!=="1"&&s.slice(s.lastIndexOf(")")+2).split(" ")[1]==="1")m.push(+d)}catch{}if(m.length===1){process.kill(m[0],"SIGSTOP");fs.writeSync(1,"stopped pid="+m[0]+"\n");process.exit(0)}fs.writeSync(1,"matched="+m.join(",")+"\n");process.exit(1)'
docker exec "$pname" node -e "$stop_js" || fail "cannot stop the portal server process (not exactly one child of PID 1)"
hung_code=""
for _ in $(seq 1 120); do
  [ "$(docker inspect --format '{{.State.Running}}' "$pname" 2>/dev/null)" = false ] && break
  sleep 2
done
hung_code="$(docker inspect --format '{{.State.ExitCode}}' "$pname" 2>/dev/null)" || fail "cannot read the hung portal exit code"
[ "$hung_code" = 137 ] || fail "the hung portal container exited $hung_code, expected 137"
ok "portal health kills a hung server (exit 137)"
docker logs "$pname" 2>&1 | grep -q '^portal: health-kill pid=[0-9]* failures=[0-9]*$' || fail "the container log has no portal: health-kill line: $(docker logs "$pname" 2>&1 | tail -n 5)"
ok "portal health kill leaves a health-kill line in the container log"
echo "ALL PASSED"
