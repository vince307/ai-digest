#!/usr/bin/env bash
# Waits for (or starts) the workflow `Deploy` for one commit and returns only when production runs it.
# Usage:
#   scripts/prod-deploy.sh wait <sha>       DEPLOY_CMD: the `Deploy` run started by the green `ci-local` status on <sha>
#   scripts/prod-deploy.sh rollback <sha>   PROD_ROLLBACK_CMD: dispatch `Deploy` with <sha> (the previous APP_TAG)
# Both end with scripts/prod-verify.sh <sha>. deploy/README.md § 13.
# Exit 0 production runs <sha>; 1 the run failed, never deployed, timed out, or verify found a mismatch; 2 usage;
# 3 passed through from verify: an external fault (portal.env, state dir, disk), no rollback;
# 4 GitHub or ad-ops unreachable (never act blind);
# 5 passed through from verify: it cannot tell whether <sha> ships the readiness route (local repo lacks the commit): no
# rollback, `git fetch` and verify again.
# Tests: PROD_DEPLOY_GH replaces `gh`, PROD_DEPLOY_VERIFY replaces prod-verify.sh, PROD_DEPLOY_POLL (s, default 10)
# and PROD_DEPLOY_TIMEOUT (s, default 1800) bound the wait.
set -euo pipefail

# shellcheck source=scripts/prod-common.sh
. "$(dirname "${BASH_SOURCE[0]}")/prod-common.sh"

read -r -a GH <<<"${PROD_DEPLOY_GH:-gh}"
VERIFY="${PROD_DEPLOY_VERIFY:-$(dirname "${BASH_SOURCE[0]}")/prod-verify.sh}"
POLL="${PROD_DEPLOY_POLL:-10}"
TIMEOUT="${PROD_DEPLOY_TIMEOUT:-1800}"
WORKFLOW="Deploy"

usage() {
  echo "usage: prod-deploy.sh wait|rollback <40-hex commit sha>" >&2
  exit 2
}

(($# == 2)) || usage
mode="$1" sha="$2"
[[ "$mode" == wait || "$mode" == rollback ]] || usage
is_sha "$sha" || usage

# gh_or_exit <gh args>...: a failed gh call means GitHub cannot be read; stop with EXIT_NO_ACCESS.
gh_or_exit() {
  local out
  if ! out="$("${GH[@]}" "$@")"; then
    echo "error: gh $1 $2 failed" >&2
    exit "$EXIT_NO_ACCESS"
  fi
  printf '%s' "$out"
}

# runs <event>: one line per Deploy run of that event, newest first: id, status, conclusion, headSha (tab-separated).
runs() {
  gh_or_exit run list --workflow "$WORKFLOW" --event "$1" --limit 20 \
    --json databaseId,status,conclusion,headSha --jq '.[] | [.databaseId, .status, .conclusion, .headSha] | @tsv'
}

# deploy_job_ok <run id>: the run's `deploy` job concluded success (a run gated off by `if:` reports success too,
# with its jobs skipped).
deploy_job_ok() {
  local job
  # Called inside `if`, where set -e is off: pass a gh failure on explicitly.
  job="$(gh_or_exit run view "$1" --json jobs --jq '.jobs[] | select(.name == "deploy") | .conclusion')" ||
    exit "$EXIT_NO_ACCESS"
  [[ "$job" == success ]]
}

# deployed_line <run id> <conclusion>: a run that failed after its `deploy` job succeeded (the `portal` job, `decide`)
# still put <sha> on the server, so it is verified like a green one; the extra words tell the maintainer why the run is red.
deployed_line() {
  if [[ "$2" == failure ]]; then
    echo "prod-deploy: run $1 deployed $sha; a later job failed"
  else
    echo "prod-deploy: run $1 deployed $sha"
  fi
}

verify() {
  local rc=0
  "$VERIFY" "$sha" || rc=$?
  exit "$rc"
}

deadline=$((SECONDS + TIMEOUT))

if [[ "$mode" == wait ]]; then
  # The status event fires one run per status posted on <sha>; runs for other statuses end `skipped`.
  while ((SECONDS < deadline)); do
    lines="$(runs status | awk -F'\t' -v s="$sha" '$4 == s')"
    pending=0 failed=""
    while IFS=$'\t' read -r id status conclusion _; do
      [[ -n "$id" ]] || continue
      if [[ "$status" != completed ]]; then
        pending=1
      elif [[ "$conclusion" == success || "$conclusion" == failure ]]; then
        if deploy_job_ok "$id"; then
          deployed_line "$id" "$conclusion"
          verify
        fi
        [[ "$conclusion" == success ]] || failed="$id ($conclusion)"
      elif [[ "$conclusion" != skipped ]]; then
        failed="$id ($conclusion)"
      fi
    done <<<"$lines"
    if [[ -n "$failed" ]] && ((pending == 0)); then
      echo "prod-deploy: Deploy run $failed for $sha did not deploy" >&2
      exit 1
    fi
    sleep "$POLL"
  done
  echo "prod-deploy: no Deploy run deployed $sha within ${TIMEOUT}s" >&2
  exit 1
fi

# rollback: the new dispatch run is the first one with an id above the newest dispatch run before it.
before="$(runs workflow_dispatch | awk -F'\t' 'NR == 1 {print $1}')"
before="${before:-0}"
gh_or_exit workflow run "$WORKFLOW" --ref main -f "sha=$sha" >/dev/null
echo "prod-deploy: dispatched $WORKFLOW with sha=$sha"
while ((SECONDS < deadline)); do
  line="$(runs workflow_dispatch | awk -F'\t' -v b="$before" '$1 > b + 0' | tail -n 1)"
  if [[ -n "$line" ]]; then
    IFS=$'\t' read -r id status conclusion _ <<<"$line"
    if [[ "$status" == completed ]]; then
      if [[ "$conclusion" == success || "$conclusion" == failure ]] && deploy_job_ok "$id"; then
        deployed_line "$id" "$conclusion"
        verify
      fi
      echo "prod-deploy: Deploy run $id ($conclusion) did not deploy $sha" >&2
      exit 1
    fi
  fi
  sleep "$POLL"
done
echo "prod-deploy: the dispatched Deploy run did not finish within ${TIMEOUT}s" >&2
exit 1
