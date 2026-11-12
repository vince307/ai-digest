#!/usr/bin/env bash
# Verifies that production runs exactly the given commit: `ad-ops status` must show app_tag=<sha> and image_present=yes.
# Usage: scripts/prod-verify.sh <40-hex sha>   (PROD_VERIFY_CMD proposal, deploy/README.md § 13)
# Portal rule (F-01): when `ad-ops status` reports portal=enabled, the portal must also be active, on the wanted tag
# and healthy (portal_active=active portal_tag=<sha> portal_health=healthy), else exit 1. A missing `portal=` line (the
# server still runs the old ad-ops) or any other value is "not enabled": notice on stderr, exit 0, so production verify
# stays green until the maintainer reinstalls deploy/ and enables the portal. The deploy only reports portal health; this
# is the one place an unhealthy enabled portal fails the release.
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
portal="$(sed -n 's/^portal=//p' <<<"$status" | tail -n 1)"
if [[ "$portal" == enabled ]]; then
  p_active="$(sed -n 's/^portal_active=//p' <<<"$status" | tail -n 1)"
  p_tag="$(sed -n 's/^portal_tag=//p' <<<"$status" | tail -n 1)"
  p_health="$(sed -n 's/^portal_health=//p' <<<"$status" | tail -n 1)"
  if [[ "$p_active" != active || "$p_tag" != "$want" || "$p_health" != healthy ]]; then
    echo "prod-verify: portal=enabled portal_active=${p_active:-missing} portal_tag=${p_tag:-missing} portal_health=${p_health:-missing} (wanted $want, active, healthy)" >&2
    exit 1
  fi
else
  echo "prod-verify: portal not enabled (portal=${portal:-missing})" >&2
fi
echo "prod-verify: ok $want"
