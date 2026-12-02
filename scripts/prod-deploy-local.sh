#!/usr/bin/env bash
# Deploy without GitHub Actions (runbook deploy/README.md § 13, "local path"): build the engine image of a commit on this
# machine, smoke it, stream it to the server (`docker save | gzip | ssh docker load`) and run the same
# `ad-deploy-root deploy <sha>` the Deploy workflow runs (server smoke, APP_TAG/PREV_TAG, deploy-history, portal
# restart, prune); then prod-verify. With the image already on the server ad-deploy-root needs no registry token.
#
#   scripts/prod-deploy-local.sh deploy <40-hex sha>     build, smoke, ship, deploy, verify
#   scripts/prod-deploy-local.sh rollback <40-hex sha>   no build: deploy an image the server still keeps, verify
#
# The root ssh target is never written in the repo: PROD_ROOT_SSH (user@host) and PROD_ROOT_SSH_KEY (key path) come
# from the environment (set, even empty, wins) or, when unset, from the repo's `.env` (gitignored). Authorised by the maintainer on
# 2026-11-16 while the Actions minutes are exhausted.
#
# Before a build scripts/docker-space.sh frees room on Docker's disk (build cache, dangling images; never volumes);
# still low refuses with exit 1 before building. Tests replace it with PROD_DEPLOY_LOCAL_SPACE (a path).
#
# Exit: 0 production runs the sha; 1 not enough Docker disk space, build, smoke, ship or deploy failed, a unit is running, or the Friday or Tuesday window;
# 2 usage or missing configuration; 3/4/5 passed through from prod-verify (external problem / unreachable / unknown
# sha); 1 from prod-verify passes through as 1 (rollback decision belongs to the caller).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
IMAGE="ghcr.io/vince307/ai-digest"
VERIFY="${PROD_DEPLOY_LOCAL_VERIFY:-$HERE/prod-verify.sh}"
SMOKE="${PROD_DEPLOY_LOCAL_SMOKE:-$HERE/image-smoke.sh}"
SPACE_CHECK="${PROD_DEPLOY_LOCAL_SPACE:-$HERE/docker-space.sh}"

usage() {
  echo "usage: prod-deploy-local.sh deploy|rollback <40-hex sha>" >&2
  exit 2
}

[[ $# -eq 2 ]] || usage
mode="$1" sha="$2"
[[ "$mode" == deploy || "$mode" == rollback ]] || usage
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || usage

# from_env_file NAME: the value of NAME in the repo's .env (quotes stripped), empty when absent.
from_env_file() {
  [[ -f "$REPO/.env" ]] || return 0
  sed -n "s/^$1=//p" "$REPO/.env" | tail -n 1 | sed -E "s/^[\"']//; s/[\"']\$//"
}
SRV="${PROD_ROOT_SSH-$(from_env_file PROD_ROOT_SSH)}"
KEY="${PROD_ROOT_SSH_KEY-$(from_env_file PROD_ROOT_SSH_KEY)}"
KEY="${KEY/#\~/$HOME}"
[[ "$SRV" =~ ^[a-z_][a-z0-9_-]*@[A-Za-z0-9.-]+$ ]] || { echo "prod-deploy-local: PROD_ROOT_SSH missing or not user@host" >&2; exit 2; }
[[ -n "$KEY" && -f "$KEY" ]] || { echo "prod-deploy-local: PROD_ROOT_SSH_KEY missing or not a file" >&2; exit 2; }

SSH=(ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -i "$KEY" "$SRV")
# Tests replace ssh with a stub (PROD_DEPLOY_LOCAL_SSH, one word list); nothing else reads it.
[[ -z "${PROD_DEPLOY_LOCAL_SSH:-}" ]] || read -r -a SSH <<<"$PROD_DEPLOY_LOCAL_SSH"
IMG="$IMAGE:$sha"

# The scheduled units must be idle and the Friday and Tuesday digest windows (05:00-09:15 Warsaw) are never touched.
# PROD_DEPLOY_LOCAL_NOW (`%u%H`, Warsaw) is a test seam.
case "${PROD_DEPLOY_LOCAL_NOW:-$(TZ=Europe/Warsaw date +%u%H)}" in
  50[5-9]) echo "prod-deploy-local: Friday 05:00-09:15 window; try later" >&2; exit 1 ;;
  20[5-9]) echo "prod-deploy-local: Tuesday 05:00-09:15 window; try later" >&2; exit 1 ;;
esac
states="$("${SSH[@]}" 'systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service ai-digest-backup.service ai-digest-tuesday.service ai-digest-newsletter.service' || true)"
# Idle = `inactive` or `failed` (the last run failed, nothing runs). Busy = active, activating, deactivating, reloading.
# Anything else, or not exactly six lines (ssh failed, empty answer), is no answer: refuse, never assume idle.
unit_states=()
while IFS= read -r line; do unit_states+=("$line"); done <<<"$states"
if [[ -z "$states" || ${#unit_states[@]} != 6 ]]; then
  echo "prod-deploy-local: the server did not answer the unit check properly; try later" >&2
  exit 1
fi
for st in "${unit_states[@]}"; do
  case "$st" in
    inactive | failed) ;;
    active | activating | deactivating | reloading)
      echo "prod-deploy-local: a scheduled unit is running ($st); try later" >&2
      exit 1
      ;;
    *)
      echo "prod-deploy-local: the server did not answer the unit check properly; try later" >&2
      exit 1
      ;;
  esac
done

if [[ "$mode" == deploy ]]; then
  git -C "$REPO" cat-file -e "$sha^{commit}" 2>/dev/null || { echo "prod-deploy-local: $sha unknown locally (git fetch)" >&2; exit 2; }
  if ! docker image inspect "$IMG" >/dev/null 2>&1; then
    # Room on Docker's disk first: docker-space.sh prunes only the build cache and dangling images (never volumes).
    space_rc=0
    "$SPACE_CHECK" || space_rc=$?
    case "$space_rc" in
      0) ;;
      3) echo "prod-deploy-local: warning: Docker's free space is unknown (scripts/docker-space.sh); building anyway" >&2 ;;
      1) echo "prod-deploy-local: Docker's disk is still low after pruning the build cache and dangling images; volumes and tagged images were not touched: free space by hand (docker system df -v)" >&2; exit 1 ;;
      *) echo "prod-deploy-local: scripts/docker-space.sh failed (exit $space_rc)" >&2; exit 1 ;;
    esac
    # Build exactly the commit's tree, whatever is checked out.
    src="$(mktemp -d "${TMPDIR:-/tmp}/prod-deploy-local.XXXXXX")"
    trap 'rm -rf "$src"' EXIT
    git -C "$REPO" archive "$sha" | tar -x -C "$src"
    echo "prod-deploy-local: building $IMG"
    docker build --platform linux/amd64 --label "org.opencontainers.image.revision=$sha" --build-arg "AI_DIGEST_BUILD_SHA=$sha" -t "$IMG" "$src" >"$src.build.log" 2>&1 ||
      { tail -20 "$src.build.log" >&2; echo "prod-deploy-local: build failed" >&2; exit 1; }
  fi
  label="$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$IMG")"
  [[ "$label" == "$sha" ]] || { echo "prod-deploy-local: $IMG revision label is '$label'" >&2; exit 1; }
  [[ "$(docker image inspect --format '{{.Architecture}}' "$IMG")" == amd64 ]] || { echo "prod-deploy-local: $IMG is not amd64" >&2; exit 1; }
  "$SMOKE" "$IMG" >/dev/null 2>&1 || { echo "prod-deploy-local: image smoke failed (run $SMOKE $IMG)" >&2; exit 1; }
  echo "prod-deploy-local: shipping $IMG"
  docker save "$IMG" | gzip -1 | "${SSH[@]}" 'gunzip | docker load' >/dev/null || { echo "prod-deploy-local: ship failed" >&2; exit 1; }
fi

out="$("${SSH[@]}" "/usr/local/sbin/ad-deploy-root deploy $sha </dev/null" 2>&1)" || { printf '%s\n' "$out" >&2; echo "prod-deploy-local: ad-deploy-root failed" >&2; exit 1; }
printf '%s\n' "$out" | grep -E '^(portal=|app_tag=|prev_tag=|result=)' || true
grep -qx 'result=deployed' <<<"$out" || { echo "prod-deploy-local: no result=deployed" >&2; exit 1; }

rc=0
"$VERIFY" "$sha" || rc=$?
exit "$rc"
