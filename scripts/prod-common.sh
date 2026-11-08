# shellcheck shell=bash
# Shared by scripts/prod-*.sh (sourced, not run): the production access command and its failure contract.
# AD_OPS_SSH (default: ssh to the `ad-ops` host alias, deploy/README.md § 5) is replaced by a stub in tests.

# ServerAliveInterval: a dead tailnet path ends the call (exit 255) instead of hanging forever.
read -r -a AD_OPS_CMD <<<"${AD_OPS_SSH:-ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 ad-ops}"

# Exit code of every prod-*.sh script when production cannot be reached or read: never act blind.
EXIT_NO_ACCESS=4

# ops <ad-ops command>...: one ad-ops call; exit code 255 is ssh's own failure (no connection).
ops() {
  "${AD_OPS_CMD[@]}" "$@"
}

# ops_or_exit <ad-ops command>...: like ops, but a lost connection (255 only) ends the script with EXIT_NO_ACCESS.
ops_or_exit() {
  local rc=0
  ops "$@" || rc=$?
  if ((rc == 255)); then
    echo "error: cannot reach ad-ops (${AD_OPS_CMD[*]} $*)" >&2
    exit "$EXIT_NO_ACCESS"
  fi
  return "$rc"
}

# app_tag_of <status output>: the running APP_TAG from `ad-ops status`.
app_tag_of() {
  sed -n 's/^app_tag=//p' <<<"$1" | tail -n 1
}

is_sha() {
  [[ "$1" =~ ^[0-9a-f]{40}$ ]]
}
