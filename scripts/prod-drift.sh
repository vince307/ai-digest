#!/usr/bin/env bash
# Is production behind main? Compares `ad-ops status` app_tag with the head of main on GitHub and prints the head's
# `ci-local` state, so "merged but not deployed" is one command away. Read-only; takes no argument.
# Usage: scripts/prod-drift.sh
# Exit 0 in sync; 1 drift (production runs another sha than the head of main); 2 usage;
# 4 production or GitHub could not be read (ad-ops unreachable, `gh` failed, no usable answer).
# PROD_DRIFT_GH replaces `gh` in tests.
set -euo pipefail

# shellcheck source=scripts/prod-common.sh
. "$(dirname "${BASH_SOURCE[0]}")/prod-common.sh"

if (($# != 0)); then
  echo "usage: prod-drift.sh (no arguments)" >&2
  exit 2
fi

read -r -a GH_CMD <<<"${PROD_DRIFT_GH:-gh}"

rc=0
status="$(ops_or_exit status)" || rc=$?
if ((rc != 0)); then
  echo "error: ad-ops status exited $rc" >&2
  exit "$EXIT_NO_ACCESS"
fi
prod="$(app_tag_of "$status")"

# gh resolves {owner}/{repo} from the working directory's remote: ask from the repository, wherever the script started.
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# gh_get <api path> <jq filter>: prints the answer; a gh failure ends the script with EXIT_NO_ACCESS.
gh_get() {
  local out
  if ! out="$(cd "$repo_root" && "${GH_CMD[@]}" api "$1" --jq "$2" 2>&1)"; then
    echo "error: GitHub API call failed: $(head -n 1 <<<"$out")" >&2
    exit "$EXIT_NO_ACCESS"
  fi
  printf '%s\n' "$out"
}

head_sha="$(gh_get 'repos/{owner}/{repo}/commits/main' .sha)"
if ! is_sha "$head_sha" || ! is_sha "$prod"; then
  echo "error: no usable shas (production: ${prod:-none}, main: ${head_sha:-none})" >&2
  exit "$EXIT_NO_ACCESS"
fi
if [[ "$prod" == "$head_sha" ]]; then
  echo "prod-drift: in sync $head_sha"
  exit 0
fi
state="$(gh_get "repos/{owner}/{repo}/commits/$head_sha/status" '[.statuses[] | select(.context == "ci-local") | .state][0] // "none"')"
echo "prod-drift: production runs $prod, main head is $head_sha (ci-local: ${state:-none})"
exit 1
