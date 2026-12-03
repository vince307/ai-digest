#!/usr/bin/env bash
# Reinstall deploy/ on the server without the maintainer (runbook deploy/README.md § 15, "Reinstalacja ścieżką lokalną"):
# stream exactly the deploy/ tree of a commit over the root ssh target into /root/ai-digest-deploy (the old copy is kept
# as /root/ai-digest-deploy.prev), run its ops/install-ops.sh, check that no timer changed its enablement, then
# prod-verify. Run after scripts/prod-deploy-local.sh has put production on the same sha.
#
#   scripts/prod-reinstall-local.sh <40-hex sha>
#
# The sha must be the head of origin/main and production must already run it. Refused in the Friday and Tuesday digest
# windows (05:00-09:15 Warsaw), in the 15 minutes before 03:30, 05:00 and 09:15, and while a scheduled or manual unit runs.
# Idempotent: the tree id of deploy/ is stamped in /root/ai-digest-deploy/.tree after a good install; an equal stamp
# installs nothing. It never enables, starts or restarts a unit, and touches no secret, Caddy or the home device.
#
# The root ssh target is never written in the repo: PROD_ROOT_SSH (user@host) and PROD_ROOT_SSH_KEY (key path) come
# from the environment (set, even empty, wins) or, when unset, from the repo's `.env` (gitignored). Authorised by the
# maintainer on 2026-11-25 („masz zezwolenie na reinstalację deploy/ teraz i w następnych runach”).
#
# Exit: 0 production runs the sha with its deploy/ installed; 1 refused (not main's head, production on another sha,
# a window, a running unit, no proper answer) or the extract, installer or timer check failed; 2 usage, missing
# configuration or a sha unknown locally; 3/4/5 passed through from prod-verify, and its 1 as 1.
# Test seams (tests only): PROD_REINSTALL_LOCAL_SSH, _VERIFY, _REPO, _MAIN, _NOW (`%u%H%M`, Warsaw).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="${PROD_REINSTALL_LOCAL_REPO:-$(cd "$HERE/.." && pwd)}"
MAIN="${PROD_REINSTALL_LOCAL_MAIN:-origin/main}"
VERIFY="${PROD_REINSTALL_LOCAL_VERIFY:-$HERE/prod-verify.sh}"
DEST="/root/ai-digest-deploy"
SERVICES="ai-digest-daily.service ai-digest-friday.service ai-digest-check.service ai-digest-backup.service ai-digest-manual.service ai-digest-tuesday.service ai-digest-newsletter.service"
TIMERS="ai-digest-daily.timer ai-digest-check.timer ai-digest-friday.timer ai-digest-backup.timer ai-digest-manual.path ai-digest-tuesday.timer"
# The Tuesday timer does not exist on a server installed before this slice: its word is `not-found` before and `disabled`
# after the first install, the only change of a timer word this script accepts (nothing is enabled by the installer).
TUESDAY_TIMER="ai-digest-tuesday.timer"

say() { echo "prod-reinstall-local: $*"; }
refuse() {
  echo "prod-reinstall-local: $1" >&2
  exit "${2:-1}"
}
usage() {
  echo "usage: prod-reinstall-local.sh <40-hex sha>" >&2
  exit 2
}

[[ $# -eq 1 ]] || usage
sha="$1"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || usage

# from_env_file NAME: the value of NAME in the repo's .env (quotes stripped), empty when absent.
from_env_file() {
  [[ -f "$REPO/.env" ]] || return 0
  sed -n "s/^$1=//p" "$REPO/.env" | tail -n 1 | sed -E "s/^[\"']//; s/[\"']\$//"
}
SRV="${PROD_ROOT_SSH-$(from_env_file PROD_ROOT_SSH)}"
KEY="${PROD_ROOT_SSH_KEY-$(from_env_file PROD_ROOT_SSH_KEY)}"
KEY="${KEY/#\~/$HOME}"
[[ "$SRV" =~ ^[a-z_][a-z0-9_-]*@[A-Za-z0-9.-]+$ ]] || refuse "PROD_ROOT_SSH missing or not user@host" 2
[[ -n "$KEY" && -f "$KEY" ]] || refuse "PROD_ROOT_SSH_KEY missing or not a file" 2

SSH=(ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -i "$KEY" "$SRV")
[[ -z "${PROD_REINSTALL_LOCAL_SSH:-}" ]] || read -r -a SSH <<<"$PROD_REINSTALL_LOCAL_SSH"

git -C "$REPO" cat-file -e "$sha^{commit}" 2>/dev/null || refuse "$sha unknown locally (git fetch)" 2
tree="$(git -C "$REPO" rev-parse --verify -q "$sha:deploy" 2>/dev/null)" || refuse "$sha has no deploy/ tree" 2
head="$(git -C "$REPO" rev-parse --verify -q "$MAIN^{commit}" 2>/dev/null || true)"
[[ "$head" == "$sha" ]] || refuse "$sha is not the head of $MAIN (git fetch, then deploy the head)"

# Windows (Warsaw): Friday and Tuesday 05:00-09:15 (the digests), and the 15 minutes before each timer start (03:30, 05:00, 09:15).
now="${PROD_REINSTALL_LOCAL_NOW:-$(TZ=Europe/Warsaw date +%u%H%M)}"
[[ "$now" =~ ^[1-7][0-2][0-9][0-5][0-9]$ ]] || refuse "bad clock '$now'" 2
day="${now:0:1}" min=$((10#${now:1:2} * 60 + 10#${now:3:2}))
if [[ "$day" == 5 ]] && ((min >= 300 && min < 555)); then refuse "Friday 05:00-09:15 window; try later"; fi
if [[ "$day" == 2 ]] && ((min >= 300 && min < 555)); then refuse "Tuesday 05:00-09:15 window; try later"; fi
for start in 210 300 555; do
  if ((min >= start - 15 && min < start)); then refuse "within 15 minutes of a timer start (window); try later"; fi
done

# The units must be idle: `inactive` or `failed`; busy words refuse, anything else (or not seven lines) is no answer.
states="$("${SSH[@]}" "systemctl is-active $SERVICES" || true)"
unit_states=()
while IFS= read -r line; do unit_states+=("$line"); done <<<"$states"
[[ -n "$states" && ${#unit_states[@]} == 7 ]] || refuse "the server did not answer the unit check properly; try later"
for st in "${unit_states[@]}"; do
  case "$st" in
    inactive | failed) ;;
    active | activating | deactivating | reloading) refuse "a scheduled unit is running ($st); try later" ;;
    *) refuse "the server did not answer the unit check properly; try later" ;;
  esac
done

# Production first: a newer wrapper may call commands only the newer image has.
status="$("${SSH[@]}" "/usr/local/sbin/ad-deploy-root status </dev/null" 2>/dev/null || true)"
tag="$(sed -n 's/^app_tag=//p' <<<"$status" | head -n 1)"
[[ "$tag" == "$sha" ]] || refuse "production runs ${tag:-an unknown sha}, not $sha; deploy first"

run_verify() {
  local rc=0
  "$VERIFY" "$sha" || rc=$?
  exit "$rc"
}

stamp="$("${SSH[@]}" "cat $DEST/.tree 2>/dev/null || true" || true)"
if [[ "$stamp" == "$tree" ]]; then
  say "deploy/ already at ${tree:0:12}; nothing to install"
  run_verify
fi

# timer_words: the is-enabled word of each timer, one per line; exactly six lines or it fails. Each timer is asked on its
# own: one call for all stops short or prints fewer lines when a unit is missing, and a missing unit answers `not-found`
# whether systemd prints that word or nothing (the server's own loop, so one ssh call).
# shellcheck disable=SC2016
TIMER_CMD='for t in '"$TIMERS"'; do w="$(systemctl is-enabled "$t" 2>/dev/null | head -n 1)"; printf "%s\n" "${w:-not-found}"; done'
timer_words() {
  local out lines=()
  out="$("${SSH[@]}" "$TIMER_CMD" || true)"
  while IFS= read -r line; do lines+=("$line"); done <<<"$out"
  [[ -n "$out" && ${#lines[@]} == 6 ]] || return 1
  printf '%s\n' "$out"
}
before="$(timer_words)" || refuse "the server did not answer the timer check properly; try later"

say "installing deploy/ ${tree:0:12} of $sha"
git -C "$REPO" archive --format=tar "$sha" deploy |
  "${SSH[@]}" "set -e; rm -rf $DEST.new; mkdir -m 700 $DEST.new; tar -x --no-same-owner --strip-components=1 -C $DEST.new; rm -rf $DEST.prev; if [ -d $DEST ]; then mv $DEST $DEST.prev; fi; mv $DEST.new $DEST" ||
  refuse "copying deploy/ to the server failed; the installed copy is unchanged"

rc=0
out="$("${SSH[@]}" "bash $DEST/ops/install-ops.sh </dev/null" 2>&1)" || rc=$?
if ((rc != 0)) || ! grep -q '^install-ops: done' <<<"$out"; then
  printf '%s\n' "$out" | tail -n 20 >&2
  refuse "install-ops.sh failed (exit $rc); the stamp was not written"
fi
grep -E '^install-ops: (changed:|done)' <<<"$out" || true
"${SSH[@]}" "printf '%s\n' $tree > $DEST/.tree" || refuse "writing the stamp failed; the next run installs again"
if grep -q '^install-ops: changed: .*ai-digest-portal\.service' <<<"$out"; then
  say "notice: portal unit changed; takes effect at the next portal restart"
fi

after="$(timer_words)" || refuse "the server did not answer the timer check after the install"
if [[ "$after" != "$before" ]]; then
  read -r -a names <<<"$TIMERS"
  i=0
  changed=0
  while IFS= read -r b && IFS= read -r a <&3; do
    if [[ "$a" != "$b" ]]; then
      if [[ "${names[$i]}" == "$TUESDAY_TIMER" && "$b" == not-found && "$a" == disabled ]]; then
        say "notice: $TUESDAY_TIMER installed (disabled); enabling it is the owner's step"
      else
        echo "prod-reinstall-local: ${names[$i]} was $b, now $a" >&2
        changed=1
      fi
    fi
    i=$((i + 1))
  done <<<"$before" 3<<<"$after"
  ((changed == 0)) || refuse "a timer changed its enablement during the install; check by hand"
fi

run_verify
