#!/usr/bin/env bash
# Low-risk space recovery for Docker's data disk, run by scripts/ci-local.sh and scripts/prod-deploy-local.sh before
# they build (runbook deploy/README.md §§ 11, 13). On Docker Desktop the disk lives inside its VM, so the free space is
# measured from a container: `df -Pk /` in an image that is already local (ubuntu:24.04, which ci-local keeps for its
# installer test), else busybox:1.36.1, pulled once and kept. Never --platform (it would re-point a shared local tag).
#   scripts/docker-space.sh [--min-gb N]       threshold: --min-gb, else AI_DIGEST_DOCKER_MIN_FREE_GB, else 20 (GiB)
# Below the threshold: step 1 `docker builder prune -f` (unused build cache), measure again; still below, step 2
# `docker image prune -f` (dangling images only), measure again. Nothing else, ever: no volume prune, no system prune,
# no -a, no removal of a tagged image or of any container. Leftover ad-ci-app:* images of a killed ci-local run are
# swept by ci-local itself at its start, under its lock (removing them here could break a ci-local run in progress).
# Output: `docker-space: free_gb=<n> min_gb=<n> action=none|pruned freed_gb=<n>` on stdout; when still below after
# both steps also `docker-space: still low free_gb=<n>` on stderr. `docker-space: unknown (<why>)` on stderr when the
# space cannot be measured (Docker down, no image, df not parsed).
# Tests replace docker with DOCKER (a whole command, as in ci-local.sh); DOCKER_SPACE_IMAGE names the measuring image.
# Exit: 0 enough space (before or after pruning); 1 still low after pruning; 2 usage; 3 unknown.
set -euo pipefail

read -r -a DOCKER_CMD <<<"${DOCKER:-docker}"
FALLBACK_IMAGE="busybox:1.36.1"

usage() {
  echo "usage: docker-space.sh [--min-gb N]" >&2
  exit 2
}

min_gb="${AI_DIGEST_DOCKER_MIN_FREE_GB:-20}"
if [[ $# -gt 0 ]]; then
  [[ $# -eq 2 && "$1" == --min-gb ]] || usage
  min_gb="$2"
fi
[[ "$min_gb" =~ ^[0-9]{1,6}$ ]] || usage
min_gb=$((10#$min_gb))

docker_() {
  "${DOCKER_CMD[@]}" "$@"
}

unknown() {
  echo "docker-space: unknown ($1)" >&2
  exit 3
}

# The measuring image: the override, else the first local candidate, else the pinned fallback pulled once.
image="${DOCKER_SPACE_IMAGE:-}"
if [[ -z "$image" ]]; then
  for candidate in ubuntu:24.04 "$FALLBACK_IMAGE"; do
    if docker_ image inspect "$candidate" >/dev/null 2>&1; then
      image="$candidate"
      break
    fi
  done
fi
if [[ -z "$image" ]]; then
  docker_ pull "$FALLBACK_IMAGE" >/dev/null 2>&1 || unknown "no local image to measure with, and $FALLBACK_IMAGE cannot be pulled"
  image="$FALLBACK_IMAGE"
fi

# free_kb: the available 1K blocks of the container's root (an overlay on Docker's data disk); empty on any failure.
free_kb() {
  local out avail
  out="$(docker_ run --rm --network none --entrypoint df "$image" -Pk / 2>/dev/null)" || return 0
  avail="$(printf '%s\n' "$out" | awk 'NR == 2 { print $4 }')"
  [[ "$avail" =~ ^[0-9]{1,15}$ ]] && echo "$avail"
  return 0
}

measure() {
  local kb
  kb="$(free_kb)"
  [[ -n "$kb" ]] || unknown "cannot read the free space of Docker's disk (is Docker running?)"
  echo $((kb / 1048576))
}

before="$(measure)"
free="$before"
action=none
if [[ "$free" -lt "$min_gb" ]]; then
  action=pruned
  docker_ builder prune -f >/dev/null 2>&1 || true
  free="$(measure)"
  if [[ "$free" -lt "$min_gb" ]]; then
    docker_ image prune -f >/dev/null 2>&1 || true
    free="$(measure)"
  fi
fi
freed=$((free - before))
[[ "$freed" -ge 0 ]] || freed=0
echo "docker-space: free_gb=$free min_gb=$min_gb action=$action freed_gb=$freed"
if [[ "$free" -lt "$min_gb" ]]; then
  echo "docker-space: still low free_gb=$free" >&2
  exit 1
fi
exit 0
