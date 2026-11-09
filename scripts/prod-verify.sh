#!/usr/bin/env bash
# Verifies that production runs exactly the given commit: `ad-ops status` must show app_tag=<sha> and image_present=yes.
# Usage: scripts/prod-verify.sh <40-hex sha>   (PROD_VERIFY_CMD proposal, deploy/README.md § 13)
# Exit 0 match; 1 mismatch, image absent or status failed on the server; 2 usage; 4 ad-ops unreachable.
set -euo pipefail

# shellcheck source=scripts/prod-common.sh
. "$(dirname "${BASH_SOURCE[0]}")/prod-common.sh"

if (($# != 1)) || ! is_sha "$1"; then
  echo "usage: prod-verify.sh <40-hex commit sha>" >&2
  exit 2
fi
want="$1"

rc=0
status="$(ops_or_exit status)" || rc=$?
if ((rc != 0)); then
  echo "error: ad-ops status exited $rc" >&2
  ((rc == EXIT_NO_ACCESS)) && exit "$EXIT_NO_ACCESS"
  exit 1
fi
tag="$(app_tag_of "$status")"
present="$(sed -n 's/^image_present=//p' <<<"$status" | tail -n 1)"
if [[ "$tag" != "$want" || "$present" != "yes" ]]; then
  echo "prod-verify: app_tag=${tag:-missing} image_present=${present:-missing} (wanted $want, image_present=yes)" >&2
  exit 1
fi
echo "prod-verify: ok $want"
