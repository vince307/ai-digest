#!/usr/bin/env bash
# Smoke checks of the engine image (plan: vps-agent-ops Phase 3). Used by workflow `Image`, ci-local job `image` and by hand;
# the server-side smoke of `ad-deploy-root` keeps the same hardening flags (gated-server-deploy):
#   scripts/image-smoke.sh <image-ref>
# Probe checks (F-01): youtube-transcript loads, yt-dlp starts under the probe hardening flags, probe-transcripts runs offline.
# Runs from the repo root (needs the tracked sources.yaml). Never mounts .env and prints no secret.
set -euo pipefail
img="${1:?usage: image-smoke.sh <image-ref>}"
cd "$(dirname "$0")/.."

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "PASS: $*"; }

docker run --rm --entrypoint node -w /app "$img" -e "new (require('better-sqlite3'))(':memory:').prepare('select 1 as x').get()" >/dev/null \
  || fail "better-sqlite3 does not load"
ok "better-sqlite3 loads"

v="$(docker run --rm --entrypoint yt-dlp "$img" --version)"
[ "$v" = "2026.10.26" ] || fail "yt-dlp version is '$v'"
ok "yt-dlp $v"

v="$(docker run --rm --entrypoint claude "$img" --version)"
case "$v" in 2.1.319*) ;; *) fail "claude version is '$v'" ;; esac
ok "claude $v"

c="$(docker run --rm --entrypoint cat "$img" /etc/yt-dlp.conf)"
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
echo "ALL PASSED"
