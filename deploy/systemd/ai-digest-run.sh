#!/usr/bin/env bash
# ai-digest-run: the root wrapper the systemd units start (deploy/README.md § 15). Installed to
# /usr/local/sbin/ai-digest-run by deploy/ops/install-ops.sh. Modes: daily | friday | tuesday | check | portal | portal-stopped | backup | manual | alert <unit>.
#   daily   check-mail (SMTP connect + auth, no mail), fetch, transcripts, summarise (each step runs whatever an
#           earlier one exited); lock wait 1800 s. Alert rule: the run alerts (a line `alert=yes reasons=<list>`, exit
#           at least 2, so OnFailure= mails) only for check-mail exit 1/2, any step exit 2/124, fetch `0/N (N >= 1) channels
#           ok` or a `blogs: 0/N feeds ok` line, a transcripts or summarise `stopped: ` line, a `record=failed`/`count=failed` line (database write),
#           or a skipped transcripts step; exit 1 from single items is a success (the daily unit has
#           SuccessExitStatus=1). It writes the stamp $APP_DIR/last-daily-ok (one epoch line, mode 600) on `alert=no` and when every reason is advisory (`settings-store`: summarise fell back to the image prompt/model; `pull-stamp`: the daily run finds no pull for over 30 h while the backup timer is enabled; `portal-errors`: the portal's own error lines of the last 24 h are over a threshold, line `run: mode=daily portal_errors=`; all still alert and exit 2),
#           which the daily check reads. Each step's output is also captured to a temporary file the classifier reads
#           with fixed greps; it is never evaluated or printed again.
#   friday  build-digest, then the automatic `send` (skipped only after a build exit 2); lock wait 4800 s. The Friday record
#           carries `recipients-store` (send fell back to MAIL_TO because the stored list was unreadable), `recipients-rejected`
#           (an address was refused on a sent week) and `recipients-ignored` (a sent week with no `recipients=` line while a list exists); any reason raises the exit to 1, and the journal line
#           `run: mode=friday alert=<yes|no>[ reasons=<list>]` (before the record line) says which and why
#   tuesday the Friday body for the Tuesday edition: `build-digest --tuesday`, then `send --tuesday` (Tue-Thu only; the
#           unit is installed and never enabled by the installer; the record is a `friday`-mode row, runs.db has no tuesday value)
#   check   lock wait 300 s, timer lines (enabled+active), the daily stamp (48 h), the backup and pull stamps (only when the
#           backup timer is enabled; a stamp left while it is disabled is `backup=not-enabled after-setup`, an alarm), the
#           portal line (`portal=not-enabled`, or active+healthy+current image after a wait of up to 60 s, then the readiness
#           `ready=<yes|no|unknown|unsupported> problems=<names>` read with the SMTP check, then `engine_db=<word> runs_db=<word> chat_db=<word> share_db=<word> chat_reason=<word> chat_bin=<word> settings_db=<word> usage_db=<word>` (informational; `chat-db`/`share-db`/`settings-db`/`usage-db` alarm on a coded word other than `absent`/`DB_TOO_OLD` (`usage_db=write_fault`, the closed usage write breaker, included; an older image without the lines is `unknown`, no reason), `chat-config` on `reason=api_key` or `bin=missing`, never on `no_token`); anything but `ready=yes` is an alarm, so is a coded `engine_db`/`runs_db`; a portal.env left while the unit is not enabled is `portal=not-enabled after-setup`, an alarm), the line `manual_path=<word> active=<word> result=<word> orphan=<yes|no>` for ai-digest-manual.path (`manual-path` alarms when it is enabled and not active, or not enabled while a request older than 60 s waits), the line `deploy=current|older|unknown` (the running image against the newest sha in $APP_DIR/deploy-history; `older` is an alarm, `older-image`, and so is `unknown`, `deploy-unknown`), then check-sent
#           (Fri-Sun) or check-sent --previous (Mon-Thu: `previous=sent`/`missed`); no secrets.env; exit at least 1 for a liveness failure
#   portal  F-01: resolve_tag, remove a stale ai-digest-portal container, then `exec docker run` of the portal (second
#           entrypoint of the image: `node server.js` in /app/portal) in the foreground, so systemd supervises it and
#           SIGTERM reaches it; `--init` keeps PID 1 off the server and the health command kills a hung server (exit 137,
#           systemd restarts it); published on 127.0.0.1:3100 only; PORTAL_FLAGS (the same set as the image smoke) plus
#           exactly these extras: the env file $APP_DIR/portal.env (the seven portal names; never secrets.env), the state
#           dir $APP_DIR/portal-state mounted at /srv/ai-digest/data/portal (the login database) and the engine root,
#           read-only, at /srv/engine with its data/ directory nested read-write on top (SQLite needs to create -shm/-wal
#           beside the file; the portal opens the engine database with a read-only handle, run-and-source-status);
#           no lock; exit 3 on no valid APP_TAG, an absent image, a missing portal.env, a symlinked state dir or a
#           missing or symlinked $APP_DIR/root/data. Prints
#           `portal: start tag=<sha> manual=<mounted|absent>` first and runs without --rm (the stopped container keeps its state for portal-stopped)
#   portal-stopped  ExecStopPost of the portal unit: one `portal: stopped exit= oom= health_streak= result=` line read from
#           the stopped container, then `docker rm -f`; always exit 0
#   backup  F-02: the engine `backup` command (no secrets, no proxy; lock wait 600 s, step timeout 300 s), then the root-side
#           publish of its snapshot from $APP_DIR/root/backup-staging (written by uid 1000, so untrusted) into the root-owned
#           $APP_DIR/backups/<name> (root:ad-backup, 0750/0640): fixed names only, regular files only, SHA256SUMS validated
#           against the copied file set before sha256sum sees it; keeps the newest 7; stamp $APP_DIR/last-backup-ok. Any
#           publish refusal is exit 3 with no stamp. The check reports backup and pull freshness only when
#           ai-digest-backup.timer is enabled (`backup=not-enabled` otherwise, an alarm only when a stamp already exists)
#   manual  S-08: one owner-requested engine step (`fetch` or `build-digest`), started by ai-digest-manual.path when the portal
#           drops an empty request file `$APP_DIR/manual/requests/<kind>.<epoch>-<hex32>` (never opened, read or passed as an
#           argument; only its NAME is parsed). Intake checks the tree (manual/ and state/ root-owned real dirs, not group/world
#           writable; requests/ a real dir owned by uid 1000), removes every entry but the picked one (the newest valid regular
#           file; directories are never descended: exit 3), then refuses with a state `refused reason=<r>` (stale, cooldown 300 s,
#           scheduled-run-active, schedule-soon (a timer within 20 min for fetch, 10 min for build-digest), schedule-unknown) or
#           takes the lock WITHOUT waiting (`flock -n`, no run-active marker) and runs the one step. Every exit path writes a
#           terminal `$APP_DIR/manual/state/<id>.state` (one line: id kind state requested started ended exit reason) before the
#           request name goes; `<id>.log` is the step's output with control bytes and ANSI stripped, secret values and URL userinfo
#           masked with bash builtins only, then cut to 400 lines and 64 KiB; the newest 10 pairs are kept. Exit 0 whenever a
#           terminal state was written or nothing waited (the engine's own exit lives in the state); 3 only for a wrapper failure.
#           No run record (`record-run`), no stamp but `$APP_DIR/last-manual-end` (the cooldown).
#   newsletter  S-08: the edition to the confirmed subscribers (`newsletter send`), started by ai-digest-newsletter.service, which
#           the Friday/Tuesday run starts (`systemctl start --no-block`) after the owner's mail, whatever its outcome (the line
#           `run: mode=<m> newsletter=started|start_failed`; a failed start is the reason `newsletter-start`). Lock wait 600 s, step timeout
#           1200 s, reads portal.env only (never secrets.env); no portal.env: `skipped reason=no_portal_env`, exit 0; an image
#           without `newsletter send` (the old usage text): `skipped reason=image_predates`, exit 0; no run record. Prints
#           `run: mode=newsletter edition=<label> sent=<n> rejected=<n> uncertain=<n> left=<n>[ stopped=<word>]` from the
#           engine's counts line (integers and fixed words only), because `ssh ad-ops runs` shows `run:` lines only
#   alert   mails the failed unit's journal through notify-failure (started by OnFailure=; no lock)
# Exit: the worst step exit (0/1/2; daily on an alert: at least 2); 3 = the wrapper could not run a step (no valid APP_TAG, image absent, secrets.env
# missing, lock busy, invalid proxy file for the transcripts step, no local image for the alert); 1 also for a friday or
# check run started Monday to Thursday (`missed`) and for a call that is not root; 2 usage. No wrapper failure exits 1
# (the daily unit treats 1 as success): the EXIT trap maps any other unplanned non-zero exit to 3.
# Nothing in $APP_DIR is sourced. SECRETS: secrets.env reaches only check-mail, fetch, summarise, send and notify-failure, through
# docker --env-file; the proxy value reaches only the transcripts container, through a root-only temporary --env-file
# written with bash builtins; neither is ever an argument or printed. No step ever gets --force or a week label.
# Tests: AI_DIGEST_RUN_DRY_RUN=1 (no root check, owner check = invoking user, no chown), AI_DIGEST_RUN_APP_DIR,
# AI_DIGEST_RUN_PULL_STAMP (dry-run only, the pull stamp path), AI_DIGEST_RUN_CADDY_SITE and AI_DIGEST_RUN_CADDY_DROPIN (dry-run only, the served-URL check files) and AI_DIGEST_RUN_TEST_PATH (dry-run only, prepended to PATH). Bash 3.2 compatible.
set -euf -o pipefail

APP_DIR="${AI_DIGEST_RUN_APP_DIR:-/opt/ai-digest}"
DRY_RUN="${AI_DIGEST_RUN_DRY_RUN:-0}"
PULL_STAMP="/var/lib/ad-backup/last-pull"
if [[ "$DRY_RUN" == 1 && -n "${AI_DIGEST_RUN_PULL_STAMP:-}" ]]; then
  PULL_STAMP="$AI_DIGEST_RUN_PULL_STAMP"
fi
CADDY_SITE_FILE="/etc/caddy/sites/ai-digest-portal.caddy"
CADDY_DROPIN="/etc/systemd/system/caddy.service.d/ai-digest-portal.conf"
if [[ "$DRY_RUN" == 1 ]]; then
  CADDY_SITE_FILE="${AI_DIGEST_RUN_CADDY_SITE:-$CADDY_SITE_FILE}"
  CADDY_DROPIN="${AI_DIGEST_RUN_CADDY_DROPIN:-$CADDY_DROPIN}"
fi
IMAGE="ghcr.io/vince307/ai-digest"
SAFE_PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
if [[ "$DRY_RUN" == 1 && -n "${AI_DIGEST_RUN_TEST_PATH:-}" ]]; then
  export PATH="$AI_DIGEST_RUN_TEST_PATH:$SAFE_PATH"
else
  export PATH="$SAFE_PATH"
fi
export LC_ALL=C
if [[ "$DRY_RUN" == 1 ]]; then
  exec 3>&2
fi

FINISHED=0

usage() {
  FINISHED=1
  echo "usage: ai-digest-run daily | friday | tuesday | check | portal | portal-stopped | backup | manual | newsletter | alert <ai-digest-daily|friday|tuesday|check|portal|backup|manual|newsletter.service>" >&2
  exit 2
}

# run <cmd>...: the one place a command is executed; in dry-run it is also printed to fd 3.
run() {
  if [[ "$DRY_RUN" == 1 ]]; then
    {
      printf 'DRY:'
      printf ' %q' "$@"
      printf '\n'
    } >&3
  fi
  "$@"
}

# deploy.env is root-owned data, never sourced: read one key, print it only when it is a full commit sha.
read_tag() {
  local value=""
  if [[ -f "$APP_DIR/deploy.env" ]]; then
    value="$(sed -n "s/^[[:space:]]*$1=//p" "$APP_DIR/deploy.env" | tail -n 1)"
    value="${value%\"}"
    value="${value#\"}"
  fi
  if [[ -z "$value" ]]; then
    echo "none"
  elif [[ "$value" =~ ^[0-9a-f]{40}$ ]]; then
    echo "$value"
  else
    echo "invalid"
  fi
}

# Set by read_proxy_file and the steps.
PROXY_STATE="none"
PROXY_REASON=""
PROXY_VALUE=""
ENV_FILE=""
OUT_FILE=""
STAMP_TMP=""
ALERT_REASONS=""
MODE=""
TAG=""
WORST=0
STEP_EXTRA_ENV=()
# The run record (record_run): RUN_STARTED is set with the start line (empty = nothing to record), RUN_STEPS holds one
# `name:exit:seconds[:skipped]` word per step, RUN_REASONS the check's failure tokens, RUN_ALERT the daily decision.
RUN_STARTED=""
RUN_STEPS=()
RUN_REASONS=""
RUN_ALERT=""
# BACKUP_SKIPPED: the optional stores the backup step left out as newer than the image (`backup: skipped=<names>`).
BACKUP_SKIPPED=""
# The list run (mode_newsletter): the old usage text seen, and the counts line (integers and fixed words).
NEWSLETTER_PREDATES=0
NEWSLETTER_COUNTS=""
NEWSLETTER_OUTCOME=""
NEWSLETTER_STARTED=0
NEWSLETTER_DEAD=0
NEWSLETTER_STORE=""
# Copies of deploy/engine-line-fixtures.ts NEWSLETTER_USAGE_PREDATES, NEWSLETTER_SEND_ERE and NEWSLETTER_OUTCOME_ERE (a test keeps them equal).
NEWSLETTER_USAGE_PREDATES='usage: newsletter counts | remove <address> | prune'
NEWSLETTER_OUTCOME_ERE='^newsletter: send (skipped|refused) reason=([a-z_]{1,20})( |$)'
# Copies of NEWSLETTER_HELD_ERE, NEWSLETTER_DEAD_ERE and NEWSLETTER_STORE_ERE (a test keeps them equal): the `detail` line.
NEWSLETTER_HELD_ERE='^newsletter: send held edition=[0-9]{4}-W[0-9]{2}-[25] sent=[0-9]+ rejected=[0-9]+ started=([0-9]+)$'
NEWSLETTER_DEAD_ERE='^newsletter: send dead=([0-9]+) editions=3$'
NEWSLETTER_STORE_ERE='^newsletter: send store=(busy|unavailable) db=(editions|newsletter|sends)( \| .*)?$'
# Copies of deploy/engine-line-fixtures.ts NEWSLETTER_CHECK_ERE and NEWSLETTER_CHECK_PREDATES_ERE (a test keeps them equal): the
# 09:15 check's `newsletter check` result line and the usage text of an image that has `send` but not `check`.
NEWSLETTER_CHECK_ERE='^newsletter: check edition=([0-9]{4}-W[0-9]{2}-[25]|none) confirmed=[0-9]+ rows=[0-9]+ result=(ok|missing|partial|skipped)( reason=[a-z_]{1,20})?$'
NEWSLETTER_CHECK_PREDATES_ERE='^usage: newsletter counts \| remove <address> \| prune( \| send)?$'
NEWSLETTER_CHECK=unknown
NEWSLETTER_SEND_ERE='^newsletter: send edition=([0-9]{4}-W[0-9]{2}-[25]) subscribers=[0-9]+ sent=([0-9]+) rejected=([0-9]+) uncertain=([0-9]+) held=[0-9]+ gone=[0-9]+ left=([0-9]+)( stopped=([a-z]{1,20}))?( smtp=[0-9]{3})?$'
LOCK_BUSY=0
# MARKER_WRITTEN: set only by the invocation that wrote $APP_DIR/root/data/run-active, so cleanup never removes the
# marker of another run (a `lock busy` exit passes through cleanup too).
MARKER_WRITTEN=0
# The manual run (mode_manual): the picked request, written into every terminal state; MANUAL_DONE=1 once that state exists.
MANUAL_ID=""
MANUAL_KIND=""
MANUAL_REQUESTED=""
MANUAL_STARTED="-"
MANUAL_REQ=""
MANUAL_DONE=0
MANUAL_WINDOW_FETCH=1200
MANUAL_WINDOW_BUILD=600
MANUAL_COOLDOWN=300
MANUAL_STALE_PAST=120
MANUAL_STALE_FUTURE=60
MANUAL_KEEP=10
MANUAL_LOG_LINES=400
MANUAL_LOG_BYTES=65536
MANUAL_REQ_RE='^(fetch|build-digest)\.([0-9]{10})-([0-9a-f]{32})$'
# A request with no state file older than this is an orphan (the portal's NOT_PICKED_UP_MS, deploy/manual-fixtures.ts).
NOT_PICKED_UP_SECONDS=60
# While the manual path unit is active a running manual service may hold a second request up to its TimeoutStartSec (25 min),
# so an active unit alarms only on a request older than this (OB-220).
ACTIVE_ORPHAN_SECONDS=1800
# Set when systemctl answered nothing for a unit state the check or daily run needs (OB-227); reported once per run.
SYSTEMCTL_UNKNOWN=""
UNIT_EN=""
STAMP_FAILED_SEEN=""

# unit_enabled <unit>: sets the global UNIT_EN (no stdout) to the first line of `systemctl is-enabled` when it is a plain
# word (^[a-z-]{1,32}$), `unknown` when systemctl printed nothing (and then sets SYSTEMCTL_UNKNOWN: a dead bus, not a
# disabled unit), else `other`. The wrapper twin of ad-ops-root `unit_word`. Never call it inside $( ... ): a command
# substitution is a subshell and would lose the flag.
unit_enabled() {
  local out
  out="$(systemctl is-enabled "$1" 2>/dev/null || true)"
  out="${out%%$'\n'*}"
  if [[ -z "$out" ]]; then
    UNIT_EN=unknown
    SYSTEMCTL_UNKNOWN=yes
  elif [[ "$out" =~ ^[a-z-]{1,32}$ ]]; then
    UNIT_EN="$out"
  else
    UNIT_EN=other
  fi
}

# tuesday_enabled: succeeds only when `systemctl is-enabled ai-digest-tuesday.timer` says exactly `enabled`. A quiet reader
# on purpose (it never sets UNIT_EN or SYSTEMCTL_UNKNOWN): while the owner has not enabled the Tuesday timer, which is the
# state after every deploy, the check and the daily run print and alarm exactly what they did before the timer existed.
tuesday_enabled() {
  local out
  out="$(systemctl is-enabled ai-digest-tuesday.timer 2>/dev/null || true)"
  out="${out%%$'\n'*}"
  [[ "$out" == enabled ]]
}

# read_proxy_file: validates $APP_DIR/transcript-proxy without ever printing it (copy of the function in
# deploy/ops/ad-ops-root; a test keeps the two identical).
read_proxy_file() {
  local f="$APP_DIR/transcript-proxy" owner=0 line="" size
  local re='^http://(([A-Za-z0-9._~-]{1,64}):([A-Za-z0-9._~-]{1,128})@)?([^:@/]+):([0-9]+)/?$'
  local host port dns='^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'
  local ip='^(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})$'
  PROXY_STATE="invalid"
  PROXY_REASON=""
  PROXY_VALUE=""
  if [[ -L "$f" ]]; then
    PROXY_REASON="symlink"
    return 0
  fi
  if [[ ! -e "$f" ]]; then
    PROXY_STATE="none"
    return 0
  fi
  if [[ ! -f "$f" ]]; then
    PROXY_REASON="not a regular file"
    return 0
  fi
  if [[ "$DRY_RUN" == 1 ]]; then
    owner="$EUID"
  fi
  if [[ -z "$(find "$f" -maxdepth 0 -user "$owner")" ]]; then
    PROXY_REASON="not owned by root"
    return 0
  fi
  if [[ -n "$(find "$f" -maxdepth 0 \( -perm -g=r -o -perm -g=w -o -perm -g=x -o -perm -o=r -o -perm -o=w -o -perm -o=x \))" ]]; then
    PROXY_REASON="group/other access"
    return 0
  fi
  size="$(wc -c <"$f")"
  if ((size > 512)); then
    PROXY_REASON="bad value"
    return 0
  fi
  # Exactly one line (a final newline is allowed); the second read must hit EOF.
  {
    IFS= read -r line || true
    if IFS= read -r _; then
      line=""
    fi
  } <"$f"
  if [[ -z "$line" ]]; then
    PROXY_REASON="not one line"
    return 0
  fi
  PROXY_REASON="bad value"
  [[ "$line" =~ $re ]] || return 0
  host="${BASH_REMATCH[4]}"
  port="${BASH_REMATCH[5]}"
  if [[ ! "$port" =~ ^[1-9][0-9]{0,4}$ ]] || ((port > 65535)); then
    return 0
  fi
  if [[ "$host" =~ $ip ]]; then
    # Only the tailnet range 100.64.0.0/10; every octet at most 255.
    if ((BASH_REMATCH[1] != 100 || BASH_REMATCH[2] < 64 || BASH_REMATCH[2] > 127 || BASH_REMATCH[3] > 255 || BASH_REMATCH[4] > 255)); then
      return 0
    fi
  elif [[ ! "$host" =~ $dns ]]; then
    return 0
  fi
  PROXY_STATE="set"
  PROXY_REASON=""
  PROXY_VALUE="$line"
}

cleanup() {
  local rc=$?
  if ((MARKER_WRITTEN == 1)); then
    rm -f "$APP_DIR/root/data/run-active" 2>/dev/null || true
    MARKER_WRITTEN=0
  fi
  if [[ -n "$ENV_FILE" ]]; then
    rm -f "$ENV_FILE"
    ENV_FILE=""
  fi
  if [[ -n "$OUT_FILE" ]]; then
    rm -f "$OUT_FILE"
    OUT_FILE=""
  fi
  if [[ -n "$STAMP_TMP" ]]; then
    rm -f "$STAMP_TMP"
    STAMP_TMP=""
  fi
  # An unplanned non-zero exit (set -e after a failed mktemp, printf or mv) would be 1 = a systemd success.
  if ((FINISHED == 0 && rc != 0)); then
    FINISHED=1
    manual_abort
    record_run 3 wrapper
    echo "run: mode=$MODE wrapper error (exit $rc)"
    exit 3
  fi
}

# record_run <exit> [wrapper]: hands the finished run to the engine's `record-run` (one more container, so the portal can
# show the run). Purely informational and fully isolated: it never goes through `step` (no WORST, no alert reason), never
# calls `die` (it runs inside `die`), never fails the run and is bounded to 20 s (rm 2 + run 12 + kill-after 3 + rm 3).
# No secrets and no proxy reach it; its output is captured and only a fixed cause word of it is printed (`record_failed_line`). Only a run that printed its start line.
record_run() {
  local rc="$1" wrapper="${2:-}" started ended trc=0 reasons="" alert="" s out="" cause rmode
  local -a args=()
  [[ -n "$RUN_STARTED" ]] || return 0
  case "$MODE" in daily | friday | tuesday | check | backup) ;; *) return 0 ;; esac
  started="$RUN_STARTED"
  RUN_STARTED=""
  ended="$(date +%s)" || ended="$started"
  if [[ "$MODE" == daily ]]; then
    reasons="$ALERT_REASONS"
    alert="$RUN_ALERT"
    [[ -n "$alert" || -z "$wrapper" ]] || alert=yes
  else
    reasons="$RUN_REASONS"
  fi
  if ((LOCK_BUSY == 1)); then
    reasons="${reasons:+$reasons,}lock-busy"
  fi
  if [[ -n "$wrapper" ]]; then
    reasons="${reasons:+$reasons,}wrapper"
  fi
  # runs.db has no tuesday mode (its CHECK would refuse the row): a Tuesday run is a friday-mode row, told apart by its weekday.
  rmode="$MODE"
  [[ "$MODE" != tuesday ]] || rmode=friday
  args=(record-run --mode "$rmode" --started "$started" --ended "$ended" --exit "$rc")
  [[ -z "$alert" ]] || args+=(--alert "$alert")
  [[ -z "$reasons" ]] || args+=(--reasons "$reasons")
  for s in ${RUN_STEPS[@]+"${RUN_STEPS[@]}"}; do
    args+=(--step "$s")
  done
  args+=(--tag "$TAG")
  run timeout 2 docker rm -f "ai-digest-run-record-$MODE" >/dev/null 2>&1 || true
  # The output is captured, never printed: only a trailing well-formed code after the last ` | ` becomes the cause word.
  if out="$(run timeout --kill-after=3 12 docker run --rm --name "ai-digest-run-record-$MODE" "${HARDEN[@]}" \
    -v "$APP_DIR/root:/srv/ai-digest" "$IMAGE:$TAG" "${args[@]}" 2>&1)"; then
    trc=0
  else
    trc=$?
  fi
  if ((trc == 124 || trc == 137)); then
    run timeout 3 docker rm -f "ai-digest-run-record-$MODE" >/dev/null 2>&1 || true
  fi
  if ((trc == 0)); then
    rm -f "$APP_DIR/last-record-failed" 2>/dev/null || true
    echo "run: mode=$MODE record=ok"
  else
    out="${out##*$'\n'}"
    cause=other
    if [[ "$out" == *" | "* ]]; then
      out="${out##* | }"
      [[ "$out" =~ ^[A-Z][A-Z0-9_]{0,40}$ ]] && cause="$out"
    fi
    # tmp + rename: a symlink at the target is replaced, never written through (still best effort, never a reason).
    {
      local rtmp
      rtmp="$(mktemp "$APP_DIR/.stamp.XXXXXX")" && printf '%s\n' "$ended" >"$rtmp" && chmod 600 "$rtmp" &&
        place_stamp "$rtmp" "$APP_DIR/last-record-failed" || rm -f "${rtmp:-}"
    } 2>/dev/null || true
    echo "run: mode=$MODE record=failed record_exit=$trc cause=$cause"
  fi
}
die() {
  FINISHED=1
  manual_abort
  record_run 3 wrapper
  echo "run: mode=$MODE $1"
  exit 3
}

# finish: the final line; the exit code was already decided.
finish() {
  FINISHED=1
  record_run "$1"
  echo "run: mode=$MODE exit=$1"
  exit "$1"
}

# Weekday gate: Friday and check proceed only Friday to Sunday (same ISO week as the Friday slot); the Tuesday run only
# Tuesday to Thursday (the same ISO week as the Tuesday slot).
weekday_gate() {
  local wd slot=Friday
  wd="$(TZ=Europe/Warsaw date +%u)"
  if [[ "$MODE" == tuesday ]]; then
    case "$wd" in
      2 | 3 | 4) return 0 ;;
    esac
    slot=Tuesday
  else
    case "$wd" in
      5 | 6 | 7) return 0 ;;
    esac
  fi
  FINISHED=1
  echo "run: mode=$MODE missed: started on weekday $wd after the $slot slot; run build-digest and send by hand"
  exit 1
}

# resolve_tag: sets TAG from deploy.env and checks the image; dies (exit 3) otherwise.
resolve_tag() {
  local err
  TAG="$(read_tag APP_TAG)"
  if [[ "$TAG" == none || "$TAG" == invalid ]]; then
    die "no valid APP_TAG in $APP_DIR/deploy.env (deploy/README.md § 6)"
  fi
  if ! err="$(run docker image inspect --format '{{.Id}}' "$IMAGE:$TAG" 2>&1 >/dev/null)"; then
    err="${err%%$'\n'*}"
    die "image $IMAGE:$TAG not present or not readable ($(printf '%s' "$err" | tr -cd '[:print:]' | cut -c1-120))"
  fi
}

need_secrets() {
  [[ -f "$APP_DIR/secrets.env" ]] || die "missing $APP_DIR/secrets.env (deploy/README.md § 7)"
}

# step <name> <secrets yes|no> <proxy yes|no> <timeout s> <engine args>...: one hardened engine container. Prints the
# step line, folds the exit into WORST (anything above 2 counts as 2).
step() {
  local name="$1" secrets="$2" useproxy="$3" tmo="$4" rc=0 started=$SECONDS
  shift 4
  local -a envargs=() proxyargs=()
  if [[ "$secrets" == yes ]]; then
    envargs=(--env-file "$APP_DIR/secrets.env")
  elif [[ "$secrets" == portal ]]; then
    # the list unit sends from the portal's transport variables; secrets.env never reaches it
    envargs=(--env-file "$APP_DIR/portal.env")
  fi
  # STEP_EXTRA_ENV: extra `-e NAME=value` pairs for this one step (only mode_backup sets it).
  envargs+=(${STEP_EXTRA_ENV[@]+"${STEP_EXTRA_ENV[@]}"})
  if [[ "$useproxy" == yes && "$PROXY_STATE" == set ]]; then
    umask 077
    ENV_FILE="$(mktemp "$APP_DIR/.run-env.XXXXXX")"
    {
      printf 'HTTPS_PROXY=%s\n' "$PROXY_VALUE"
      printf 'HTTP_PROXY=%s\n' "$PROXY_VALUE"
      printf 'NO_PROXY=localhost,127.0.0.1\n'
      printf 'NODE_USE_ENV_PROXY=1\n'
      printf 'NODE_OPTIONS=--disable-warning=UNDICI-EHPA\n'
    } >"$ENV_FILE"
    proxyargs=(--env-file "$ENV_FILE")
  fi
  run docker rm -f "ai-digest-run-$name" >/dev/null 2>&1 || true
  umask 077
  OUT_FILE="$(mktemp "$APP_DIR/.run-out.XXXXXX")" || die "capture file failed"
  # rc is docker's own status (PIPESTATUS[0]), never the pipeline's: a failing tee behind exit 0 must not read as 1.
  local -a ps=()
  # A manual step's raw output goes to the capture file only: manual_log writes the masked copy the portal reads, so the
  # journal never carries an unmasked secret value. Every other mode keeps the tee to stdout.
  local outfd=1
  if [[ "$MODE" == manual ]]; then
    exec 7>/dev/null
    outfd=7
  fi
  set +e
  run timeout --kill-after=30 "$tmo" docker run --rm --name "ai-digest-run-$name" "${HARDEN[@]}" \
    ${envargs[@]+"${envargs[@]}"} -v "$APP_DIR/root:/srv/ai-digest" ${proxyargs[@]+"${proxyargs[@]}"} "$IMAGE:$TAG" "$@" 2>&1 |
    tee "$OUT_FILE" >&"$outfd"
  ps=("${PIPESTATUS[@]}")
  set -e
  rc="${ps[0]}"
  if ((ps[1] != 0)); then
    die "capture failed"
  fi
  # timeout kills only the docker client; remove the container so the next step never shares the database with it.
  if ((rc == 124 || rc == 137)); then
    run docker rm -f "ai-digest-run-$name" >/dev/null 2>&1 || true
  fi
  if [[ -n "$ENV_FILE" ]]; then
    rm -f "$ENV_FILE"
    ENV_FILE=""
  fi
  echo "run: mode=$MODE step=$name exit=$rc seconds=$((SECONDS - started))"
  RUN_STEPS+=("$name:$rc:$((SECONDS - started))")
  LAST_RC="$rc"
  if [[ "$MODE" == daily ]]; then
    daily_alerts "$name" "$rc"
  fi
  if [[ "$MODE" == friday || "$MODE" == tuesday ]]; then
    friday_alerts "$name"
  fi
  if [[ "$MODE" == check ]]; then
    check_alerts "$name"
  fi
  if [[ "$MODE" == manual ]]; then
    manual_log "$OUT_FILE" "$rc"
  fi
  if [[ "$MODE" == backup ]]; then
    BACKUP_SKIPPED="$(sed -nE 's/^backup: skipped=([a-z]{1,20}(,[a-z]{1,20}){0,9}) reason=too_new$/\1/p' "$OUT_FILE" | head -n 1 || true)"
  fi
  if [[ "$MODE" == newsletter ]]; then
    # two facts of the list step's output, nothing else is copied: the old usage text (an image before `newsletter send`)
    # and the closing counts line as integers and fixed words
    if grep -qxF "$NEWSLETTER_USAGE_PREDATES" "$OUT_FILE"; then NEWSLETTER_PREDATES=1; fi
    local nl
    nl="$(grep -E "$NEWSLETTER_SEND_ERE" "$OUT_FILE" | tail -n 1 || true)"
    if [[ -n "$nl" && "$nl" =~ $NEWSLETTER_SEND_ERE ]]; then
      NEWSLETTER_COUNTS="edition=${BASH_REMATCH[1]} sent=${BASH_REMATCH[2]} rejected=${BASH_REMATCH[3]} uncertain=${BASH_REMATCH[4]} left=${BASH_REMATCH[5]}${BASH_REMATCH[7]:+ stopped=${BASH_REMATCH[7]}}"
    fi
    nl="$(grep -E "$NEWSLETTER_OUTCOME_ERE" "$OUT_FILE" | tail -n 1 || true)"
    if [[ -n "$nl" && "$nl" =~ $NEWSLETTER_OUTCOME_ERE ]]; then
      NEWSLETTER_OUTCOME="${BASH_REMATCH[1]} reason=${BASH_REMATCH[2]}"
    fi
    nl="$(grep -E "$NEWSLETTER_HELD_ERE" "$OUT_FILE" | tail -n 1 || true)"
    if [[ -n "$nl" && "$nl" =~ $NEWSLETTER_HELD_ERE ]]; then NEWSLETTER_STARTED="${BASH_REMATCH[1]}"; fi
    nl="$(grep -E "$NEWSLETTER_DEAD_ERE" "$OUT_FILE" | tail -n 1 || true)"
    if [[ -n "$nl" && "$nl" =~ $NEWSLETTER_DEAD_ERE ]]; then NEWSLETTER_DEAD="${BASH_REMATCH[1]}"; fi
    nl="$(grep -E "$NEWSLETTER_STORE_ERE" "$OUT_FILE" | tail -n 1 || true)"
    if [[ -n "$nl" && "$nl" =~ $NEWSLETTER_STORE_ERE ]]; then NEWSLETTER_STORE="store=${BASH_REMATCH[1]} db=${BASH_REMATCH[2]}"; fi
  fi
  rm -f "$OUT_FILE"
  OUT_FILE=""
  if ((rc > 2)); then
    rc=2
  fi
  if ((rc > WORST)); then
    WORST="$rc"
  fi
}
LAST_RC=0

# HARDEN: the flags every engine container gets (step and alert_container share them).
HARDEN=(--pull never --read-only
  --tmpfs '/tmp:rw,exec,nosuid,nodev,size=256m' --tmpfs '/home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000'
  --cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512
  -e CLAUDE_CONFIG_DIR=/home/node/.claude -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1)

# PORTAL_FLAGS: the flags the portal container gets. scripts/image-smoke.sh (`portal_flags`) must be the same set: a
# test compares them, so the smoke proves what production runs. The comma values are single words.
# AI_DIGEST_ENGINE_ROOT names where the portal reads the engine root (the `-v ...:/srv/engine:ro` mount of mode_portal).
# Item chat (S-04): the tmpfs /home/node and CLAUDE_CONFIG_DIR give the bundled Claude CLI a writable home (the root
# filesystem is read-only); `--memory 1g` is a guess until the owner measures a live turn (runbook § 16). /tmp stays
# without `exec` (the image smoke proves the CLI starts under these flags).
# shellcheck disable=SC2054 # the commas belong to the --tmpfs option values
PORTAL_FLAGS=(--pull never --read-only --tmpfs /tmp:rw,nosuid,nodev,size=64m
  --tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000
  --tmpfs /app/portal/.next/cache:rw,nosuid,nodev,size=64m,uid=1000,gid=1000 --cap-drop ALL --security-opt no-new-privileges
  --memory 1g --cpus 1 --pids-limit 256 --init --entrypoint node -w /app/portal
  -e HOSTNAME=0.0.0.0 -e PORT=3000 -e NEXT_TELEMETRY_DISABLED=1 -e AI_DIGEST_ENGINE_ROOT=/srv/engine
  -e CLAUDE_CONFIG_DIR=/home/node/.claude -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
  -e AI_DIGEST_MANUAL_DIR=/srv/manual)

# only_advisory_reasons: true when there is no alert reason or every one is in the fixed advisory set.
only_advisory_reasons() {
  local r
  [[ -z "$ALERT_REASONS" ]] && return 0
  local IFS=,
  for r in $ALERT_REASONS; do
    case "$r" in
      settings-store | verdict-skew | summarise-exhausted | pull-stamp | settings-lost | systemctl-unknown | backup-stamp | portal-errors | stamp-failed | guardian-timer | newsletter-prune | demo-prune) ;;
      *) return 1 ;;
    esac
  done
  return 0
}

add_reason() {
  ALERT_REASONS="${ALERT_REASONS:+$ALERT_REASONS,}$1"
}

# place_stamp <tmp> <target>: renames <tmp> onto <target>; a symlink at <target> is removed first (never followed), a real
# directory there is a failed write. Plain `mv -f`, not `mv -T` (BSD mv has no -T).
place_stamp() {
  if [[ -d "$2" && ! -L "$2" ]]; then
    return 1
  fi
  if [[ -L "$2" ]]; then
    rm -f "$2" || return 1
  fi
  mv -f "$1" "$2"
}

# stamp_failed <target>: prints `run: mode=$MODE stamp=failed name=<basename>` and records `stamp-failed` once: advisory in
# the daily run (the stamp is the thing that failed, the engine ran), an alarm reason elsewhere.
stamp_failed() {
  local name="${1##*/}"
  [[ "$name" =~ ^[a-z-]{1,40}$ ]] || name=other
  echo "run: mode=$MODE stamp=failed name=$name"
  [[ -z "$STAMP_FAILED_SEEN" ]] || return 0
  STAMP_FAILED_SEEN=yes
  if [[ "$MODE" == daily ]]; then
    add_reason stamp-failed
  else
    check_fail stamp-failed
  fi
}

# write_stamp <file>: the epoch of now, mode 600, tmp + rename (a symlink at <file> is replaced, never followed); a failed
# write prints the stamp=failed line and records stamp-failed, and never fails the run.
write_stamp() {
  local tmp
  if ! tmp="$(mktemp "$APP_DIR/.stamp.XXXXXX")"; then
    stamp_failed "$1"
    return 0
  fi
  if printf '%s\n' "$(date +%s)" >"$tmp" && place_stamp "$tmp" "$1"; then
    :
  else
    rm -f "$tmp"
    stamp_failed "$1"
  fi
  return 0
}

# settings_alerts: reads the captured `summarise:` header (fixed allow-list grep, one word) and adds the reasons:
#   settings-store  the word is anything but ok|absent (an unknown future word included)
#   settings-lost   `absent` although a header once said `ok` (marker settings-configured): the store disappeared
# Stamps ($APP_DIR, mode 600): settings-configured (written on `ok`, never removed here) and settings-store-since (epoch of
# the first night of a bad run, removed on a night that says ok|absent without either reason; a night with no header, an
# older image, leaves it alone). `run: mode=daily settings_fault=<code|name|none>` carries the store's own fault.
settings_alerts() {
  local hdr word tail="" configured="$APP_DIR/settings-configured" since="$APP_DIR/settings-store-since" bad=""
  hdr="$(grep -E '^summarise: .* settings=([a-z_]{1,20})( |$)' "$OUT_FILE" | head -n 1 || true)"
  [[ -n "$hdr" ]] || return 0
  [[ "$hdr" =~ ^summarise:\ .*\ settings=([a-z_]{1,20})(\ |$) ]] || return 0
  word="${BASH_REMATCH[1]}"
  case "$word" in
    ok)
      write_stamp "$configured"
      ;;
    absent)
      if [[ -f "$configured" && ! -L "$configured" ]]; then
        add_reason settings-lost
        bad=1
      fi
      ;;
    *)
      add_reason settings-store
      bad=1
      tail="${hdr##* | }"
      if [[ "$hdr" == *" | "* && "$tail" =~ ^[A-Za-z][A-Za-z0-9_]{0,40}(\ [A-Z][A-Z0-9_]{0,40})?$ ]]; then
        echo "run: mode=daily settings_fault=${tail##* }"
      else
        echo "run: mode=daily settings_fault=none"
      fi
      ;;
  esac
  if [[ -n "$bad" ]]; then
    if [[ ! -e "$since" || -L "$since" ]]; then write_stamp "$since"; fi
  else
    rm -f "$since"
  fi
}

# VERDICT_SKEW_MIN: the fewest stored video summaries in the engine's 168 h window before one verdict for all of them is
# an alarm (a 2-night burst cannot reach it; every 7-night window of the 2026-11-13..25 series held 11-14).
VERDICT_SKEW_MIN=8

# summarise_alerts: reads the CLOSING `summarise:` summary line (never the header, whose `exhausted=` counts the queue):
#   verdict-skew         recent_watch+recent_skim+recent_skip >= VERDICT_SKEW_MIN and one of them equals the total
#                        (`recent_*=-`, an unreadable window, and an old image's line without the words match nothing)
#   summarise-exhausted  `exhausted=` of the summary line is above 0: an item spent its attempts this night
# Both are advisory (only_advisory_reasons). Read before the exit-code gate, so a skewed window on exit 0 alarms.
summarise_alerts() {
  local line total w k s
  line="$(grep -E '^summarise: ok=[0-9]+ .* recent_watch=([0-9]+) recent_skim=([0-9]+) recent_skip=([0-9]+)( |$)' "$OUT_FILE" | tail -n 1 || true)"
  if [[ -n "$line" && "$line" =~ \ recent_watch=([0-9]+)\ recent_skim=([0-9]+)\ recent_skip=([0-9]+)(\ |$) ]]; then
    w="${BASH_REMATCH[1]}"
    k="${BASH_REMATCH[2]}"
    s="${BASH_REMATCH[3]}"
    # 10# keeps a leading zero from reading as octal; a count wider than 9 digits is not a real window.
    if ((${#w} < 10 && ${#k} < 10 && ${#s} < 10)); then
      total=$((10#$w + 10#$k + 10#$s))
      if ((total >= VERDICT_SKEW_MIN)) && { ((10#$w == total)) || ((10#$k == total)) || ((10#$s == total)); }; then
        add_reason verdict-skew
      fi
    fi
  fi
  if grep -qE '^summarise: ok=[0-9]+ failed=[0-9]+ exhausted=[1-9]' "$OUT_FILE"; then
    add_reason summarise-exhausted
  fi
}

# daily_alerts <step> <rc>: appends alert reasons from the exit code and the captured output (fixed greps only).
daily_alerts() {
  local name="$1" rc="$2"
  if [[ "$name" == check-mail ]] && ((rc == 1)); then
    add_reason check-mail
    return 0
  fi
  # The settings store word (allow-list: anything but ok|absent is a fallback worth a look), read before the exit-code
  # returns so a crash after the header still reports it.
  if [[ "$name" == summarise ]]; then
    settings_alerts
    summarise_alerts
  fi
  # newsletter-prune (newsletter-signup): the daily retention step of the sign-up store; any failure is the advisory reason
  # `newsletter-prune`, never the generic `<name>-exit<rc>` (the digest does not depend on it).
  if [[ "$name" == newsletter-prune ]]; then
    if ((rc != 0)); then add_reason newsletter-prune; fi
    return 0
  fi
  # demo-prune (demo-account): the daily retention step of the demo store; same rule as newsletter-prune.
  if [[ "$name" == demo-prune ]]; then
    if ((rc != 0)); then add_reason demo-prune; fi
    return 0
  fi
  if ((rc >= 2)); then
    add_reason "$name-exit$rc"
    return 0
  fi
  ((rc == 1)) || return 0
  case "$name" in
    fetch)
      if grep -qE '(^|[^0-9])0/[1-9][0-9]* channels ok' "$OUT_FILE"; then
        add_reason fetch-all-failed
      fi
      if grep -qE '^blogs: 0/[1-9][0-9]* feeds ok' "$OUT_FILE"; then
        add_reason fetch-blogs-failed
      fi
      ;;
    transcripts | summarise)
      if grep -qE '^stopped: ' "$OUT_FILE"; then
        add_reason "$name-stopped"
      fi
      if grep -qE '(record|count)=failed' "$OUT_FILE"; then
        add_reason db-write
      fi
      ;;
  esac
}

# check_alerts <step>: reads the captured output of one check step (called inside `step`; the capture file does not outlive
# it). For `check-sent` it sets CHECK_ORPHANED=yes when the output carries the orphan suffix (`sent at <ts> by=week
# orphaned=<n>`: a week sent on a Tuesday whose editions.db rows are gone, runbook § 7); mode_check and check_previous read
# the flag right after their step. For `newsletter-check` it sets NEWSLETTER_CHECK to ok|missing|partial|skipped (the engine's result
# line), predates (the previous image's usage text with exit 2), busy|unavailable (the engine's store line) or unknown.
CHECK_ORPHANED=no
check_alerts() {
  if [[ "${1:-}" == newsletter-check ]]; then
    local nl
    NEWSLETTER_CHECK=unknown
    nl="$(grep -E "$NEWSLETTER_CHECK_ERE" "$OUT_FILE" | tail -n 1 || true)"
    if [[ -n "$nl" && "$nl" =~ $NEWSLETTER_CHECK_ERE ]]; then
      NEWSLETTER_CHECK="${BASH_REMATCH[2]}"
    elif ((LAST_RC == 2)) && grep -qE "$NEWSLETTER_CHECK_PREDATES_ERE" "$OUT_FILE"; then
      NEWSLETTER_CHECK=predates
    else
      nl="$(sed -nE 's/^newsletter: check store=(busy|unavailable) db=(editions|newsletter|sends)( \| .*)?$/\1/p' "$OUT_FILE" | tail -n 1 || true)"
      if [[ "$nl" == busy || "$nl" == unavailable ]]; then NEWSLETTER_CHECK="$nl"; fi
    fi
    return 0
  fi
  CHECK_ORPHANED=no
  if grep -qE '^check: week=[0-9]{4}-W[0-9]{2} sent at [^ ]+ by=week orphaned=[1-9]' "$OUT_FILE"; then
    CHECK_ORPHANED=yes
  fi
}

# friday_alerts <step>: records why the Friday send is worth a look (fixed greps on the captured `send` output, any exit;
# the Friday record carries the words and mode_friday raises the exit for any of them, so every reason mails). Called
# inside `step`, because the capture file does not outlive it.
#   recipients-store     the stored list could not be read and `send` fell back to MAIL_TO (`recipients=env … store=<word>`);
#                        the line `run: mode=friday store_fault=<code|name|none>` carries the fault
#   recipients-rejected  the server refused an address of a sent week (` rejected=<n>` ends the `sent` line, with or
#                        without text between `sent` and it)
#   recipients-ignored   a week was sent but `send` printed no `recipients=` line (an image from before the list) while a
#                        list is known to exist (marker `recipients-configured` or `root/data/settings.db`)
#   digest-skipped       `build-digest:` skipped an item (`skipped=<n>` above 0, the lines `item=<id> skipped …` name it);
#                        the build exit 1 is unchanged, the reason only names it and the send still runs
#   edition-orphaned     a build or send line ends `by=week orphaned=<n>` (n above 0): the week has no editions.db rows and
#                        was sent on a Monday to Thursday (`sent_at`) or a Tuesday file survives (runbook § 7)
#   send-not-built       `send` found no built edition (`not built` or `has no edition row`)
#   send-error           `send` could not start or was cut short by an error (`cannot start the send`, `error:`)
#   edition-uncertain    an edition's send was started and never confirmed (`uncertain:`; check the inbox)
# `build-failed` (build exit 2, send skipped) is recorded by mode_friday itself. The tag of every send line may carry
# ` edition=<label>` after `week=<w>`; the previous image's does not, and both match.
friday_alerts() {
  # Both the build and the send step print the orphan suffix for the same week: record the reason once.
  if grep -qE '^(build-digest|send): week=[0-9]{4}-W[0-9]{2}.* by=week orphaned=[1-9]' "$OUT_FILE" \
    && [[ ",$RUN_REASONS," != *,edition-orphaned,* ]]; then
    check_fail edition-orphaned
  fi
  if [[ "$1" == build-digest ]]; then
    if grep -qE '^build-digest: week=[0-9]{4}-W[0-9]{2} .* skipped=[1-9]' "$OUT_FILE"; then
      check_fail digest-skipped
    fi
    return 0
  fi
  [[ "$1" == send ]] || return 0
  if grep -qE '^send: week=[0-9]{4}-W[0-9]{2}( edition=[0-9]{4}-W[0-9]{2}-[25])? (not built|has no edition row)' "$OUT_FILE"; then
    check_fail send-not-built
  fi
  if grep -qE '^send: week=[0-9]{4}-W[0-9]{2}( edition=[0-9]{4}-W[0-9]{2}-[25])? (cannot start the send|error:)' "$OUT_FILE"; then
    check_fail send-error
  fi
  if grep -qE '^send: week=[0-9]{4}-W[0-9]{2}( edition=[0-9]{4}-W[0-9]{2}-[25])? uncertain:' "$OUT_FILE"; then
    check_fail edition-uncertain
  fi
  local fault="" tail=""
  if grep -qE '^send: recipients=env .*store=[a-z_]{1,20}( |$)' "$OUT_FILE"; then
    check_fail recipients-store
    fault="$(grep -E '^send: recipients=env .*store=[a-z_]{1,20}( |$)' "$OUT_FILE" | head -n 1)"
    tail="${fault##* | }"
    if [[ "$fault" == *" | "* && "$tail" =~ ^[A-Za-z][A-Za-z0-9_]{0,40}(\ [A-Z][A-Z0-9_]{0,40})?$ ]]; then
      echo "run: mode=$MODE store_fault=${tail##* }"
    else
      echo "run: mode=$MODE store_fault=none"
    fi
  fi
  if grep -qE '^send: week=[0-9]{4}-W[0-9]{2} sent( .*)? rejected=[1-9][0-9]*$' "$OUT_FILE"; then
    check_fail recipients-rejected
  fi
  local marker="$APP_DIR/recipients-configured" dbf="$APP_DIR/root/data/settings.db"
  if grep -qE '^send: week=[0-9]{4}-W[0-9]{2} sent' "$OUT_FILE" && ! grep -qE '^send: recipients=' "$OUT_FILE"; then
    if [[ ( -f "$marker" && ! -L "$marker" ) || ( -f "$dbf" && ! -L "$dbf" ) ]]; then
      check_fail recipients-ignored
    fi
  fi
  # The marker: a list was in use (data) or no longer is (a clean env run); a store fault leaves it as it was.
  if grep -qE '^send: recipients=data ' "$OUT_FILE"; then
    write_stamp "$marker"
  elif grep -qE '^send: recipients=env ' "$OUT_FILE" && ! grep -qE '^send: recipients=env .*store=' "$OUT_FILE"; then
    rm -f "$marker"
  fi
}

lock() {
  local wait="$1"
  exec 9>"$APP_DIR/.run.lock"
  if ! flock -w "$wait" 9; then
    LOCK_BUSY=1
    die "lock busy"
  fi
  lock_sweep
  write_marker
}

# lock_sweep: under the lock, the leftovers of a SIGKILLed run (the script runs with set -f, so no glob).
lock_sweep() {
  find "$APP_DIR" -maxdepth 1 \( -name '.run-env.*' -o -name '.run-out.*' -o -name '.stamp.*' \) -type f -delete
}

# lock_nowait: the manual run's lock. Never waits, never dies, never sets LOCK_BUSY and writes no run-active marker (a manual
# run is not a scheduled one: the portal reads run-active for the timers' runs only). Returns 1 when the lock is held.
lock_nowait() {
  exec 9>"$APP_DIR/.run.lock"
  if ! flock -n 9; then
    return 1
  fi
  lock_sweep
}

# write_marker: the run-active marker the portal's chat guard reads (`mode=<m> started=<epoch>`, tmp + mv, mode 644,
# owned like root/data). Best effort: a missing root/data (or any write failure) skips it and never fails the run.
write_marker() {
  local data="$APP_DIR/root/data" tmp owner
  [[ -d "$data" && ! -L "$data" ]] || return 0
  tmp="$data/.run-active.tmp.$$"
  if printf 'mode=%s started=%s\n' "$MODE" "$(date +%s)" >"$tmp" 2>/dev/null && chmod 644 "$tmp" 2>/dev/null; then
    if [[ "$DRY_RUN" != 1 ]]; then
      owner="$(stat -c '%u:%g' "$data" 2>/dev/null || true)"
      [[ -z "$owner" ]] || chown "$owner" "$tmp" 2>/dev/null || true
    fi
    if mv -f "$tmp" "$data/run-active" 2>/dev/null; then
      MARKER_WRITTEN=1
      return 0
    fi
  fi
  rm -f "$tmp" 2>/dev/null || true
  return 0
}

# portal_errors_line (OB-232, portal-error-counting): the daily count of the portal's own error lines of the last 24 h, only when the
# portal unit is enabled (a server without the portal prints nothing and reads nothing). One journal read bounded to 20 s: the wrapper
# runs `set -euf -o pipefail`, so the capture takes the exit code instead of ending the daily run; a failed or timed-out read prints
# `portal_errors=unknown` and adds no reason (a partial count is never compared with a threshold); it writes the streak stamp
# `portal-errors-unknown-since` once (kept while the reads keep failing, removed by the first counted night), which the check
# alarms on after 48 h (`portal-errors-unknown`), so an unreadable journal cannot stay clean for good. The counts are integers of
# fixed-word greps (spelled as deploy/engine-line-fixtures.ts PORTAL_ERROR_EREs): `request_error` without caller=anon (portal_errors;
# an older image's line without caller= counts here) and with caller=anon (anon_errors), owner `client_error` minus owner
# `action_skew` and `kind=thumb` (client_owner), owner `action_skew`, owner `client_error=capped`, owner `client_error=refused`,
# owner `kind=thumb` (a mass thumbnail failure: shown, never in a threshold), the caught faults (`faults=`), restarts (a
# `portal: stopped` exit other than 0/130/143), OOM kills, `starts=` and `dropped=` (informational). Anon `client_error` lines are
# never counted (public endpoint). Any count at or over its threshold adds the advisory reason `portal-errors`; nothing but integers
# is printed, in the fourteen fields of the line (`origin_mismatch=` last); every counted class includes the swallowed repeats (portal_count).
PORTAL_REQUEST_ERRORS_MAX=3
PORTAL_CLIENT_OWNER_MAX=5
PORTAL_SKEW_MAX=3
PORTAL_CAPPED_MAX=1
# portal-error-counting: the caught faults, owner refusals, anon request errors, restarts and OOM kills. Thresholds are proposals.
PORTAL_FAULTS_MAX=3
PORTAL_ANON_ERRORS_MAX=5
PORTAL_REFUSED_MAX=3
PORTAL_RESTARTS_MAX=1
PORTAL_OOM_MAX=1
# audit-m3-fixes, audit-s09-fixes: a lost visitor request (failed or busy unsubscribe, failed or uncertain tester request) is counted on its own; one is enough.
PORTAL_DOOR_FAILED_MAX=1
# A present Origin that is not the portal's own on the signup and tester doors (cause=mismatch): a configuration fault; three per 24 h alarm (H-301).
PORTAL_ORIGIN_MISMATCH_MAX=3
# portal_count <ere>: matching lines of $PORTAL_OUT plus the repeats the dedup swallowed: lines without ` repeats=` count one,
# ` suppressed=<n>` adds n, a flushed ` repeats=<n>` line counts n (no new occurrence).
portal_count() {
  local ere="$1" sel n v
  sel="$(printf '%s\n' "$PORTAL_OUT" | grep -E -e "$ere" || true)"
  if [[ -z "$sel" ]]; then
    echo 0
    return 0
  fi
  n="$(printf '%s\n' "$sel" | grep -vcE ' repeats=[0-9]+' || true)"
  # Journal text is untrusted (Next prints free text under the same tag): only 1-6 digits are summed, base 10, so a
  # leading zero or a planted expression can never abort the daily run under `set -e` or reach bash arithmetic.
  while IFS= read -r v; do
    n=$((n + 10#$v))
  done < <(printf '%s\n' "$sel" | grep -oE ' (suppressed|repeats)=[0-9]{1,6}( |$)' | sed -E 's/^.*=([0-9]+).*$/\1/')
  echo "$n"
}
portal_errors_line() {
  local out rc=0 req own skew capped thumb anon faults refused restarts oom starts dropped door_failed origin_mismatch v
  unit_enabled ai-digest-portal.service
  [[ "$UNIT_EN" == enabled ]] || return 0
  out="$(run timeout 20 journalctl -t ai-digest-portal --since -24h -o cat --no-pager 2>/dev/null)" || rc=$?
  local since="$APP_DIR/portal-errors-unknown-since"
  if ((rc != 0)); then
    echo "run: mode=daily portal_errors=unknown"
    if [[ ! -e "$since" || -L "$since" ]]; then write_stamp "$since"; fi
    return 0
  fi
  # A failed removal is a stamp fault (advisory stamp-failed), never the end of the daily run under `set -e`.
  rm -f "$since" 2>/dev/null || stamp_failed "$since"
  PORTAL_OUT="$out"
  req="$(portal_count '^portal: request_error ')"
  anon="$(portal_count '^portal: request_error .*caller=anon( |$)')"
  req=$((req - anon))
  own="$(portal_count '^portal: client_error kind=[a-z_]+ .*caller=owner( |$)')"
  skew="$(portal_count '^portal: client_error kind=action_skew .*caller=owner( |$)')"
  capped="$(portal_count '^portal: client_error=capped caller=owner( |$)')"
  thumb="$(portal_count '^portal: client_error kind=thumb .*caller=owner( |$)')"
  own=$((own - skew - thumb))
  faults="$(portal_count '^portal: (chat_turn=error|(chat|share|settings|usage|engine|plan|guests|editions|demo)_db=error|db=unavailable|(login_link|login_confirm|session_check|logout) db error|newsletter_db=(error|unavailable)|demo_db=unavailable|newsletter_signup=failed|tester_request=(failed|uncertain)|demo_request=failed|demo_sample=(failed|uncertain|refused reason=(config|file|compose))|demo_admin=remove result=failed|newsletter_(confirm|unsubscribe)=failed|share_send=failed|test_mail=failed|settings_save=failed|(share_generate|settings_preview)=failed reason=error|manual_request kind=[a-z_-]+ result=io|newsletter_admin=remove result=failed|guest_admin=[a-z]+ result=failed|source_(add|remove) result=failed|login_link send failed)( |$)')"
  refused="$(portal_count '^portal: client_error=refused .*caller=owner( |$)')"
  restarts="$(printf '%s\n' "$out" | grep -E '^portal: stopped exit=[0-9]+ ' | grep -vcE '^portal: stopped exit=(0|130|143) ' || true)"
  oom="$(printf '%s\n' "$out" | grep -cE '^portal: stopped .*oom=true( |$)' || true)"
  starts="$(printf '%s\n' "$out" | grep -cE '^portal: start tag=' || true)"
  dropped=0
  while IFS= read -r v; do
    dropped=$((dropped + 10#$v))
  done < <(printf '%s\n' "$out" | grep -E '^portal: client_error=dropped caller=owner dropped=[0-9]+' | grep -oE '^portal: client_error=dropped caller=owner dropped=[0-9]{1,6}( |$)' | sed -E 's/^.*dropped=([0-9]+).*$/\1/')
  door_failed="$(portal_count '^portal: (newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain)|demo_request=failed)( |$)')"
  origin_mismatch="$(portal_count '^portal: (newsletter_signup|tester_request|demo_request)=refused reason=origin cause=mismatch( |$)')"
  echo "run: mode=daily portal_errors=$req client_owner=$own skew=$skew capped=$capped thumb=$thumb faults=$faults anon_errors=$anon refused=$refused restarts=$restarts oom=$oom starts=$starts dropped=$dropped door_failed=$door_failed origin_mismatch=$origin_mismatch"
  if ((req >= PORTAL_REQUEST_ERRORS_MAX || own >= PORTAL_CLIENT_OWNER_MAX || skew >= PORTAL_SKEW_MAX || capped >= PORTAL_CAPPED_MAX ||
    faults >= PORTAL_FAULTS_MAX || anon >= PORTAL_ANON_ERRORS_MAX || refused >= PORTAL_REFUSED_MAX || restarts >= PORTAL_RESTARTS_MAX || oom >= PORTAL_OOM_MAX || door_failed >= PORTAL_DOOR_FAILED_MAX || origin_mismatch >= PORTAL_ORIGIN_MISMATCH_MAX)); then
    add_reason portal-errors
  fi
}

mode_daily() {
  local backup_enabled
  resolve_tag
  need_secrets
  read_proxy_file
  RUN_STARTED="$(date +%s)"
  lock 1800
  echo "run: mode=daily app_tag=$TAG start"
  step check-mail yes no 120 check-mail
  step fetch yes no 900 fetch
  if [[ "$PROXY_STATE" == invalid ]]; then
    echo "run: mode=daily step=transcripts skipped (invalid $APP_DIR/transcript-proxy: $PROXY_REASON; deploy/README.md § 14)"
    WORST=3
    RUN_STEPS+=("transcripts:0:0:skipped")
    add_reason transcripts-skipped
  else
    step transcripts no yes 3600 transcripts
  fi
  step summarise yes no 3600 summarise
  PROXY_VALUE=""
  # Retention of the public sign-up store (pending and expired rows); an absent store prints `store=absent` and writes nothing.
  step newsletter-prune no no 120 newsletter prune
  # Retention of the demo contacts (consent, entries, old rows); an absent store prints `store=absent` and writes nothing.
  step demo-prune no no 120 demo prune
  # The pull stamp is the home device's; a stale pull mails the owner each morning from 30 h on. No image, no secret.
  # An empty answer is systemctl failing (a dead bus), not a disabled timer: advisory systemctl-unknown (OB-227). The backup
  # stamp is the server's own (OB-228): over 30 h old means the nightly backup did not run.
  unit_enabled ai-digest-backup.timer
  backup_enabled="$UNIT_EN"
  if [[ "$backup_enabled" == enabled ]]; then
    stamp_line "$APP_DIR/last-backup-ok" backup_ok 30 0 || add_reason backup-stamp
    stamp_line "$PULL_STAMP" pull_ok 30 ad-backup || add_reason pull-stamp
  fi
  # The watcher's watcher: a dead check or Friday timer is the advisory guardian-timer (once); an empty answer is unknown.
  local guardian_bad=""
  timer_line ai-digest-check.timer || guardian_bad=yes
  timer_line ai-digest-friday.timer || guardian_bad=yes
  if tuesday_enabled; then timer_line ai-digest-tuesday.timer || guardian_bad=yes; fi
  if [[ -n "$guardian_bad" ]]; then add_reason guardian-timer; fi
  portal_errors_line
  if [[ -n "$SYSTEMCTL_UNKNOWN" ]]; then add_reason systemctl-unknown; fi
  if [[ -n "$ALERT_REASONS" ]]; then
    echo "run: mode=daily alert=yes reasons=$ALERT_REASONS"
    RUN_ALERT=yes
    if ((WORST < 2)); then
      WORST=2
    fi
  else
    echo "run: mode=daily alert=no"
    RUN_ALERT=no
  fi
  # The stamp says "the engine ran"; the advisory reasons mail but do not withhold it.
  if only_advisory_reasons; then
    STAMP_TMP="$(mktemp "$APP_DIR/.stamp.XXXXXX")" || die "stamp file failed"
    printf '%s\n' "$(date +%s)" >"$STAMP_TMP" || die "stamp write failed"
    place_stamp "$STAMP_TMP" "$APP_DIR/last-daily-ok" || die "stamp move failed"
    STAMP_TMP=""
  fi
  finish "$WORST"
}

# mode_friday: the Friday edition, and with MODE=tuesday the Tuesday one (the same body, `--tuesday` on both steps).
mode_friday() {
  local -a edflag=()
  local send_ran=0
  [[ "$MODE" != tuesday ]] || edflag=(--tuesday)
  weekday_gate
  resolve_tag
  need_secrets
  RUN_STARTED="$(date +%s)"
  lock 4800
  echo "run: mode=$MODE app_tag=$TAG start"
  step build-digest no no 300 build-digest ${edflag[@]+"${edflag[@]}"}
  if ((LAST_RC >= 2)); then
    echo "run: mode=$MODE step=send skipped (build-digest exit $LAST_RC)"
    check_fail build-failed
    RUN_STEPS+=("send:0:0:skipped")
  else
    send_ran=1
    step send yes no 300 send ${edflag[@]+"${edflag[@]}"}
  fi
  # The list goes out on its own track after the owner's mail: a static unit, started without waiting. Its outcome is the
  # list unit's own; only a failed START is a reason of this run (newsletter-start, OB-419), so it is decided before the
  # alert line.
  if ((send_ran == 1)); then
    if run systemctl start --no-block ai-digest-newsletter.service; then
      echo "run: mode=$MODE newsletter=started"
    else
      echo "run: mode=$MODE newsletter=start_failed"
      check_fail newsletter-start
    fi
  fi
  # The journal says why the run alerted or what it noticed: `alert=yes` iff the exit alerts (the unit has no
  # SuccessExitStatus), `reasons=` only when the Friday record carries some. Any reason raises the exit, so it mails.
  if [[ -n "$RUN_REASONS" && "$WORST" -lt 1 ]]; then
    WORST=1
  fi
  if ((WORST > 0)); then
    echo "run: mode=$MODE alert=yes${RUN_REASONS:+ reasons=$RUN_REASONS}"
  else
    echo "run: mode=$MODE alert=no${RUN_REASONS:+ reasons=$RUN_REASONS}"
  fi
  finish "$WORST"
}

# mode_newsletter: the edition to the confirmed subscribers (S-08), started by ai-digest-newsletter.service, which the
# Friday/Tuesday run starts after the owner's mail. Own lock wait and alert; reads portal.env only (never secrets.env);
# no run record. An image older than `newsletter send` prints the old usage text: skipped, exit 0.
mode_newsletter() {
  if [[ ! -f "$APP_DIR/portal.env" ]]; then
    echo "run: mode=newsletter skipped reason=no_portal_env"
    finish 0
  fi
  resolve_tag
  lock 600
  echo "run: mode=newsletter app_tag=$TAG start"
  step newsletter-send portal no 1200 newsletter send
  if ((NEWSLETTER_PREDATES == 1)); then
    echo "run: mode=newsletter skipped reason=image_predates"
    finish 0
  fi
  if [[ -n "$NEWSLETTER_COUNTS" ]]; then
    echo "run: mode=newsletter $NEWSLETTER_COUNTS"
  elif [[ -n "$NEWSLETTER_OUTCOME" ]]; then
    echo "run: mode=newsletter $NEWSLETTER_OUTCOME"
  elif ((WORST == 0)); then
    # exit 0 and no result line at all: the run said nothing, which is itself the alarm (OB-419)
    echo "run: mode=newsletter result=none"
    WORST=1
  fi
  # one extra line for what the counts line leaves out: held started rows, dead addresses, the faulted store (exit unchanged)
  local detail=""
  if ((NEWSLETTER_STARTED > 0)); then detail+=" started=$NEWSLETTER_STARTED"; fi
  if ((NEWSLETTER_DEAD > 0)); then detail+=" dead=$NEWSLETTER_DEAD"; fi
  if [[ -n "$NEWSLETTER_STORE" ]]; then detail+=" $NEWSLETTER_STORE"; fi
  if [[ -n "$detail" ]]; then echo "run: mode=newsletter detail$detail"; fi
  finish "$WORST"
}

# people_word: validates the owner's enable file $APP_DIR/backup-people (content ignored; root-owned regular file, no group/other
# bits, not a symlink) and prints enabled|disabled|invalid. Only `enabled` lets mode_backup pass AI_DIGEST_BACKUP_PEOPLE=1, so
# guests.db and newsletter.db enter a snapshot only after the owner copied the new pull script (deploy/README.md § 17).
people_word() {
  local f="$APP_DIR/backup-people" owner=0
  if [[ -L "$f" ]]; then
    echo invalid
    return 0
  fi
  if [[ ! -e "$f" ]]; then
    echo disabled
    return 0
  fi
  if [[ ! -f "$f" ]]; then
    echo invalid
    return 0
  fi
  if [[ "$DRY_RUN" == 1 ]]; then
    owner="$EUID"
  fi
  if [[ -z "$(find "$f" -maxdepth 0 -user "$owner")" ]]; then
    echo invalid
    return 0
  fi
  if [[ -n "$(find "$f" -maxdepth 0 \( -perm -g=r -o -perm -g=w -o -perm -g=x -o -perm -o=r -o -perm -o=w -o -perm -o=x \))" ]]; then
    echo invalid
    return 0
  fi
  echo enabled
}

# publish_fail <reason>: removes the partial copy, then exit 3 (nothing published, no stamp).
PARTIAL=""
publish_fail() {
  if [[ -n "$PARTIAL" ]]; then
    rm -rf "$PARTIAL"
    PARTIAL=""
  fi
  die "publish refused: $1"
}

# publish_backup: the snapshot in staging was written by the uid-1000 engine container, so root treats it as untrusted
# (plan "Critical Implementation Details"): one real directory with a fixed name, only regular files and the two known
# directories, copied with cp -P into a root-owned partial directory, re-checked there, SHA256SUMS validated against the
# copied file set before sha256sum reads it, then renamed into backups/. Sets PUBLISHED to the name.
PUBLISHED=""
SNAP_FILE_RE='^(data/(ai-digest|chat|share|settings|usage|guests|newsletter)\.db|sources\.yaml|meta|SHA256SUMS|digest/[0-9]{4}-W[0-9]{2}\.md)$'
SUMS_LINE_RE='^[0-9a-f]{64}  (data/(ai-digest|chat|share|settings|usage|guests|newsletter)\.db|sources\.yaml|meta|digest/[0-9]{4}-W[0-9]{2}\.md)$'
publish_backup() {
  local stage="$APP_DIR/root/backup-staging" store="$APP_DIR/backups" entries src name rel l files listed
  [[ -d "$stage" && ! -L "$stage" ]] || publish_fail "no staging directory"
  entries="$(find "$stage" -mindepth 1 -maxdepth 1 | wc -l | tr -d ' ')"
  [[ "$entries" == 1 ]] || publish_fail "staging holds $entries entries, expected one snapshot"
  src="$(find "$stage" -mindepth 1 -maxdepth 1 | head -n 1)"
  name="${src##*/}"
  [[ "$name" =~ ^ai-digest-[0-9]{8}T[0-9]{6}Z$ ]] || publish_fail "staging entry name"
  [[ -d "$src" && ! -L "$src" ]] || publish_fail "staging entry is not a real directory"
  [[ ! -e "$store/$name" && ! -L "$store/$name" ]] || publish_fail "backups/$name exists"
  # Before the copy: only regular files and directories (a FIFO or device would block cp), then only the fixed names.
  [[ -z "$(find "$src" -mindepth 1 ! -type f ! -type d | head -n 1)" ]] || publish_fail "a staged entry is not a regular file"
  while IFS= read -r rel; do
    [[ "$rel" == data || "$rel" == digest ]] || publish_fail "unexpected staged directory"
  done < <(cd "$src" && find . -mindepth 1 -type d | sed 's|^\./||')
  while IFS= read -r rel; do
    [[ "$rel" =~ $SNAP_FILE_RE ]] || publish_fail "unexpected staged file"
  done < <(cd "$src" && find . -mindepth 1 -type f | sed 's|^\./||')
  umask 077
  PARTIAL="$(mktemp -d "$store/.partial.XXXXXX")" || publish_fail "partial directory"
  cp -PR "$src/." "$PARTIAL/" || publish_fail "copy failed"
  # After the copy: the destination again holds only regular files and directories (a swapped-in link would show here).
  [[ -z "$(find "$PARTIAL" -mindepth 1 ! -type f ! -type d | head -n 1)" ]] || publish_fail "a copied entry is not a regular file"
  # Names are read line by line below, so a newline (or any byte outside the fixed set's alphabet) would split one name
  # into several allowed ones; checked on the root-owned copy, which uid 1000 can no longer rename.
  [[ -z "$(LC_ALL=C find "$PARTIAL" -mindepth 1 -name '*[!A-Za-z0-9._-]*' | head -n 1)" ]] ||
    publish_fail "a copied name has a character outside the fixed set"
  while IFS= read -r rel; do
    [[ "$rel" == data || "$rel" == digest ]] || publish_fail "unexpected copied directory"
  done < <(cd "$PARTIAL" && find . -mindepth 1 -type d | sed 's|^\./||')
  files="$(cd "$PARTIAL" && find . -mindepth 1 -type f | sed 's|^\./||' | grep -vx SHA256SUMS | sort || true)"
  [[ -f "$PARTIAL/SHA256SUMS" && -f "$PARTIAL/data/ai-digest.db" && -f "$PARTIAL/sources.yaml" && -f "$PARTIAL/meta" ]] ||
    publish_fail "a required file is missing"
  # SHA256SUMS is data the uid-1000 tree chose: every line is a fixed shape and the names are exactly the copied files.
  listed=""
  while IFS= read -r l || [[ -n "$l" ]]; do
    [[ "$l" =~ $SUMS_LINE_RE ]] || publish_fail "SHA256SUMS line is not in the fixed shape"
    listed="${listed}${l:66}"$'\n'
  done <"$PARTIAL/SHA256SUMS"
  listed="$(printf '%s' "$listed" | sort)"
  [[ "$listed" == "$files" ]] || publish_fail "SHA256SUMS does not list exactly the copied files"
  (cd "$PARTIAL" && sha256sum -c --strict SHA256SUMS >/dev/null 2>&1) || publish_fail "checksum mismatch"
  find "$PARTIAL" -type d -exec chmod 750 {} +
  find "$PARTIAL" -type f -exec chmod 640 {} +
  if [[ "$DRY_RUN" != 1 ]]; then
    chown -R root:ad-backup "$PARTIAL" || publish_fail "chown failed"
  fi
  mv "$PARTIAL" "$store/$name" || publish_fail "rename failed"
  PARTIAL=""
  rm -rf "$src"
  PUBLISHED="$name"
}

# prune_backups: keeps the newest 7 snapshot directories (the stamp in the name sorts by time); other names are left alone.
prune_backups() {
  local n=0 d
  while IFS= read -r d; do
    n=$((n + 1))
    if ((n > 7)); then
      rm -rf "${APP_DIR:?}/backups/$d"
    fi
  done < <(find "$APP_DIR/backups" -mindepth 1 -maxdepth 1 -type d -name 'ai-digest-????????T??????Z' -exec basename {} \; | sort -r)
  KEPT="$(find "$APP_DIR/backups" -mindepth 1 -maxdepth 1 -type d -name 'ai-digest-????????T??????Z' | wc -l | tr -d ' ')"
}
KEPT=0

mode_backup() {
  resolve_tag
  RUN_STARTED="$(date +%s)"
  lock 600
  [[ -d "$APP_DIR/backups" && ! -L "$APP_DIR/backups" ]] || die "missing $APP_DIR/backups (deploy/README.md § 17)"
  # Leftovers of a killed publish; only this mode sweeps them (the shared lock() stays as it was).
  find "$APP_DIR/backups" -mindepth 1 -maxdepth 1 -name '.partial.*' -exec rm -rf {} +
  echo "run: mode=backup app_tag=$TAG start"
  # usage.db is opted in here and nowhere else: an image or a wrapper without the flag leaves it out of the snapshot.
  STEP_EXTRA_ENV=(-e AI_DIGEST_BACKUP_USAGE=1)
  # guests.db and newsletter.db follow the owner's enable file (people_word); without it the snapshot is exactly today's.
  local people
  people="$(people_word)"
  echo "run: mode=backup people=$people"
  if [[ "$people" == enabled ]]; then
    STEP_EXTRA_ENV+=(-e AI_DIGEST_BACKUP_PEOPLE=1)
  fi
  step backup no no 300 backup
  STEP_EXTRA_ENV=()
  if ((LAST_RC != 0)); then
    finish "$WORST"
  fi
  publish_backup
  prune_backups
  echo "run: mode=backup published=$PUBLISHED kept=$KEPT"
  STAMP_TMP="$(mktemp "$APP_DIR/.stamp.XXXXXX")" || die "stamp file failed"
  printf '%s\n' "$(date +%s)" >"$STAMP_TMP" || die "stamp write failed"
  place_stamp "$STAMP_TMP" "$APP_DIR/last-backup-ok" || die "stamp move failed"
  STAMP_TMP=""
  # A store newer than the image (after a rollback) is left out of the snapshot: published and stamped, but never silent.
  if [[ -n "$BACKUP_SKIPPED" ]]; then
    echo "run: mode=backup skipped=$BACKUP_SKIPPED reason=too_new alert=yes"
    RUN_REASONS="backup-too-new"
    finish 2
  fi
  finish "$WORST"
}

# mode_portal: one long-running container, no lock. Least privilege: it reads only portal.env (never secrets.env) and
# writes only its own state dir (portal.db, disposable and not backed up). It sees the engine root read-only at /srv/engine;
# only root/data is read-write on top (the portal's engine handle is read-only by code, not by privilege: the runbook's
# § 16 names the blast radius). It never mounts secrets.env, the stamps or $APP_DIR itself.
mode_portal() {
  local health_js='const fs=require("fs"),f="/tmp/hc";const done=ok=>{if(ok){fs.writeFileSync(f,"0");process.exit(0)}let n;try{n=+fs.readFileSync(f)+1}catch{process.exit(1)}fs.writeFileSync(f,""+n);if(n>=3)for(const d of fs.readdirSync("/proc"))try{const s=fs.readFileSync("/proc/"+d+"/stat","utf8");if(d!=="1"&&s.slice(s.lastIndexOf(")")+2).split(" ")[1]==="1"){try{fs.writeFileSync("/proc/1/fd/2","portal: health-kill pid="+d+" failures="+n+"\n")}catch{}process.kill(+d,"SIGKILL")}}catch{}process.exit(1)};fetch("http://127.0.0.1:3000/api/health",{signal:AbortSignal.timeout(4000)}).then(r=>done(r.ok),()=>done(false))'
  resolve_tag
  [[ -f "$APP_DIR/portal.env" ]] || die "missing $APP_DIR/portal.env (deploy/README.md § 16)"
  [[ ! -L "$APP_DIR/portal-state" ]] || die "$APP_DIR/portal-state is a symlink"
  [[ -d "$APP_DIR/root/data" && ! -L "$APP_DIR/root/data" ]] || die "$APP_DIR/root/data is missing or a symlink"
  if [[ "$DRY_RUN" == 1 ]]; then
    install -d -m 0700 "$APP_DIR/portal-state"
  else
    install -d -o 1000 -g 1000 -m 0700 "$APP_DIR/portal-state" || die "cannot create $APP_DIR/portal-state"
  fi
  # Manual runs (S-08, runbook § 18): the spool is mounted only when manual/ is a root-owned real directory (the installer
  # creates it); state/ is then read-only for the portal and only requests/ is writable. Otherwise no mount and the portal
  # shows "not installed". A symlink is refused like portal-state.
  local manual_state="absent" uid_root=0
  local -a manual_mounts=()
  if [[ "$DRY_RUN" == 1 ]]; then
    uid_root="$(id -u)"
  fi
  [[ ! -L "$APP_DIR/manual" ]] || die "$APP_DIR/manual is a symlink"
  if [[ -d "$APP_DIR/manual" && -d "$APP_DIR/manual/requests" && ! -L "$APP_DIR/manual/requests" &&
    -n "$(find "$APP_DIR/manual" -maxdepth 0 -user "$uid_root")" ]]; then
    manual_state="mounted"
    manual_mounts=(-v "$APP_DIR/manual:/srv/manual:ro" -v "$APP_DIR/manual/requests:/srv/manual/requests")
  fi
  run docker rm -f ai-digest-portal >/dev/null 2>&1 || true
  local -a args=(docker run --name ai-digest-portal "${PORTAL_FLAGS[@]}" -p 127.0.0.1:3100:3000
    --env-file "$APP_DIR/portal.env" -v "$APP_DIR/portal-state:/srv/ai-digest/data/portal"
    -v "$APP_DIR/root:/srv/engine:ro" -v "$APP_DIR/root/data:/srv/engine/data"
    ${manual_mounts[@]+"${manual_mounts[@]}"}
    --health-cmd "node -e '$health_js'" --health-interval 30s --health-start-period 20s --health-start-interval 2s
    --health-timeout 5s --health-retries 3 "$IMAGE:$TAG" server.js)
  echo "portal: start tag=$TAG manual=$manual_state"
  if [[ "$DRY_RUN" == 1 ]]; then
    run "${args[@]}"
    finish 0
  fi
  # No --rm: a stopped container keeps its state until ExecStopPost (`portal-stopped`) has read why it stopped and
  # removed it. health_js writes a `portal: health-kill` line to the container's stderr (PID 1's fd 2, which the
  # docker client relays to the journal) before the SIGKILL.
  # health_js: a hung server is killed by its own health command (3 failures in a row after the first success), so the
  # container exits 137 and systemd restarts the unit with one alert mail; --init keeps PID 1 off the server and makes
  # the server the only child of PID 1, which is how health_js finds it (stat ppid, never cmdline: Next's process.title
  # rewrites it natively).
  # exec replaces the shell: docker run proxies SIGTERM, and the exit code is the container's.
  FINISHED=1
  exec "${args[@]}"
}

# mode_portal_stopped: ExecStopPost of the portal unit. Reads, in ONE inspect, why the container stopped (the container is
# still there: mode_portal runs it without --rm), prints one fixed line from checked values, then removes it. Always exit 0.
# Bounded: inspect under timeout 5 and rm under timeout 10 (15 s), inside the unit's TimeoutStopSec=20.
mode_portal_stopped() {
  local out st="" code="" oom="" streak="" res="${SERVICE_RESULT:-}"
  out="$(run timeout 5 docker inspect -f '{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Health.FailingStreak}}' ai-digest-portal 2>/dev/null || true)"
  out="${out%%$'\n'*}"
  read -r st code oom streak <<<"$out" || true
  if [[ "$st" == running ]]; then
    code=running
  elif [[ "$st" != exited && "$st" != dead && "$st" != created ]]; then
    code=unknown
  fi
  [[ "$code" == running || "$code" =~ ^[0-9]{1,3}$ ]] || code=unknown
  [[ "$oom" == true || "$oom" == false ]] || oom=unknown
  [[ "$streak" =~ ^[0-9]{1,6}$ ]] || streak=unknown
  [[ "$res" =~ ^[a-z-]{1,32}$ ]] || res=unknown
  echo "portal: stopped exit=$code oom=$oom health_streak=$streak result=$res"
  run timeout 10 docker rm -f ai-digest-portal >/dev/null 2>&1 || true
  finish 0
}

# timer_line <unit>: prints the state line `run: mode=$MODE timer=<unit> enabled=<w> active=<w>` (the `run: mode=` prefix is
# what `ssh ad-ops runs` keeps); returns non-zero unless the timer is enabled and active. An empty `is-enabled` answer is
# `unknown` (systemctl-unknown once per run), never a verdict on the timer itself.
timer_line() {
  local ac
  unit_enabled "$1"
  ac="$(systemctl is-active "$1" 2>/dev/null || true)"
  echo "run: mode=$MODE timer=$1 enabled=$UNIT_EN active=${ac:-unknown}"
  [[ "$UNIT_EN" == unknown ]] && return 0
  [[ "$UNIT_EN" == enabled && "$ac" == active ]]
}

# stamp_line <file> <label> <max hours> <owner>: prints `run: mode=$MODE <label>=<N>h[ stale]|missing|invalid`; returns
# non-zero unless the file is a regular, non-symlink, one-line epoch owned by <owner> and at most <max hours> old.
# The daily stamp (written only by mode_daily) is `last-daily-ok`, label daily_ok, 48 h, root.
stamp_line() {
  local f="$1" label="$2" maxh="$3" owner="$4" line="" now age
  if [[ -L "$f" ]]; then
    echo "run: mode=$MODE $label=invalid"
    return 1
  fi
  if [[ ! -e "$f" ]]; then
    echo "run: mode=$MODE $label=missing"
    return 1
  fi
  if [[ "$DRY_RUN" == 1 ]]; then
    owner="$EUID"
  fi
  if [[ ! -f "$f" || -z "$(find "$f" -maxdepth 0 -user "$owner")" ]]; then
    echo "run: mode=$MODE $label=invalid"
    return 1
  fi
  {
    IFS= read -r line || true
    if IFS= read -r _; then
      line=""
    fi
  } <"$f"
  now="$(date +%s)"
  if [[ ! "$line" =~ ^[0-9]{1,12}$ ]] || ((line > now + 300)); then
    echo "run: mode=$MODE $label=invalid"
    return 1
  fi
  age=$((now - line))
  if ((age > maxh * 3600)); then
    echo "run: mode=$MODE $label=$((age / 3600))h stale"
    return 1
  fi
  echo "run: mode=$MODE $label=$((age / 3600))h"
}

# portal_line: the portal is watched only once the maintainer enabled its unit (runbook § 16). Prints one line from fixed
# sets (never raw output) and returns non-zero unless the unit is active, the container healthy and on this deploy's
# image. While the unit is activating or the health is `starting` it re-reads every 5 s, at most 12 times.
portal_line() {
  local out en ac health img i
  unit_enabled ai-digest-portal.service
  en="$UNIT_EN"
  PORTAL_UNIT_EN="$en"
  if [[ "$en" == unknown ]]; then
    # systemctl said nothing: mode_check reports systemctl-unknown once, this is not a verdict on the portal.
    echo "run: mode=check portal=unknown"
    return 0
  fi
  if [[ "$en" != enabled ]]; then
    # A portal.env left behind means the portal was set up and then disabled: an alarm until the maintainer removes it
    # (runbook § 16 retirement).
    if [[ -e "$APP_DIR/portal.env" || -L "$APP_DIR/portal.env" ]]; then
      echo "run: mode=check portal=not-enabled after-setup"
      check_fail portal-after-setup
    else
      echo "run: mode=check portal=not-enabled"
    fi
    return 0
  fi
  for ((i = 0; ; i++)); do
    out="$(systemctl is-active ai-digest-portal.service 2>/dev/null || true)"
    ac="${out%%$'\n'*}"
    case "$ac" in active | inactive | failed | activating) ;; *) ac=other ;; esac
    out="$(run docker inspect -f '{{.State.Health.Status}}' ai-digest-portal 2>/dev/null || true)"
    health="${out%%$'\n'*}"
    case "$health" in healthy | starting | unhealthy) ;; *) health=none ;; esac
    if { [[ "$ac" == activating || "$health" == starting ]]; } && ((i < 12)); then
      run sleep 5
      continue
    fi
    break
  done
  out="$(run docker inspect -f '{{.Config.Image}}' ai-digest-portal 2>/dev/null || true)"
  img="${out%%$'\n'*}"
  if [[ -z "$img" ]]; then
    img=none
  elif [[ "$img" == "$IMAGE:$TAG" ]]; then
    img=current
  else
    img=other
  fi
  local ready=unknown problems=unknown
  PORTAL_ENGINE_DB=unknown
  PORTAL_RUNS_DB=unknown
  PORTAL_CHAT_DB=unknown
  PORTAL_SHARE_DB=unknown
  PORTAL_SETTINGS_DB=unknown
  PORTAL_USAGE_DB=unknown
  PORTAL_PLAN_DB=unknown
  PORTAL_GUESTS_DB=unknown
  PORTAL_NEWSLETTER_DB=unknown
  PORTAL_EDITIONS_DB=unknown
  PORTAL_DEMO_DB=unknown
  PORTAL_CHAT_REASON=unknown
  PORTAL_CHAT_BIN=unknown
  PORTAL_LANDING=none
  PORTAL_READY=unknown
  PORTAL_ACTIVE="$ac"
  if [[ "$ac" == active && "$health" == healthy && "$img" == current ]]; then
    portal_ready
  fi
  echo "run: mode=check portal=enabled active=$ac health=$health image=$img ready=$ready problems=$problems"
  if [[ "$ready" != unknown ]]; then
    echo "run: mode=check engine_db=$PORTAL_ENGINE_DB runs_db=$PORTAL_RUNS_DB chat_db=$PORTAL_CHAT_DB share_db=$PORTAL_SHARE_DB chat_reason=$PORTAL_CHAT_REASON chat_bin=$PORTAL_CHAT_BIN settings_db=$PORTAL_SETTINGS_DB usage_db=$PORTAL_USAGE_DB"
    echo "run: mode=check plan_db=$PORTAL_PLAN_DB guests_db=$PORTAL_GUESTS_DB newsletter_db=$PORTAL_NEWSLETTER_DB editions_db=$PORTAL_EDITIONS_DB"
    echo "run: mode=check demo_db=$PORTAL_DEMO_DB"
  else
    PORTAL_ENGINE_DB=unknown
    PORTAL_RUNS_DB=unknown
    PORTAL_CHAT_DB=unknown
    PORTAL_SHARE_DB=unknown
    PORTAL_SETTINGS_DB=unknown
    PORTAL_USAGE_DB=unknown
    PORTAL_PLAN_DB=unknown
    PORTAL_GUESTS_DB=unknown
    PORTAL_NEWSLETTER_DB=unknown
    PORTAL_EDITIONS_DB=unknown
    PORTAL_DEMO_DB=unknown
    PORTAL_CHAT_REASON=unknown
    PORTAL_CHAT_BIN=unknown
  fi
  PORTAL_READY="$ready"
  # landing-gates F10: `/` is read only while readiness answered on the current image (yes|no), never on an unknown one.
  if [[ "$img" == current && ( "$ready" == yes || "$ready" == no ) ]]; then
    portal_landing
    echo "run: mode=check portal_landing=$PORTAL_LANDING"
  fi
  # `unsupported` (an image without the readiness route) is no longer accepted: the portal is enabled and must answer.
  [[ "$ac" == active && "$health" == healthy && "$img" == current && "$ready" == yes ]]
}

# portal_url_line (OB-416): the host of the portal's PORTAL_PUBLIC_URL must be a domain Caddy serves, else the forms, the
# confirmations and the list mail's List-Unsubscribe link point nowhere. Prints one line from fixed words, never a host:
# `run: mode=check portal_url=<ok|mismatch|unknown|not-enabled>[ cause=<site_file|dropin|exec|parse>]`; returns non-zero
# only for `mismatch`. Every parse miss is `unknown`, never `mismatch` (a wrong guess must not alarm daily). The site
# address list is the first line of the site file that is neither blank nor a comment, up to its opening `{`; the list
# `{$AI_DIGEST_PORTAL_DOMAIN}` is read from the Environment= line of the Caddy drop-in.
portal_url_line() {
  local en="${PORTAL_UNIT_EN:-unknown}" ac="${PORTAL_ACTIVE:-none}"
  local host_re='^[a-z0-9.-]{1,253}(:[0-9]{1,5})?$'
  # shellcheck disable=SC2016 # a regex, not an expansion
  local placeholder_re='^\{\$AI_DIGEST_PORTAL_DOMAIN\}[[:space:]]*\{'
  local first="" l="" head="" a="" out="" phost="" v="" served=() item="" word=mismatch
  if [[ "$en" == unknown ]]; then return 0; fi
  if [[ "$en" != enabled ]]; then
    echo "run: mode=check portal_url=not-enabled"
    return 0
  fi
  if [[ "$ac" != active ]]; then
    echo "run: mode=check portal_url=unknown cause=exec"
    return 0
  fi
  if [[ ! -f "$CADDY_SITE_FILE" || ! -r "$CADDY_SITE_FILE" ]]; then
    echo "run: mode=check portal_url=unknown cause=site_file"
    return 0
  fi
  while IFS= read -r l || [[ -n "$l" ]]; do
    l="${l#"${l%%[![:space:]]*}"}"
    if [[ -z "$l" || "${l:0:1}" == "#" ]]; then continue; fi
    first="$l"
    break
  done <"$CADDY_SITE_FILE"
  if [[ "$first" =~ $placeholder_re ]]; then
    if [[ ! -f "$CADDY_DROPIN" || ! -r "$CADDY_DROPIN" ]]; then
      echo "run: mode=check portal_url=unknown cause=dropin"
      return 0
    fi
    v=""
    while IFS= read -r l || [[ -n "$l" ]]; do
      l="${l#"${l%%[![:space:]]*}"}"
      if [[ "$l" == Environment=* ]]; then
        l="${l#Environment=}"
        l="${l//\"/}"
        if [[ "$l" == AI_DIGEST_PORTAL_DOMAIN=* ]]; then v="${l#AI_DIGEST_PORTAL_DOMAIN=}"; fi
      fi
    done <"$CADDY_DROPIN"
    if [[ -z "$v" ]]; then
      echo "run: mode=check portal_url=unknown cause=dropin"
      return 0
    fi
    served=("$v")
  else
    if [[ -z "$first" || "$first" != *"{"* || "${first:0:1}" == "{" ]]; then
      echo "run: mode=check portal_url=unknown cause=parse"
      return 0
    fi
    head="${first%%\{*}"
    head="${head//,/ }"
    for a in $head; do served+=("$a"); done
    if ((${#served[@]} == 0)); then
      echo "run: mode=check portal_url=unknown cause=parse"
      return 0
    fi
  fi
  # Normalise every served address: lower case, optional https:// and :443 dropped; any that is not a plain host is a parse miss.
  local norm=()
  for item in "${served[@]}"; do
    item="$(printf '%s' "$item" | tr '[:upper:]' '[:lower:]')"
    item="${item#https://}"
    item="${item%:443}"
    if ! [[ "$item" =~ $host_re ]]; then
      echo "run: mode=check portal_url=unknown cause=parse"
      return 0
    fi
    norm+=("$item")
  done
  out="$(run timeout 15 docker exec ai-digest-portal node -e 'try{process.stdout.write(new URL(process.env.PORTAL_PUBLIC_URL).host)}catch(e){}' 2>/dev/null)" || out=""
  phost="${out%%$'\n'*}"
  phost="$(printf '%s' "${phost:0:260}" | tr '[:upper:]' '[:lower:]')"
  phost="${phost%:443}"
  if ! [[ "$phost" =~ $host_re ]]; then
    echo "run: mode=check portal_url=unknown cause=exec"
    return 0
  fi
  for item in "${norm[@]}"; do
    if [[ "$item" == "$phost" ]]; then word=ok; fi
  done
  echo "run: mode=check portal_url=$word"
  [[ "$word" == ok ]]
}

# portal_landing: sets `PORTAL_LANDING` (ok|predates|no_marker|shared_cache|status_<n>|unknown) from what a visitor without a
# session gets at `/`, computed inside the container by a fixed JS text (no interpolation, no cookie, loopback). The text is
# byte-identical to the one in deploy/ops/ad-ops-root (pinned by deploy/systemd/ai-digest-run.test.ts). Only the word leaves
# the container; here it is re-validated, else `unknown` (a timeout, an exit != 0, no node, hostile stdout).
portal_landing() {
  # shellcheck disable=SC2016 # JavaScript, not shell
  local landing_js='fetch("http://127.0.0.1:3000/",{redirect:"manual",signal:AbortSignal.timeout(10000)}).then(async r=>{const n=`<a class="login" href="/login"><span>Zaloguj</span>`;let w;if(r.status!==200){w="status_"+r.status}else{const t=(r.headers.get("cache-control")||"").toLowerCase().split(",").map(x=>x.trim());const bad=t.some(x=>x==="public"||x.startsWith("s-maxage")||(x.startsWith("max-age")&&x!=="max-age=0"));if(!t.includes("private")||!t.includes("no-store")||bad){w="shared_cache"}else{w=(await r.text()).includes(n)?"ok":"no_marker"}}if(w!=="ok"){let s=false;try{s=require("fs").readFileSync(".next/server/app/landing.html","utf8").includes(n)}catch(e){}if(!s)w="predates"}process.stdout.write(w)},()=>process.exit(1))'
  local out="" word="" rc=0
  PORTAL_LANDING=unknown
  out="$(run timeout 15 docker exec ai-digest-portal node -e "$landing_js" 2>/dev/null)" || rc=$?
  ((rc == 0)) || return 0
  word="${out:0:64}"
  word="${word%%$'\n'*}"
  [[ "$word" =~ ^(ok|predates|no_marker|shared_cache|unknown|status_[0-9]{3})$ ]] && PORTAL_LANDING="$word"
  return 0
}

# portal_ready: sets `ready` (yes|no|unknown|unsupported) and `problems` (none|unknown|a comma list) in portal_line's scope from the
# portal's own readiness route, read inside the container with the SMTP check (?smtp=1, daily since the check runs every morning); the fetch prints
# `http=<status>` first, and http 401/404 with no `ready=` line is `unsupported` (an image without the route). The parser is
# bound to deploy/ops/ad-ops-root by the shared fixtures in deploy/readiness-fixtures.ts. Only fixed words reach
# the line: config names (^[A-Z][A-Z0-9_]*$), `db=<code>` and `smtp=<code>`; any other text is dropped. Readiness is
# reported here, never part of the health command (liveness does not depend on it).
portal_ready() {
  # shellcheck disable=SC2016 # JavaScript, not shell
  local js='fetch("http://127.0.0.1:3000/api/health/ready?smtp=1",{signal:AbortSignal.timeout(45000)}).then(r=>r.text().then(t=>process.stdout.write("http="+r.status+"\n"+t)),()=>process.exit(1))'
  local body="" l item names="" list=() n http=""
  body="$(run timeout 50 docker exec ai-digest-portal node -e "$js" 2>/dev/null | head -c 4000 || true)"
  local seen_ready=""
  [[ "${body%%$'\n'*}" =~ ^http=([0-9]{3})$ ]] && http="${BASH_REMATCH[1]}"
  while IFS= read -r l; do
    case "$l" in
      ready=yes) seen_ready=yes ;;
      ready=no) seen_ready=no ;;
      "config=invalid problems="*)
        IFS=, read -ra list <<<"${l#config=invalid problems=}"
        for n in "${list[@]}"; do
          [[ "$n" =~ ^[A-Z][A-Z0-9_]{0,63}$ ]] && names="${names:+$names,}$n"
        done
        ;;
      db=*)
        item="${l#db=}"
        item="${item%% *}"
        if [[ "$item" != ok && "$item" =~ ^[A-Za-z_]{1,32}$ ]]; then names="${names:+$names,}db=$item"; fi
        ;;
      engine_db=* | runs_db=*)
        # informational lines of the readiness route: the first word only, a plain word or `other`; the alarm is the check's
        item="${l#*=}"
        item="${item%% *}"
        [[ "$item" =~ ^[A-Za-z_]{1,32}$ ]] || item=other
        if [[ "$l" == engine_db=* ]]; then PORTAL_ENGINE_DB="$item"; else PORTAL_RUNS_DB="$item"; fi
        ;;
      chat_db=* | share_db=* | settings_db=* | usage_db=* | plan_db=* | guests_db=* | newsletter_db=* | editions_db=* | demo_db=*)
        # informational: the first word only (`absent`, `ok`, `write_fault`, a db word), anything else is `other`; the alarm is the check's
        item="${l#*=}"
        item="${item%% *}"
        [[ "$item" =~ ^[A-Za-z_]{1,32}$ ]] || item=other
        case "$l" in
          chat_db=*) PORTAL_CHAT_DB="$item" ;;
          share_db=*) PORTAL_SHARE_DB="$item" ;;
          settings_db=*) PORTAL_SETTINGS_DB="$item" ;;
          plan_db=*) PORTAL_PLAN_DB="$item" ;;
          guests_db=*) PORTAL_GUESTS_DB="$item" ;;
          newsletter_db=*) PORTAL_NEWSLETTER_DB="$item" ;;
          editions_db=*) PORTAL_EDITIONS_DB="$item" ;;
          demo_db=*) PORTAL_DEMO_DB="$item" ;;
          *) PORTAL_USAGE_DB="$item" ;;
        esac
        ;;
      chat=*)
        # informational: `chat=<mode> [reason=<word>] bin=<word>`; a line without `bin=` (an older image) stays unknown
        if [[ "$l" =~ \ reason=([A-Za-z_]{1,32})( |$) ]]; then PORTAL_CHAT_REASON="${BASH_REMATCH[1]}"; else PORTAL_CHAT_REASON=none; fi
        if [[ "$l" =~ \ bin=([A-Za-z_]{1,32})( |$) ]]; then PORTAL_CHAT_BIN="${BASH_REMATCH[1]}"; else PORTAL_CHAT_BIN=unknown; fi
        ;;
      smtp=*)
        item="${l#smtp=}"
        if [[ "$l" =~ \ code=([A-Za-z0-9_]{1,32})( |$) ]]; then item="${BASH_REMATCH[1]}"; else item="${item%% *}"; fi
        if [[ "$item" != ok && "$item" != skipped && "$item" =~ ^[A-Za-z0-9_]{1,32}$ ]]; then names="${names:+$names,}smtp=$item"; fi
        ;;
    esac
  done <<<"$body"
  if [[ "$seen_ready" == yes ]]; then
    ready=yes
    problems="${names:-none}"
  elif [[ "$seen_ready" == no ]]; then
    ready=no
    problems="${names:-unknown}"
  elif [[ "$http" == 401 || "$http" == 404 ]]; then
    # An image without the readiness route (the proxy gate answers 401, the router 404): shown; the check alarms on it.
    ready=unsupported
    problems=none
  fi
}

# deploy_line: compares the image this run resolved with the newest sha the server ever deployed (the last valid line of
# $APP_DIR/deploy-history, written by ad-deploy-root; a rollback appends nothing). Prints one line from fixed words and
# 12-hex prefixes; returns 1 for `older` (production runs an image older than the newest deployed one) and 2 for `unknown`
# (no valid line: the older-image protection must not switch itself off), 0 for `current`.
deploy_line() {
  local newest=""
  if [[ -f "$APP_DIR/deploy-history" ]]; then
    newest="$(grep -E '^[0-9]{1,12} [0-9a-f]{40}$' "$APP_DIR/deploy-history" 2>/dev/null | tail -n 1 || true)"
    newest="${newest#* }"
  fi
  if [[ ! "$newest" =~ ^[0-9a-f]{40}$ ]]; then
    echo "run: mode=check deploy=unknown"
    return 2
  fi
  if [[ "$newest" == "$TAG" ]]; then
    echo "run: mode=check deploy=current app_tag=${TAG:0:12}"
    return 0
  fi
  echo "run: mode=check deploy=older app_tag=${TAG:0:12} newest=${newest:0:12}"
  return 1
}

# check_fail <token>: one liveness failure (the token is recorded with the run, from a fixed vocabulary).
check_fail() {
  RUN_REASONS="${RUN_REASONS:+$RUN_REASONS,}$1"
}

# portal_lost_store <name> <word>: stamp `$APP_DIR/<name>-configured` on `ok`; `absent` with that stamp (a regular
# non-symlink file) is the reason `<name>-lost`. Any other word leaves the stamp alone.
portal_lost_store() {
  local f="$APP_DIR/$1-configured"
  case "$2" in
    ok) write_stamp "$f" ;;
    absent)
      if [[ -f "$f" && ! -L "$f" ]]; then check_fail "$1-lost"; fi
      ;;
  esac
}

# record_failed_line: fails (and prints `record=failed-recent`) while $APP_DIR/last-record-failed, written by a record_run
# that failed, holds an epoch under 7 days old; an absent, malformed or older stamp prints nothing and passes.
record_failed_line() {
  local f="$APP_DIR/last-record-failed" line="" now
  [[ -f "$f" && ! -L "$f" ]] || return 0
  IFS= read -r line <"$f" || true
  [[ "$line" =~ ^[0-9]{1,12}$ ]] || return 0
  now="$(date +%s)"
  if ((line + 7 * 86400 > now)); then
    echo "run: mode=check record=failed-recent"
    return 1
  fi
  return 0
}

# manual_path_line: `run: mode=check manual_path=<word> active=<word> result=<word> orphan=<yes|no>` for ai-digest-manual.path
# (S-08): each word is the first line of systemctl's own answer, kept only as ^[a-z-]{1,32}$ (else `other`, nothing printed
# is `unknown`); orphan=yes when manual/requests holds a request NAME (nothing is opened) older than NOT_PICKED_UP_SECONDS
# (the portal's own bound, deploy/manual-fixtures.ts). Returns non-zero when the unit is enabled but not active, or is not
# enabled while an orphan waits, or when it is enabled and active but the oldest request is over ACTIVE_ORPHAN_SECONDS (an
# unset-up server with an empty spool stays quiet; an empty systemctl answer is reported as systemctl-unknown, not here).
manual_path_line() {
  local en ac re orphan=no oldest=0 d="$APP_DIR/manual/requests" p n now age
  unit_enabled ai-digest-manual.path
  en="$UNIT_EN"
  ac="$(systemctl show -p ActiveState --value ai-digest-manual.path 2>/dev/null || true)"
  re="$(systemctl show -p Result --value ai-digest-manual.path 2>/dev/null || true)"
  # `en` is already a word of unit_enabled; the two show reads get the same treatment here.
  ac="${ac%%$'\n'*}"
  re="${re%%$'\n'*}"
  for p in ac re; do
    n="${!p}"
    if [[ -z "$n" ]]; then
      printf -v "$p" '%s' unknown
    elif [[ ! "$n" =~ ^[a-z-]{1,32}$ ]]; then
      printf -v "$p" '%s' other
    fi
  done
  if [[ -d "$d" && ! -L "$d" ]]; then
    now="$(date +%s)"
    while IFS= read -r -d '' p; do
      n="${p##*/}"
      if [[ -f "$p" && ! -L "$p" && "$n" =~ $MANUAL_REQ_RE ]] && ((now - 10#${BASH_REMATCH[2]} > NOT_PICKED_UP_SECONDS)); then
        orphan=yes
        age=$((now - 10#${BASH_REMATCH[2]}))
        if ((age > oldest)); then oldest=$age; fi
      fi
    done < <(find -P "$d" -mindepth 1 -maxdepth 1 -print0 2>/dev/null)
  fi
  echo "run: mode=check manual_path=$en active=$ac result=$re orphan=$orphan"
  if [[ "$en" == unknown ]]; then
    # systemctl said nothing: mode_check reports systemctl-unknown once (unit_enabled set the flag), not a verdict on the unit.
    return 0
  elif [[ "$en" == enabled ]]; then
    [[ "$ac" == active ]] || return 1
    # Active serves an orphan itself; only a request that outlived a running service's own timeout alarms.
    [[ "$oldest" -le "$ACTIVE_ORPHAN_SECONDS" ]]
  else
    [[ "$orphan" != yes ]]
  fi
}

# check_previous <weekday>: the Monday-to-Thursday sent check about the previous ISO week (`previous=sent` when it was
# sent, else `missed`).
check_previous() {
  step check-sent-previous no no 120 check-sent --previous
  if ((LAST_RC != 0)); then
    if [[ "$CHECK_ORPHANED" == yes ]]; then check_fail edition-orphaned; else check_fail "check-sent-previous-exit$LAST_RC"; fi
  fi
  if ((LAST_RC == 0)); then
    echo "run: mode=check previous=sent"
  elif [[ "$CHECK_ORPHANED" == yes ]]; then
    echo "run: mode=check previous=orphaned"
  elif ((LAST_RC == 1)); then
    echo "run: mode=check missed: started on weekday $1 after the Friday slot; previous week not sent; run build-digest and send by hand"
  fi
}

# mode_check: liveness (timers enabled and active, a fresh daily stamp) plus the sent check. Friday to Sunday it asks
# about the current week; Monday to Thursday only about the previous one (`previous=sent` when it was sent, else `missed`).
# Exit: the worst step exit, and at least 1 for any liveness failure. The lock makes it wait behind a running
# daily/friday: worst case 300 s lock + 120 s step + 30 s kill-after + 60 s portal wait (12 re-reads of 5 s) + 50 s
# readiness `docker exec` (timeout 50) = 560 s, plus the run record (record_run: rm 2 + run 12 + kill-after 3 + rm 3 = 20 s)
# = 580 s, plus the landing `docker exec` (timeout 15) = 595 s, plus the `newsletter check` step (timeout 30 + kill-after 30)
# = 655 s, plus the served-URL `docker exec` (timeout 15) = 670 s; the image inspect/rm and systemctl calls fill the last
# 110 s of the unit's TimeoutStartSec=13min (780 s); keep that sum when changing any number.
mode_check() {
  local wd backup_enabled deploy_rc=0 worst_before
  PORTAL_LANDING=none
  PORTAL_READY=unknown
  PORTAL_ENGINE_DB=unknown
  PORTAL_RUNS_DB=unknown
  PORTAL_CHAT_DB=unknown
  PORTAL_SHARE_DB=unknown
  PORTAL_SETTINGS_DB=unknown
  PORTAL_USAGE_DB=unknown
  PORTAL_PLAN_DB=unknown
  PORTAL_GUESTS_DB=unknown
  PORTAL_NEWSLETTER_DB=unknown
  PORTAL_EDITIONS_DB=unknown
  PORTAL_DEMO_DB=unknown
  PORTAL_CHAT_REASON=unknown
  PORTAL_CHAT_BIN=unknown
  resolve_tag
  RUN_STARTED="$(date +%s)"
  lock 300
  echo "run: mode=check app_tag=$TAG start"
  timer_line ai-digest-daily.timer || check_fail daily-timer
  timer_line ai-digest-friday.timer || check_fail friday-timer
  if tuesday_enabled; then timer_line ai-digest-tuesday.timer || check_fail tuesday-timer; fi
  stamp_line "$APP_DIR/last-daily-ok" daily_ok 48 0 || check_fail daily-stamp
  # One image runs the engine and the portal: the check alarms while production runs anything but the newest deployed sha.
  deploy_line || deploy_rc=$?
  case "$deploy_rc" in
    0) ;;
    1) check_fail older-image ;;
    *) check_fail deploy-unknown ;;
  esac
  # F-02: backup freshness counts only once the maintainer enabled the backup timer (the last setup step, runbook § 17).
  unit_enabled ai-digest-backup.timer
  backup_enabled="$UNIT_EN"
  if [[ "$backup_enabled" == unknown ]]; then
    :
  elif [[ "$backup_enabled" == enabled ]]; then
    timer_line ai-digest-backup.timer || check_fail backup-timer
    stamp_line "$APP_DIR/last-backup-ok" backup_ok 48 0 || check_fail backup-stamp
    stamp_line "$PULL_STAMP" pull_ok 72 ad-backup || check_fail pull-stamp
  else
    # A stamp left by an earlier backup or pull means the timer was set up and then disabled: that is an alarm.
    if [[ -e "$APP_DIR/last-backup-ok" || -L "$APP_DIR/last-backup-ok" || -e "$PULL_STAMP" || -L "$PULL_STAMP" ]]; then
      echo "run: mode=check backup=not-enabled after-setup"
      check_fail backup-after-setup
    else
      echo "run: mode=check backup=not-enabled"
    fi
  fi
  # OB-235: a store fault that outlasts 72 h (three nights) alarms; no stamp, no line.
  if [[ -e "$APP_DIR/settings-store-since" || -L "$APP_DIR/settings-store-since" ]]; then
    stamp_line "$APP_DIR/settings-store-since" settings_store_since 72 0 || check_fail settings-store-repeat
  fi
  # OB-252: the daily run could not read the portal journal since this stamp; 48 h of that is an alarm. No stamp, no line.
  if [[ -e "$APP_DIR/portal-errors-unknown-since" || -L "$APP_DIR/portal-errors-unknown-since" ]]; then
    stamp_line "$APP_DIR/portal-errors-unknown-since" portal_errors_unknown_since 48 0 || check_fail portal-errors-unknown
  fi
  manual_path_line || check_fail manual-path
  portal_line || check_fail portal
  portal_url_line || check_fail portal-url
  # After the last systemctl reader (portal_line included): every reader sets the flag, the token is named once.
  if [[ -n "$SYSTEMCTL_UNKNOWN" ]]; then check_fail systemctl-unknown; fi
  # A failing landing word is the image's; `predates` (no prerendered landing in the image) never alarms, and `unknown`
  # alarms only while readiness says yes (with ready=no the reason `portal` is already named).
  case "$PORTAL_LANDING" in
    status_* | shared_cache | no_marker) check_fail portal-landing ;;
    unknown) [[ "$PORTAL_READY" == yes ]] && check_fail portal-landing ;;
  esac
  [[ "$PORTAL_ENGINE_DB" == ok || "$PORTAL_ENGINE_DB" == unknown ]] || check_fail engine-db
  [[ "$PORTAL_RUNS_DB" == ok || "$PORTAL_RUNS_DB" == unknown ]] || check_fail runs-db
  # chat.db and share.db are created lazily: `absent` is normal, `DB_TOO_OLD` is a store the newer image will migrate.
  case "$PORTAL_CHAT_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail chat-db ;; esac
  case "$PORTAL_SHARE_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail share-db ;; esac
  case "$PORTAL_SETTINGS_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail settings-db ;; esac
  case "$PORTAL_USAGE_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail usage-db ;; esac
  case "$PORTAL_PLAN_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail plan-db ;; esac
  case "$PORTAL_GUESTS_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail guests-db ;; esac
  case "$PORTAL_NEWSLETTER_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail newsletter-db ;; esac
  case "$PORTAL_EDITIONS_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail editions-db ;; esac
  case "$PORTAL_DEMO_DB" in ok | absent | unknown | DB_TOO_OLD) ;; *) check_fail demo-db ;; esac
  # Lost stores (audit-m3-fixes OB-359): `ok` stamps a store that must exist once seen; `absent` after the stamp is the
  # store gone. Only guests, newsletter and demo (created by the first write, so a bare `absent` is normal before it);
  # `unknown` never alarms and never touches a stamp.
  portal_lost_store guests "$PORTAL_GUESTS_DB"
  portal_lost_store newsletter "$PORTAL_NEWSLETTER_DB"
  portal_lost_store demo "$PORTAL_DEMO_DB"
  # A set API key or a missing bundled binary is not fixed by the token; `no_token` is the quiet pre-token state.
  if [[ "$PORTAL_CHAT_REASON" == api_key || "$PORTAL_CHAT_BIN" == missing ]]; then check_fail chat-config; fi
  record_failed_line || check_fail record-failed
  # OB-426: did the latest sent edition reach the list? The step's own exit is a signal, never a fault of the check: WORST is
  # saved and restored around it, so only the reasons newsletter-missing and newsletter-partial (through RUN_REASONS) can raise the exit. A previous
  # image (`predates`), a busy or unreadable store and a timeout read as notices.
  worst_before="$WORST"
  step newsletter-check no no 30 newsletter check
  WORST="$worst_before"
  echo "run: mode=check newsletter_check=$NEWSLETTER_CHECK"
  if [[ "$NEWSLETTER_CHECK" == missing ]]; then check_fail newsletter-missing; fi
  if [[ "$NEWSLETTER_CHECK" == partial ]]; then check_fail newsletter-partial; fi
  wd="$(TZ=Europe/Warsaw date +%u)"
  case "$wd" in
    5 | 6 | 7)
      step check-sent no no 120 check-sent
      if ((LAST_RC != 0)); then
        if [[ "$CHECK_ORPHANED" == yes ]]; then check_fail edition-orphaned; else check_fail "check-sent-exit$LAST_RC"; fi
      fi
      ;;
    2 | 3 | 4)
      # With the Tuesday timer enabled the current week's Tuesday edition is the one that must be out; with it off this is
      # today's Monday-to-Thursday question about the previous week (plan-review F5: enable it Friday to Monday).
      if tuesday_enabled; then
        step check-sent-tuesday no no 120 check-sent --tuesday
        if ((LAST_RC != 0)); then check_fail "check-sent-tuesday-exit$LAST_RC"; fi
      else
        check_previous "$wd"
      fi
      ;;
    *)
      check_previous "$wd"
      ;;
  esac
  if [[ -n "$RUN_REASONS" && "$WORST" -lt 1 ]]; then
    WORST=1
  fi
  # The reasons line (src/core/run-notify-failure.ts CHECK_REASONS_LINE_RE) feeds „Powody:” of the check mail; a `die`
  # (lock busy) never reaches it.
  if [[ -n "$RUN_REASONS" ]]; then
    echo "run: mode=check alert=yes reasons=$RUN_REASONS"
  else
    echo "run: mode=check alert=no"
  fi
  finish "$WORST"
}

# fallback_image: sets TAG to the newest local image of this repository whose tag is 40 hex (docker lists newest first).
fallback_image() {
  local t=""
  t="$(run docker image ls --format '{{.Tag}}' "$IMAGE" 2>/dev/null | grep -E '^[0-9a-f]{40}$' | head -n 1 || true)"
  [[ -n "$t" ]] || die "no local engine image; no failure mail can be sent"
  TAG="$t"
  echo "run: mode=alert fallback image=$TAG ($1)"
}

# unit_state_line <unit>: `run: mode=alert unit=<unit> active=<word> result=<word> nrestarts=<n>` from systemd's own
# properties (one call each, the order of a multi-property --value answer is not promised); a value that is not a
# plain word or number becomes `other`. It is the first stdin line of the mail, so the end state reaches the journal text.
unit_state_line() {
  local a r n
  a="$(run systemctl show -p ActiveState --value "$1" 2>/dev/null || true)"
  r="$(run systemctl show -p Result --value "$1" 2>/dev/null || true)"
  n="$(run systemctl show -p NRestarts --value "$1" 2>/dev/null || true)"
  a="${a%%$'\n'*}"
  r="${r%%$'\n'*}"
  n="${n%%$'\n'*}"
  [[ "$a" =~ ^[a-z-]{1,32}$ ]] || a=other
  [[ "$r" =~ ^[a-z-]{1,32}$ ]] || r=other
  [[ "$n" =~ ^[0-9]{1,6}$ ]] || n=other
  echo "run: mode=alert unit=$1 active=$a result=$r nrestarts=$n"
}

# ---- manual (S-08) -------------------------------------------------------------------------------------------------------

# manual_write_state <state> <ended> <exit> <reason>: the one state line of the picked request, temp + mv inside state/.
manual_write_state() {
  local d="$APP_DIR/manual/state" tmp
  tmp="$d/.tmp.$$"
  printf 'id=%s kind=%s state=%s requested=%s started=%s ended=%s exit=%s reason=%s\n' \
    "$MANUAL_ID" "$MANUAL_KIND" "$1" "$MANUAL_REQUESTED" "$MANUAL_STARTED" "$2" "$3" "$4" >"$tmp" &&
    chmod 644 "$tmp" && mv -f "$tmp" "$d/$MANUAL_ID.state"
}

# manual_finish <state> <exit> <reason>: the terminal state first, only then the request name goes.
manual_finish() {
  manual_write_state "$1" "$(date +%s)" "$2" "$3"
  MANUAL_DONE=1
  rm -f -- "$MANUAL_REQ"
}

# manual_abort: die and the EXIT trap call it, so no exit path leaves a picked request without a terminal state.
manual_abort() {
  [[ "$MODE" == manual && -n "$MANUAL_ID" && "$MANUAL_DONE" == 0 ]] || return 0
  MANUAL_DONE=1
  manual_write_state failed "$(date +%s)" - wrapper 2>/dev/null || true
  rm -f -- "$MANUAL_REQ" 2>/dev/null || true
}

# manual_refuse <reason>: a refusal is a terminal state and a clean exit 0 (the unit succeeds; the portal shows the reason).
# Refusals are pruned like runs, so repeated refused clicks never grow state/ past MANUAL_KEEP pairs.
manual_refuse() {
  manual_finish refused - "$1"
  manual_prune
  echo "run: mode=manual kind=$MANUAL_KIND id=$MANUAL_ID refused reason=$1"
  finish 0
}

# manual_mask_cut: stdin (already stripped of escapes and control bytes) to stdout. Secret values of secrets.env (KEY=value
# lines, read line by line, never sourced; at least 8 characters, also without one pair of surrounding quotes) and URL
# userinfo become ***, only then are the line, line count and byte count cut. Bash builtins only: a value is never an
# argument of any process (root's argv is readable in /proc).
manual_mask_cut() {
  local -a secrets=()
  local line val bare star='***' total=0 kept=0 bytes=0 cut=0 v out rest pre m0 m1
  local ui='([A-Za-z][A-Za-z0-9+.-]*://)[^/@[:space:]]+@'
  if [[ -f "$APP_DIR/secrets.env" ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
      line="${line%$'\r'}"
      if [[ "$line" == \#* || "$line" != *=* ]]; then
        continue
      fi
      val="${line#*=}"
      if ((${#val} >= 8)); then
        secrets+=("$val")
      fi
      bare="$val"
      case "$val" in
        \"*\")
          bare="${val#\"}"
          bare="${bare%\"}"
          ;;
        \'*\')
          bare="${val#\'}"
          bare="${bare%\'}"
          ;;
      esac
      if [[ "$bare" != "$val" ]] && ((${#bare} >= 8)); then
        secrets+=("$bare")
      fi
    done <"$APP_DIR/secrets.env"
  fi
  while IFS= read -r line || [[ -n "$line" ]]; do
    total=$((total + 1))
    if ((cut == 1)); then
      continue
    fi
    for v in ${secrets[@]+"${secrets[@]}"}; do
      line="${line//"$v"/$star}"
    done
    out=""
    rest="$line"
    while [[ "$rest" =~ $ui ]]; do
      m0="${BASH_REMATCH[0]}"
      m1="${BASH_REMATCH[1]}"
      pre="${rest%%"$m0"*}"
      out="$out$pre$m1***@"
      rest="${rest#*"$m0"}"
    done
    line="${out}${rest}"
    line="${line:0:2000}"
    if ((kept >= MANUAL_LOG_LINES || bytes + ${#line} + 1 > MANUAL_LOG_BYTES - 256)); then
      cut=1
      continue
    fi
    printf '%s\n' "$line"
    kept=$((kept + 1))
    bytes=$((bytes + ${#line} + 1))
  done
  if ((cut == 1)); then
    printf 'log: truncated lines=%s\n' "$total"
  fi
}

# manual_log_start: the log's start line as soon as the run is `running`, so the portal shows the open log at „W toku”;
# manual_log replaces it with the full masked log when the step ends.
manual_log_start() {
  local d="$APP_DIR/manual/state" tmp
  tmp="$d/.tmp.$$.log"
  printf 'run: mode=manual kind=%s id=%s start\n' "$MANUAL_KIND" "$MANUAL_ID" >"$tmp"
  chmod 644 "$tmp"
  mv -f "$tmp" "$d/$MANUAL_ID.log"
}

# manual_log <capture file> <exit>: the portal-readable log of the step, temp + mv inside state/.
manual_log() {
  local f="$1" rc="$2" d="$APP_DIR/manual/state" tmp esc=$'\033'
  tmp="$d/.tmp.$$.log"
  {
    printf 'run: mode=manual kind=%s id=%s start\n' "$MANUAL_KIND" "$MANUAL_ID"
    sed -e "s|${esc}\[[0-9;?]*[ -/]*[@-~]||g" "$f" | tr -d '\000-\010\013-\037\177' | manual_mask_cut
    printf 'run: mode=manual kind=%s id=%s exit=%s\n' "$MANUAL_KIND" "$MANUAL_ID" "$rc"
  } >"$tmp"
  chmod 644 "$tmp"
  mv -f "$tmp" "$d/$MANUAL_ID.log"
}

# manual_prune: keeps the newest MANUAL_KEEP state/log pairs (ids sort by their request epoch).
manual_prune() {
  local st="$APP_DIR/manual/state" p n i j k t count
  local -a ids=()
  while IFS= read -r -d '' p; do
    n="${p##*/}"
    if [[ "$n" =~ ^([0-9]{10}-[0-9a-f]{32})\.state$ ]]; then
      ids+=("${BASH_REMATCH[1]}")
    fi
  done < <(find -P "$st" -mindepth 1 -maxdepth 1 -type f -name '*.state' -print0)
  count=${#ids[@]}
  ((count > MANUAL_KEEP)) || return 0
  for ((i = 1; i < count; i++)); do
    t="${ids[i]}"
    j=$((i - 1))
    while ((j >= 0)) && [[ "${ids[j]}" > "$t" ]]; do
      ids[j + 1]="${ids[j]}"
      j=$((j - 1))
    done
    ids[j + 1]="$t"
  done
  for ((k = 0; k < count - MANUAL_KEEP; k++)); do
    rm -f -- "$st/${ids[k]}.state"
    rm -f -- "$st/${ids[k]}.log"
  done
}

mode_manual() {
  local manual="$APP_DIR/manual" req="$APP_DIR/manual/requests" st="$APP_DIR/manual/state" uid_root=0 uid_req=1000
  local d p n i best="" removed=0 invalid=0 dup=0 now req_epoch last u a t next win rc state reason="-"
  local -a vpaths=() vids=() vkinds=()
  if [[ "$DRY_RUN" == 1 ]]; then
    uid_root="$(id -u)"
    uid_req="$uid_root"
  fi
  for d in "$manual" "$req" "$st"; do
    [[ -d "$d" && ! -L "$d" ]] || die "manual intake directory missing or a symlink: ${d#"$APP_DIR"/}"
  done
  [[ -n "$(find "$manual" -maxdepth 0 -user "$uid_root")" && -n "$(find "$st" -maxdepth 0 -user "$uid_root")" ]] ||
    die "manual/ or manual/state is not owned by the expected user"
  [[ -n "$(find "$req" -maxdepth 0 -user "$uid_req")" ]] || die "manual/requests is not owned by the expected user"
  [[ -z "$(find "$manual" "$st" -maxdepth 0 \( -perm -g=w -o -perm -o=w \))" ]] || die "manual/ or manual/state is group or world writable"

  # Intake: names only, nothing is ever opened or read. -print0 and a builtin read keep any byte of a name intact.
  while IFS= read -r -d '' p; do
    n="${p##*/}"
    if [[ -L "$p" ]]; then
      rm -f -- "$p"
      invalid=$((invalid + 1))
    elif [[ -d "$p" ]]; then
      die "request=invalid type=directory"
    elif [[ -f "$p" && "$n" =~ $MANUAL_REQ_RE ]]; then
      vpaths+=("$p")
      vkinds+=("${BASH_REMATCH[1]}")
      vids+=("${BASH_REMATCH[2]}-${BASH_REMATCH[3]}")
    else
      rm -f -- "$p"
      invalid=$((invalid + 1))
    fi
  done < <(find -P "$req" -mindepth 1 -maxdepth 1 -print0)
  for ((i = 0; i < ${#vids[@]}; i++)); do
    if [[ -z "$best" ]] || [[ "${vids[i]}" > "${vids[best]}" ]]; then
      best="$i"
    fi
  done
  for ((i = 0; i < ${#vids[@]}; i++)); do
    if [[ "$i" != "$best" ]]; then
      rm -f -- "${vpaths[i]}"
      dup=$((dup + 1))
    fi
  done
  removed=$((invalid + dup))
  if ((removed > 0)); then
    echo "run: mode=manual removed=$removed invalid=$invalid duplicate=$dup"
  fi
  if [[ -z "$best" ]]; then
    finish 0
  fi
  MANUAL_ID="${vids[best]}"
  MANUAL_KIND="${vkinds[best]}"
  MANUAL_REQUESTED="${MANUAL_ID%%-*}"
  MANUAL_REQ="${vpaths[best]}"

  # From here on every exit writes a terminal state before the request name goes (manual_finish, manual_abort).
  now="$(date +%s)"
  req_epoch=$((10#$MANUAL_REQUESTED))
  if ((req_epoch + MANUAL_STALE_PAST < now || req_epoch > now + MANUAL_STALE_FUTURE)); then
    manual_refuse stale
  fi
  last=""
  if [[ -f "$APP_DIR/last-manual-end" ]]; then
    read -r last <"$APP_DIR/last-manual-end" || true
  fi
  if [[ "$last" =~ ^[0-9]{1,12}$ ]] && ((now - 10#$last < MANUAL_COOLDOWN)); then
    manual_refuse cooldown
  fi
  for u in daily friday tuesday check backup newsletter; do
    a="$(run systemctl show -P ActiveState "ai-digest-$u.service" 2>/dev/null)" || manual_refuse schedule-unknown
    a="${a%%$'\n'*}"
    case "$a" in
      activating | active | deactivating | reloading) manual_refuse scheduled-run-active ;;
      inactive | failed | maintenance | refreshing) ;;
      *) manual_refuse schedule-unknown ;;
    esac
  done
  win="$MANUAL_WINDOW_FETCH"
  if [[ "$MANUAL_KIND" == build-digest ]]; then
    win="$MANUAL_WINDOW_BUILD"
  fi
  for t in daily friday tuesday check backup; do
    # list-timers JSON, not `show --timestamp=unix -P NextElapseUSecRealtime`: systemd 255 (the server, 2026-11-17)
    # ignores --timestamp for show -P and prints a calendar date. "next" is microseconds; null = no next elapse.
    next="$(run systemctl list-timers --all --output=json "ai-digest-$t.timer" 2>/dev/null)" || manual_refuse schedule-unknown
    next="${next%%$'\n'*}"
    if [[ -z "$next" || "$next" == "[]" || "$next" =~ \"next\":null[,}] ]]; then
      continue
    fi
    [[ "$next" =~ \"next\":([0-9]{7,19})[,}] ]] || manual_refuse schedule-unknown
    next="${BASH_REMATCH[1]}"
    if ((10#${next:0:${#next}-6} <= now + win)); then
      manual_refuse schedule-soon
    fi
  done
  lock_nowait || manual_refuse scheduled-run-active
  resolve_tag
  if [[ "$MANUAL_KIND" == fetch ]]; then
    need_secrets
  fi
  MANUAL_STARTED="$(date +%s)"
  manual_write_state running - - -
  manual_log_start
  rm -f -- "$MANUAL_REQ"
  echo "run: mode=manual kind=$MANUAL_KIND id=$MANUAL_ID app_tag=$TAG start"
  if [[ "$MANUAL_KIND" == fetch ]]; then
    step fetch yes no 900 fetch
  else
    step build-digest no no 300 build-digest
  fi
  rc="$LAST_RC"
  case "$rc" in
    0) state="done" ;;
    1) state=partial ;;
    124 | 137)
      state=failed
      reason=timeout
      ;;
    *) state=failed ;;
  esac
  manual_finish "$state" "$rc" "$reason"
  STAMP_TMP="$APP_DIR/.stamp.manual.$$"
  printf '%s\n' "$(date +%s)" >"$STAMP_TMP"
  mv -f "$STAMP_TMP" "$APP_DIR/last-manual-end"
  STAMP_TMP=""
  manual_prune
  finish 0
}

mode_alert() {
  local unit="$1" id="${MONITOR_INVOCATION_ID:-}" status="${MONITOR_EXIT_STATUS:-unknown}" t rc=0
  case "$unit" in
    ai-digest-daily.service | ai-digest-friday.service | ai-digest-tuesday.service | ai-digest-check.service | ai-digest-portal.service | ai-digest-backup.service | ai-digest-manual.service | ai-digest-newsletter.service) ;;
    *) FINISHED=1; echo "run: mode=alert unknown unit" >&2; exit 2 ;;
  esac
  [[ "$status" =~ ^[A-Za-z0-9_.-]{1,32}$ ]] || status="unknown"
  need_secrets
  t="$(read_tag APP_TAG)"
  if [[ "$t" == none || "$t" == invalid ]]; then
    fallback_image "APP_TAG $t"
  elif run docker image inspect --format '{{.Id}}' "$IMAGE:$t" >/dev/null 2>&1; then
    TAG="$t"
  else
    fallback_image "image $t absent"
  fi
  echo "run: mode=alert app_tag=$TAG start"
  local started=$SECONDS state
  state="$(unit_state_line "$unit")"
  echo "$state"
  # One container name per failed unit: two alerts close together must not remove each other's container.
  run docker rm -f "ai-digest-run-notify-failure-${unit%.service}" >/dev/null 2>&1 || true
  if [[ "$id" =~ ^[0-9a-f]{32}$ ]]; then
    { echo "$state"; { run journalctl "_SYSTEMD_INVOCATION_ID=$id" -o cat --no-pager || true; } | tail -n 5000; } |
      alert_container "$unit" "$status" || rc=$?
  else
    echo "run: mode=alert no MONITOR_INVOCATION_ID (not started by OnFailure= or systemd < 251); mailing the last 6 h of $unit"
    { echo "$state"; { run journalctl -u "$unit" --since -6h -n 300 -o cat --no-pager || true; } | tail -n 5000; } |
      alert_container "$unit" "$status" || rc=$?
  fi
  echo "run: mode=alert step=notify-failure exit=$rc seconds=$((SECONDS - started))"
  if ((rc > 2)); then
    rc=2
  fi
  finish "$rc"
}

alert_container() {
  run timeout --kill-after=30 120 docker run --rm -i --name "ai-digest-run-notify-failure-${1%.service}" "${HARDEN[@]}" \
    --env-file "$APP_DIR/secrets.env" "$IMAGE:$TAG" notify-failure --unit "$1" --status "$2"
}

if [[ "$DRY_RUN" != 1 && $EUID -ne 0 ]]; then
  echo "ai-digest-run: error: must run as root" >&2
  exit 1
fi
trap cleanup EXIT

[[ $# -ge 1 ]] || usage
MODE="$1"
case "$MODE" in
  daily | friday | check)
    [[ $# -eq 1 ]] || usage
    "mode_$MODE"
    ;;
  tuesday)
    [[ $# -eq 1 ]] || usage
    mode_friday
    ;;
  portal)
    [[ $# -eq 1 ]] || usage
    mode_portal
    ;;
  portal-stopped)
    [[ $# -eq 1 ]] || usage
    mode_portal_stopped
    ;;
  backup)
    [[ $# -eq 1 ]] || usage
    mode_backup
    ;;
  manual)
    [[ $# -eq 1 ]] || usage
    mode_manual
    ;;
  newsletter)
    [[ $# -eq 1 ]] || usage
    mode_newsletter
    ;;
  alert)
    [[ $# -eq 2 ]] || usage
    mode_alert "$2"
    ;;
  *) usage ;;
esac
