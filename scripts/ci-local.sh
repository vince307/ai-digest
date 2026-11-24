#!/usr/bin/env bash
# shellcheck disable=SC2317,SC2329 # job_* run through "job_$job", cleanup through the EXIT trap
# Runs the jobs of the CI on this Mac in Docker, on exactly one commit's tree (git archive, never the working tree), and
# reports them as the GitHub commit status "ci-local" — so no GitHub Actions minutes are spent (the pool is shared with
# CoiledSpring). Runbook: deploy/README.md § 11 "Lokalne CI".
#   scripts/ci-local.sh [--full] [--no-status [--jobs "<subset of: gate ops-check image e2e>"]] <40-hex sha>
#   scripts/ci-local.sh --log <40-hex sha> [job]      (prints the run's summary, or one job's log)
# Jobs (serial, each to the end): gate = ci.yml job `gate` (lint, typegen, tsc, Vitest, build: typegen and tsc are separate steps, so a failed typegen fails the job at once) in node:<.nvmrc>-bookworm;
# ops-check = image.yml job `ops-check` (shellcheck v0.11.0 on the shell files derived from the commit, actionlint on the
# workflows, then the installer test in native ubuntu:24.04); image = the build + smoke of image.yml job `publish` and
# deploy.yml job `build` (docker buildx build --platform linux/amd64 into ad-ci-app:<run>, then the commit's
# scripts/image-smoke.sh) — never a push; e2e = Playwright `--project anon` (scripts/ci-local/e2e.sh: pnpm install,
# chromium with its system libraries, the project's own webServer build; ports 3102/3103 inside the container; no ci.yml
# twin; about 2.5 min) in node:<.nvmrc>-bookworm. Limits (in-container `timeout`, exit 124 = a
# job failure): gate 1350 s, e2e 900 s, installer test 900 s; shellcheck and the host-side image steps have none.
# Job bodies live in scripts/ci-local/<job>.sh and are copied into the container, so they also run on older commits.
# Isolation from CoiledSpring's local CI on the same Docker daemon: nothing publishes a port, nothing runs
# `docker compose`, and every container is named ad-ci-<run>-* and labelled ad-ci-local + ad-ci-local.run=<run> (run =
# <sha12>-<pid>); the image tag is ad-ci-app:<run>; the lock is CI_LOCAL_LOCK (default ~/.cache/ad-ci-local.lock). Stale
# sweep at start (under the lock): containers label=ad-ci-local, images reference=ad-ci-app:*. Cleanup at exit: this
# run's label, then containers of ancestor ad-ci-app:<run>, then that image. Shared base images (node, ubuntu,
# the linter image) are never pulled with --platform and only pulled when absent: --platform on a run re-points the local tag.
# One run at a time per machine. The lock holds one record "<pid> <sha> <start UTC> <status|no-status>" (written by rename;
# a lock directory without a record is refused for a minute, then taken over); a dead holder's lock is taken over, and a
# status-mode taker posts `error: interrupted (run <id>)` on the dead run's sha while its newest status is still that
# run's pending (a --no-status taker only prints the sha and leaves the record in $LOCK.orphan, which the next
# status-mode run closes the same way). In status mode a `die` after the sha is confirmed and before the pending post
# posts `error: <reason>` itself, so a refused run never reads as a missing status (never over a newest `success`).
# Logs: .ci-local/<sha>/<job>.log and .ci-local/<sha>/summary ("<job> success|failure|error <seconds>",
# "reused <parent> <reason>", or "left-pending <context> <message>").
# Commit status (unless --no-status): context CI_LOCAL_CONTEXT (default ci-local) through gh — pending once the run
# starts ("running: <jobs> (run <sha12>-<pid>, start <UTC>)"), then success ("<jobs> passed (<N> min)") or failure ("failed: <jobs> (ok: <jobs>)"). Only a run of every job sets a status: `--jobs` needs `--no-status`.
# With a status the commit must be known to GitHub (else exit 2, "push it first"). A final status refused is retried once
# (CI_LOCAL_RETRY_SLEEP seconds, default 2), then exit 3; a run that ends after `pending` without a final state posts
# `error: <reason>` (retried once too); if GitHub refuses that as well the terminal says LEFT PENDING with gh's message
# and the summary gets "left-pending <context> <message>"; a run killed outright is repaired by the next status-mode run
# (see the lock).
# Reuse (status mode only, never with --full or --no-status): when for some parent the diff is empty ("same tree") or
# touches only .md and .env files under context/ (any other file there, whatever its extension or none, runs the jobs)
# and that parent's newest status in CI_LOCAL_CONTEXT is success, the commit gets "green on <parent12>, reused
# (<reason>)" without any Docker call.
# gh needs the keychain and Docker its socket: run this outside Claude Code's sandbox.
# Space: after the stale sweep, before the first job, scripts/docker-space.sh (the working tree's, not the commit's)
# prunes the build cache and dangling images when Docker's disk is below its threshold; still low = exit 3, never a
# volume prune. Tests replace it with CI_LOCAL_SPACE (a path).
# Tests replace DOCKER and GH (whole commands), CI_LOCAL_DIR (log root) and CI_LOCAL_LOCK.
# Exit: 0 every job green; 1 a job failed; 2 usage; 3 infrastructure (Docker, runner image, lock, status, or GitHub could not be asked).
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
jobs_dir="$repo_root/scripts/ci-local"
ALL_JOBS=(gate ops-check image e2e)
LOG_ROOT="${CI_LOCAL_DIR:-$repo_root/.ci-local}"
LOCK="${CI_LOCAL_LOCK:-$HOME/.cache/ad-ci-local.lock}"
read -r -a DOCKER_CMD <<<"${DOCKER:-docker}"
read -r -a GH_CMD <<<"${GH:-gh}"
CONTEXT="${CI_LOCAL_CONTEXT:-ci-local}"
SPACE_CHECK="${CI_LOCAL_SPACE:-$repo_root/scripts/docker-space.sh}"

usage() {
  echo "usage: $0 [--full] [--no-status [--jobs \"${ALL_JOBS[*]}\"]] <40-hex sha>" >&2
  echo "       $0 --log <40-hex sha> [job]" >&2
  exit 2
}

log() {
  echo "ad-ci: $*"
}

# Inside a job stderr goes to the job's log; fd 4 keeps the terminal so an infrastructure error is seen there too.
exec 4>&2
in_job=""
start=0
logs=""
err_reason=""
status=1
sha=""
sha_confirmed=0
pending_posted=0
error_guard=0
die() {
  err_reason="$1"
  # Status mode, commit known to GitHub, no pending posted yet (cleanup closes a pending): say why the run ends, once.
  # error_guard is set first because post_final can itself reach die, and by the paths that must stay silent.
  # A commit whose newest status is already success keeps it: a refused re-run must not turn a green commit red (the
  # Deploy dispatch path reads that newest state).
  if [[ "$status" == 1 && "$sha_confirmed" == 1 && "$pending_posted" == 0 && "$error_guard" == 0 ]]; then
    error_guard=1
    if [[ "$(newest_state "$sha")" != success ]]; then
      post_final error "error: $1" 2>/dev/null || true
    fi
  fi
  echo "ad-ci: error: $1" >&2
  if [[ -n "$in_job" ]]; then
    echo "ad-ci: error: $1" >&4
    echo "$in_job error $((SECONDS - start))" >>"$logs/summary"
  fi
  exit "${2:-3}"
}

docker_() {
  "${DOCKER_CMD[@]}" "$@"
}

# gh_ resolves {owner}/{repo} from this repository's remote, wherever the script was started.
gh_() {
  (cd "$repo_root" && "${GH_CMD[@]}" "$@")
}

# post_status <state> <description>: the commit status (a no-op with --no-status); descriptions are cut to 140 chars.
full=0
final_done=0
# post_status_to <sha> <state> <description>: the same for any commit; post_status posts on this run's commit.
post_status_to() {
  [[ "$status" == 1 ]] || return 0
  gh_ api -X POST "repos/{owner}/{repo}/statuses/$1" -f "state=$2" -f "context=$CONTEXT" \
    -f "description=${3:0:140}" >/dev/null
}
post_status() {
  post_status_to "$sha" "$1" "$2"
}

# The context goes into a jq filter: a plain name only.
[[ "$CONTEXT" =~ ^[A-Za-z0-9._/-]+$ ]] || die "CI_LOCAL_CONTEXT must match [A-Za-z0-9._/-]+" 2

# --- Arguments --------------------------------------------------------------------------------------------------------

selected=""
if [[ "${1:-}" == --log ]]; then
  [[ $# -ge 2 && $# -le 3 && "$2" =~ ^[0-9a-f]{40}$ ]] || usage
  [[ -z "${3:-}" || "$3" =~ ^[a-z0-9-]+$ ]] || usage
  file="$LOG_ROOT/$2/${3:-summary}"
  [[ -z "${3:-}" ]] || file="$file.log"
  [[ -f "$file" ]] || die "no ${3:-summary} log for $2 in $LOG_ROOT" 2
  cat "$file"
  exit 0
fi
while [[ $# -gt 1 ]]; do
  case "$1" in
    --no-status) status=0 ;;
    --full) full=1 ;;
    --jobs)
      [[ $# -gt 2 ]] || usage
      selected="$2"
      shift
      ;;
    *) usage ;;
  esac
  shift
done
[[ $# -eq 1 && "$1" =~ ^[0-9a-f]{40}$ ]] || usage
sha="$1"

jobs=()
for job in "${ALL_JOBS[@]}"; do
  if [[ -z "$selected" || " $selected " == *" $job "* ]]; then
    jobs+=("$job")
  fi
done
for job in $selected; do
  [[ " ${ALL_JOBS[*]} " == *" $job "* ]] || die "unknown job: $job (jobs: ${ALL_JOBS[*]})" 2
done
[[ ${#jobs[@]} -gt 0 ]] || usage
# A subset that passes must not turn the commit green while another job is red or was never run.
[[ -z "$selected" || "$status" == 0 ]] ||
  die "--jobs runs a subset: pass --no-status too (only a run of every job sets the commit status)" 2
git -C "$repo_root" cat-file -e "$sha^{commit}" 2>/dev/null || die "$sha is not a commit in this repository" 2

# --- Status mode: the commit is known to GitHub; a green parent may stand in for the run -----------------------------------

# post_final <state> <description>: one retry after a pause; false when GitHub refused twice. The second try's stderr is
# kept in post_err and re-emitted on failure (cleanup reports it on the terminal).
post_err=""
post_final() {
  post_final_to "$sha" "$1" "$2"
}
# post_final_to <sha> <state> <description>: post_final for any commit (the recovery of a dead run uses it too).
post_final_to() {
  post_status_to "$1" "$2" "$3" 2>/dev/null && return 0
  sleep "${CI_LOCAL_RETRY_SLEEP:-2}"
  if post_err="$(post_status_to "$1" "$2" "$3" 2>&1)"; then
    return 0
  fi
  [[ -z "$post_err" ]] || echo "$post_err" >&2
  return 1
}

# newest_state <sha>: the state of the commit's newest CI_LOCAL_CONTEXT status, empty when none or GitHub fails.
newest_state() {
  gh_ api "repos/{owner}/{repo}/commits/$1/status" \
    --jq "[.statuses[] | select(.context == \"$CONTEXT\")][0].state" 2>/dev/null || true
}

# reuse_from <parent>: true (after posting and exiting) only when the diff to the parent cannot change the jobs' result
# and the parent's newest status is success.
reuse_from() {
  local parent="$1" paths f reason="" only=1 state
  paths="$(git -C "$repo_root" diff --no-renames --name-only "$parent" "$sha" 2>/dev/null)" || return 1
  if [[ -z "$paths" ]]; then
    reason="same tree"
  else
    while IFS= read -r f; do
      if [[ "$f" != context/* || ! "$f" =~ \.(md|env)$ ]]; then
        only=0
        break
      fi
    done <<<"$paths"
    [[ "$only" == 1 ]] || return 1
    reason="only context/ changed"
  fi
  state="$(newest_state "$parent")"
  [[ "$state" == success ]] || return 1
  post_final success "green on ${parent:0:12}, reused ($reason)" ||
    die "the reuse status could not be posted to GitHub for $sha"
  mkdir -p "$LOG_ROOT/$sha"
  echo "reused $parent $reason" >"$LOG_ROOT/$sha/summary"
  echo "ad-ci: green on ${parent:0:12}, reused ($reason); no job ran"
  exit 0
}

if [[ "$status" == 1 ]]; then
  sha_rc=0
  # The git object endpoint, not commits/<sha>: that one carries the whole diff, and for a large merge GitHub answered
  # invalid JSON (2026-11-17, merge of S-08), which stopped the run as infrastructure.
  sha_out="$(gh_ api "repos/{owner}/{repo}/git/commits/$sha" --jq .sha 2>&1)" || sha_rc=$?
  if [[ "$sha_rc" != 0 ]]; then
    # Only GitHub's answer "no such commit" (HTTP 404 here, 422 on commits/) means push it first; anything else
    # (TLS, DNS, auth) is infrastructure.
    if [[ "$sha_out" == *"No commit found for SHA"* || "$sha_out" == *"HTTP 422"* || "$sha_out" == *"HTTP 404"* ]]; then
      die "GitHub does not know $sha: push it first" 2
    fi
    die "cannot ask GitHub about $sha: $(head -n 1 <<<"$sha_out" | cut -c 1-200)"
  fi
  [[ "${sha_out##*$'\n'}" == "$sha" ]] || die "GitHub does not know $sha: push it first" 2
  sha_confirmed=1
  if [[ "$full" == 0 ]]; then
    for parent in $(git -C "$repo_root" rev-list --parents -n 1 "$sha" | cut -d' ' -f2-); do
      reuse_from "$parent" || true
    done
  fi
fi

docker_ info >/dev/null 2>&1 || die "local Docker does not answer (start Docker Desktop)"

# --- One run at a time: the lock, the log directory, leftovers of a killed run -----------------------------------------

mkdir -p "$LOG_ROOT" "$(dirname "$LOCK")"
run="${sha:0:12}-$$"
run_start="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
holder="" dsha="" dstart="" dmode=""
if ! mkdir "$LOCK" 2>/dev/null; then
  # The record is "<pid> <sha> <start> <mode>" (an older lock holds the pid only).
  read -r holder dsha dstart dmode <"$LOCK/pid" 2>/dev/null || true
  # The record is untrusted: only a positive pid is probed (kill -0 0 / -1 would answer for other processes).
  # Alive is not enough: a reused pid must be an ad-ci run (its command line names ci-local.sh).
  if [[ "$holder" =~ ^[1-9][0-9]*$ ]] && kill -0 "$holder" 2>/dev/null &&
    [[ "$(ps -p "$holder" -o command= 2>/dev/null || true)" == *ci-local.sh* ]]; then
    # A live run of this same commit is already reporting on it: no error post from this one.
    [[ "$dsha" != "$sha" ]] || error_guard=1
    die "another ad-ci run (pid $holder) holds $LOCK"
  fi
  # A directory without a record may be a holder between mkdir and the record write: leave it for a minute.
  if [[ -z "$holder" ]] && [[ -n "$(find "$LOCK" -maxdepth 0 -mmin -1 2>/dev/null)" ]]; then
    die "another ad-ci run is taking $LOCK (no record yet)"
  fi
  # Only a lock directory is taken over (its pid file, then the empty directory): never wipe what CI_LOCAL_LOCK names.
  rm -f "$LOCK/pid"
  if ! rmdir "$LOCK" 2>/dev/null || ! mkdir "$LOCK" 2>/dev/null; then
    die "cannot take $LOCK (not an ad-ci lock, or taken meanwhile)"
  fi
fi
# Written next to the lock and renamed in, so the record is never seen half written.
mode=no-status
[[ "$status" != 1 ]] || mode=status
printf '%s %s %s %s\n' "$$" "$sha" "$run_start" "$mode" >"$LOCK.$$.tmp"
mv "$LOCK.$$.tmp" "$LOCK/pid" || die "cannot write the lock record in $LOCK"

logs="$LOG_ROOT/$sha"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/ad-ci.XXXXXX")" || die "mktemp failed"

# rm_ids <ids...>: remove containers by id (one id per word); never fails the cleanup.
rm_ids() {
  # shellcheck disable=SC2086 # one id per word
  [[ -z "$1" ]] || docker_ rm -f -v $1 >/dev/null 2>&1 || true
}

cleanup() {
  # Never leave a posted pending behind: a run that ends without a final state says so (retried once); when GitHub
  # refuses that too, the commit stays pending and the terminal (fd 4) and the summary say so.
  if [[ "$pending_posted" == 1 && "$final_done" == 0 ]]; then
    final_done=1
    if ! post_final error "error: ${err_reason:-the run ended before the final status}" 2>/dev/null; then
      echo "ad-ci: error: $sha LEFT PENDING on GitHub (status $CONTEXT): $post_err" >&4
      echo "left-pending $CONTEXT $(tr '\n' ' ' <<<"$post_err")" >>"$logs/summary" || true
    fi
  fi
  rm_ids "$(docker_ ps -aq --filter "label=ad-ci-local.run=$run" 2>/dev/null || true)"
  # The image smoke's own `docker run --rm` containers carry no label: find them by the image they run.
  rm_ids "$(docker_ ps -aq --filter "ancestor=ad-ci-app:$run" 2>/dev/null || true)"
  docker_ rmi "ad-ci-app:$run" >/dev/null 2>&1 || true
  rm -rf "$tmp"
  # Release the lock only while it is still this run's.
  [[ "$(cut -d' ' -f1 "$LOCK/pid" 2>/dev/null || true)" != "$$" ]] || { rm -f "$LOCK/pid"; rmdir "$LOCK" 2>/dev/null || true; }
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# recover_dead: the lock was a dead run's. When that run left its pending as the newest ci-local status of its commit,
# close it with error: interrupted; never touch a newer or foreign status.
recover_dead() {
  local rpid="$1" rsha="$2" rstart="$3" rmode="$4"
  [[ "$rpid" =~ ^[1-9][0-9]*$ && "$rsha" =~ ^[0-9a-f]{40}$ && "$rmode" == status ]] || return 0
  # The start goes into a status description and onto the terminal: a UTC timestamp or nothing of it.
  [[ "$rstart" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] || rstart=unknown
  local dead="${rsha:0:12}-$rpid" newest
  if [[ "$status" != 1 ]]; then
    echo "ad-ci: an earlier run ($dead, started $rstart) died on $rsha; its $CONTEXT status may still be pending — run scripts/ci-local.sh $rsha with status to replace it" >&2
    # Leave the record for the next status-mode run (a sibling: the lock directory must stay empty for rmdir).
    printf '%s %s %s %s\n' "$rpid" "$rsha" "$rstart" "$rmode" >"$LOCK.orphan.$$.tmp" &&
      mv "$LOCK.orphan.$$.tmp" "$LOCK.orphan" || true
    return 0
  fi
  if ! newest="$(gh_ api "repos/{owner}/{repo}/commits/$rsha/status" \
    --jq "[.statuses[] | select(.context == \"$CONTEXT\")][0] | \"\\(.state) \\(.description)\"" 2>/dev/null)"; then
    echo "ad-ci: warning: cannot read the status of $rsha; an earlier run ($dead) may have left it pending" >&2
    return 0
  fi
  if [[ "$newest" == "pending "* && "$newest" == *"(run $dead,"* ]]; then
    post_final_to "$rsha" error "error: interrupted (run $dead, started $rstart)" ||
      echo "ad-ci: warning: could not mark $rsha as interrupted; an earlier run ($dead) left it pending: $post_err" >&2
  fi
}
recover_dead "$holder" "$dsha" "$dstart" "$dmode"
# An earlier no-status run found a dead status run and left its record: a status run closes it, validated like a lock record.
if [[ "$status" == 1 && -f "$LOCK.orphan" ]]; then
  orphan_pid="" orphan_sha="" orphan_start="" orphan_mode=""
  read -r orphan_pid orphan_sha orphan_start orphan_mode <"$LOCK.orphan" 2>/dev/null || true
  rm -f "$LOCK.orphan"
  recover_dead "$orphan_pid" "$orphan_sha" "$orphan_start" "$orphan_mode"
fi

# Only this script creates ad-ci containers and ad-ci-app images, and the lock says no other run is alive: anything
# left is a killed run's.
stale="$(docker_ ps -aq --filter label=ad-ci-local 2>/dev/null || true)"
if [[ -n "$stale" ]]; then
  log "removing containers left by an earlier, interrupted run"
  rm_ids "$stale"
fi
# By reference, never by id: an id shared with another tag (a manual ai-digest:local of the same tree) keeps that tag.
stale="$(docker_ images --filter 'reference=ad-ci-app:*' --format '{{.Repository}}:{{.Tag}}' 2>/dev/null || true)"
if [[ -n "$stale" ]]; then
  # shellcheck disable=SC2086 # one reference per word
  docker_ rmi -f $stale >/dev/null 2>&1 || true
fi
# Docker's disk must have room before the first job: scripts/docker-space.sh prunes only the build cache and dangling
# images. Still low is infrastructure; an unknown free space is a warning only.
space_rc=0
"$SPACE_CHECK" || space_rc=$?
case "$space_rc" in
  0) ;;
  3) echo "ad-ci: warning: Docker's free space is unknown (scripts/docker-space.sh); running anyway" >&2 ;;
  1) die "Docker's disk is still low after pruning the build cache and dangling images; volumes and tagged images were not touched: free space by hand (docker system df -v)" ;;
  *) die "scripts/docker-space.sh failed (exit $space_rc)" ;;
esac
rm -rf "$logs"
mkdir -p "$logs"
: >"$logs/summary"
if [[ "$status" == 1 ]]; then
  # Set before the POST: a TERM during it is handled after the POST, and must still end in error.
  pending_posted=1
  post_status pending "running: ${jobs[*]} (run $run, start $run_start)" || {
    pending_posted=0
    error_guard=1
    die "cannot post the pending status of $sha to GitHub"
  }
fi
started=$SECONDS

# --- The commit: tree and Node version ---------------------------------------------------------------------------------

git -C "$repo_root" archive --format=tar -o "$tmp/tree.tar" "$sha" || die "git archive $sha failed"
# The same tree on the host: ops-check mounts it, image runs the commit's smoke script from it.
mkdir "$tmp/tree"
tar -x -C "$tmp/tree" -f "$tmp/tree.tar" || die "cannot extract the tree of $sha"
node_version="$(git -C "$repo_root" show "$sha:.nvmrc" | tr -d '[:space:]')" || die "cannot read .nvmrc of $sha"
[[ "$node_version" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] || die "cannot read a Node version from .nvmrc of $sha"

# --- Building blocks --------------------------------------------------------------------------------------------------

# ensure_image <ref>: a shared base image is looked up and, only when absent, pulled natively (never --platform: it
# would re-point the maintainer's local tag).
ensure_image() {
  if docker_ image inspect "$1" >/dev/null 2>&1; then
    return 0
  fi
  log "pulling $1 (once)"
  docker_ pull "$1" || die "cannot pull $1"
}

# start_runner <job> <image>: an idle container with the commit's tree in /work, committed into a throwaway git
# repository (as on the checkout of a runner). Sets $runner.
start_runner() {
  local name="ad-ci-$run-$1"
  docker_ run -d --name "$name" --label ad-ci-local --label "ad-ci-local.run=$run" -w /work \
    -e CI=true -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 "$2" sleep infinity >/dev/null ||
    die "cannot start the runner container"
  docker_ exec -i "$name" tar -x -C /work <"$tmp/tree.tar" || die "cannot copy the tree of $sha into the runner"
  docker_ exec "$name" sh -c 'cd /work && git init -q -b main && git add -A -f && git -c user.name=ad-ci \
    -c user.email=ad-ci@localhost commit -q -m "ad-ci tree" && git update-ref refs/remotes/origin/main HEAD' ||
    die "cannot commit the tree inside the runner"
  runner="$name"
}

# run_in <container> <script> <seconds>: the job body is copied in as a file and run without stdin under a time limit
# (`timeout` inside the container; 124 = timed out). Never `bash -s`: a command reading stdin would swallow the script.
run_in() {
  docker_ exec -i "$1" sh -c 'cat > /tmp/ad-ci-job.sh' <"$jobs_dir/$2.sh" || die "cannot copy $2.sh into $1"
  docker_ exec "$1" timeout --kill-after=30 "$3" bash /tmp/ad-ci-job.sh </dev/null
}

# ci.yml timeout-minutes (15) x 1.5.
job_gate() {
  local image="node:$node_version-bookworm"
  ensure_image "$image"
  start_runner gate "$image"
  run_in "$runner" gate 1350
}

# Playwright `anon` project; the chromium download and the build are inside the 900 s (measured job time about 130-160 s).
job_e2e() {
  local image="node:$node_version-bookworm"
  ensure_image "$image"
  start_runner e2e "$image"
  run_in "$runner" e2e 900
}

# koalaman/shellcheck pin: keep equal to image.yml job ops-check.
SHELLCHECK_IMAGE="koalaman/shellcheck:v0.11.0"

# rhysd/actionlint pin: keep equal to image.yml job ops-check.
ACTIONLINT_IMAGE="rhysd/actionlint:1.7.7"

# All steps run even if one fails; the job fails if any does. The installer test gets 15 minutes.
job_ops_check() {
  local files=() workflows=() f rc=0
  # The set is derived from the commit, so a new script is linted without touching this list.
  while IFS= read -r f; do
    case "$f" in
      .github/workflows/*.yml | .github/workflows/*.yaml) workflows+=("$f") ;;
      deploy/*.sh | scripts/*.sh | deploy/ops/ad-ops | deploy/ops/ad-ops-root | deploy/ops/ad-deploy | deploy/ops/ad-deploy-root | deploy/ops/ad-backup) files+=("$f") ;;
    esac
  done < <(git -C "$repo_root" ls-tree -r --name-only "$sha")
  [[ ${#files[@]} -gt 0 ]] || die "no shell files found in $sha"
  echo "::: shellcheck (${#files[@]} files)"
  printf '%s\n' "${files[@]}"
  ensure_image "$SHELLCHECK_IMAGE"
  docker_ run --rm --name "ad-ci-$run-shellcheck" --label ad-ci-local --label "ad-ci-local.run=$run" \
    -v "$tmp/tree:/mnt:ro" -w /mnt "$SHELLCHECK_IMAGE" "${files[@]}" || rc=1
  echo "::: actionlint"
  # The tree is a git archive (no .git), so actionlint cannot find the project itself: name the workflow files.
  if [[ ${#workflows[@]} -gt 0 ]]; then
    printf '%s\n' "${workflows[@]}"
    ensure_image "$ACTIONLINT_IMAGE"
    docker_ run --rm --name "ad-ci-$run-actionlint" --label ad-ci-local --label "ad-ci-local.run=$run" \
      -v "$tmp/tree:/repo:ro" -w /repo "$ACTIONLINT_IMAGE" "${workflows[@]}" || rc=1
  else
    echo "no workflow files in $sha"
  fi
  echo "::: installer test"
  ensure_image ubuntu:24.04
  docker_ run --rm --name "ad-ci-$run-ops" --label ad-ci-local --label "ad-ci-local.run=$run" \
    -v "$tmp/tree:/src:ro" ubuntu:24.04 timeout --kill-after=30 900 bash /src/deploy/ops/install-ops.test.sh \
    </dev/null || rc=1
  return "$rc"
}

# Builds the engine image for linux/amd64 (the platform of the VPS) and smokes it; the image is removed at exit.
job_image() {
  local bin="$tmp/bin"
  echo "::: build"
  docker_ buildx build --platform linux/amd64 --build-arg "AI_DIGEST_BUILD_SHA=$sha" -t "ad-ci-app:$run" --load - <"$tmp/tree.tar" || return 1
  echo "::: smoke"
  # image-smoke.sh calls plain `docker`: give it a wrapper for whatever DOCKER is.
  mkdir -p "$bin"
  # The wrapper must name the real binary by absolute path: with the default `docker` it would find itself first on PATH.
  local real
  real="$(command -v "${DOCKER_CMD[0]}")" || return 1
  printf '#!/bin/sh\nexec %q' "$real" >"$bin/docker"
  local i
  for ((i = 1; i < ${#DOCKER_CMD[@]}; i++)); do printf ' %q' "${DOCKER_CMD[$i]}" >>"$bin/docker"; done
  printf ' "$@"\n' >>"$bin/docker"
  chmod +x "$bin/docker"
  (cd "$tmp/tree" && PATH="$bin:$PATH" bash scripts/image-smoke.sh "ad-ci-app:$run" </dev/null)
}

# --- Run --------------------------------------------------------------------------------------------------------------

passed=""
failed=""
# run_job <job>: the job into its log, its line into the summary.
run_job() {
  local job="$1" rc=0 seconds
  log "$job: running"
  echo "ad-ci: $job: running" >>"$logs/$job.log"
  start=$SECONDS
  in_job="$job"
  # die() inside a job (infrastructure) exits the script: no job calls die() from a subshell.
  "job_${job//-/_}" >>"$logs/$job.log" 2>&1 || rc=$?
  in_job=""
  seconds=$((SECONDS - start))
  if [[ "$rc" == 0 ]]; then
    echo "$job success $seconds" >>"$logs/summary"
    passed+="${passed:+ }$job"
    log "$job: success (${seconds}s)"
  else
    echo "$job failure $seconds" >>"$logs/summary"
    failed+="${failed:+ }$job"
    [[ "$rc" != 124 ]] || echo "ad-ci: $job timed out" >>"$logs/$job.log"
    log "$job: FAILURE (${seconds}s, exit $rc) — last lines of $logs/$job.log:"
    tail -n 30 "$logs/$job.log" | sed 's/^/  | /' >&2
  fi
}

log "commit $sha, jobs: ${jobs[*]}, logs: $logs"
for job in "${jobs[@]}"; do
  run_job "$job"
done

# finish <state> <description> <exit>: the final status, then the exit code. A status GitHub refuses exits 3.
finish() {
  if [[ "$status" == 1 ]]; then
    post_final "$1" "$2" || die "the final status ($1) could not be posted; the result is in $logs/summary"
    final_done=1
    log "status $CONTEXT = $1 on $sha"
  fi
  exit "$3"
}

if [[ -n "$failed" ]]; then
  log "failed: $failed${passed:+ (ok: $passed)}"
  finish failure "failed: $failed${passed:+ (ok: $passed)}" 1
fi
log "all green: $passed"
finish success "$passed passed ($(((SECONDS - started + 59) / 60)) min)" 0
