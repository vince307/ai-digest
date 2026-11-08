#!/usr/bin/env bash
# Prints the commit sha production runs (APP_TAG from `ad-ops status`), nothing else on stdout.
# Exit 0 with the sha; 4 when ad-ops cannot be reached; 1 when status fails on the server or the tag is not a 40-hex sha.
# Used by /10x-autonomous-run before a merge (PROD_CURRENT_SHA_CMD, set by deploy/README.md § 9).
set -euo pipefail

# shellcheck source=scripts/prod-common.sh
. "$(dirname "${BASH_SOURCE[0]}")/prod-common.sh"

rc=0
status="$(ops_or_exit status)" || rc=$?
if ((rc != 0)); then
  echo "error: ad-ops status exited $rc" >&2
  ((rc == EXIT_NO_ACCESS)) && exit "$EXIT_NO_ACCESS"
  exit 1
fi
tag="$(app_tag_of "$status")"
if ! is_sha "$tag"; then
  echo "error: production APP_TAG is not a full commit sha: ${tag:-missing}" >&2
  exit 1
fi
echo "$tag"
