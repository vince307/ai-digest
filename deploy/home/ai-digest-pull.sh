#!/usr/bin/env bash
# Home-device pull of the AI Digest database snapshots (F-02, deploy/README.md § 17). Runs as an unprivileged user.
# Talks to the server only through the ssh alias `ai-digest-backup` (the user's ~/.ssh/config names the host, the
# `ad-backup` account and the key; nothing about the server lives here). The forced command offers `list`, `get <name>`
# and `ack <name>`. Every snapshot is extracted into <name>.partial, verified, and only then renamed into place;
# a snapshot that does not verify is discarded and never acknowledged. Keeps the newest 30, acknowledges the server's newest
# snapshot only when it is held (verified) here.
# Lines: `pull: name=<n> verified`, `pull: name=<n> rejected | <cause>`, `pull: held=<n> new=<n> pruned=<n> acked=<name|none>`.
# Exit 0 all ok (also nothing new), 1 some snapshot rejected, 2 usage, 3 server unreachable.
# Bash 3.2 compatible (the Mac runs the tests).
set -euf -o pipefail
export LC_ALL=C

KEEP=30
HOST="ai-digest-backup"
DEST="${AI_DIGEST_PULL_DIR:-${HOME:?}/ai-digest-backups}"
NAME_RE='^ai-digest-[0-9]{8}T[0-9]{6}Z$'
SUMS_LINE_RE='^[0-9a-f]{64}  (data/(ai-digest|chat|share|settings|usage|guests|newsletter)\.db|sources\.yaml|meta|digest/[0-9]{4}-W[0-9]{2}\.md)$'

if [[ $# -ne 0 ]]; then
  echo "usage: ai-digest-pull.sh (no arguments; destination from AI_DIGEST_PULL_DIR)" >&2
  exit 2
fi

if command -v sha256sum >/dev/null 2>&1; then
  SHA=(sha256sum)
else
  SHA=(shasum -a 256)
fi

remote() { ssh -o BatchMode=yes -o ConnectTimeout=20 "$HOST" "$@"; }

TMP="$(mktemp -d "${TMPDIR:-/tmp}/ai-digest-pull.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$DEST"

if ! listing="$(remote list)"; then
  echo "pull: server unreachable or list failed" >&2
  exit 3
fi

# verify_snapshot <dir containing <name>/> <name>: prints the cause and returns 1 when the copy cannot be trusted.
verify_snapshot() {
  local base="$1" name="$2" root l files listed
  root="$base/$name"
  [[ -d "$root" && ! -L "$root" ]] || { echo "snapshot directory missing"; return 1; }
  [[ -f "$root/SHA256SUMS" ]] || { echo "SHA256SUMS missing"; return 1; }
  listed=""
  while IFS= read -r l || [[ -n "$l" ]]; do
    [[ "$l" =~ $SUMS_LINE_RE ]] || { echo "SHA256SUMS line is not in the fixed shape"; return 1; }
    listed="${listed}${l:66}"$'\n'
  done <"$root/SHA256SUMS"
  listed="$(printf '%s' "$listed" | sort)"
  files="$(cd "$root" && find . -mindepth 1 -type f | sed 's|^\./||' | grep -vx SHA256SUMS | sort || true)"
  [[ "$listed" == "$files" ]] || { echo "SHA256SUMS does not list exactly the files received"; return 1; }
  (cd "$root" && "${SHA[@]}" -c SHA256SUMS >/dev/null 2>&1) || { echo "checksum mismatch"; return 1; }
}

# fetch_one <name>: returns 0 verified and renamed into DEST, 1 rejected (cause printed), 3 unreachable.
fetch_one() {
  local name="$1" names types n rc=0 tarfile PARTIAL
  tarfile="$TMP/$name.tar"
  PARTIAL="$DEST/$name.partial"
  rm -rf "$PARTIAL"
  remote get "$name" >"$tarfile" || rc=$?
  if [[ $rc -eq 255 ]]; then return 3; fi
  [[ $rc -eq 0 ]] || { echo "get failed (exit $rc)"; return 1; }
  names="$(tar -tf "$tarfile" 2>/dev/null)" || { echo "not a readable tar"; return 1; }
  types="$(tar -tvf "$tarfile" 2>/dev/null | cut -c1)" || { echo "not a readable tar"; return 1; }
  while IFS= read -r n; do
    [[ "$n" == "$name" || "$n" == "$name/" || "$n" =~ ^"$name"/[A-Za-z0-9._/-]+$ ]] || { echo "path outside the snapshot directory"; return 1; }
    case "/$n/" in */../*) echo "path outside the snapshot directory"; return 1 ;; esac
  done <<<"$names"
  while IFS= read -r n; do
    [[ "$n" == - || "$n" == d ]] || { echo "entry that is not a regular file or directory"; return 1; }
  done <<<"$types"
  mkdir "$PARTIAL"
  tar -xf "$tarfile" -C "$PARTIAL" 2>/dev/null || { echo "extract failed"; return 1; }
  verify_snapshot "$PARTIAL" "$name" || return 1
  mv "$PARTIAL/$name" "$DEST/$name" || { echo "rename failed"; return 1; }
  rm -rf "$PARTIAL"
  return 0
}

new=0
rejected=0
latest=""
while IFS= read -r name; do
  [[ "$name" =~ $NAME_RE ]] || continue
  latest="$name"
  [[ -d "$DEST/$name" ]] && continue
  rc=0
  cause="$(fetch_one "$name")" || rc=$?
  # fetch_one ran in a subshell: a rejected copy leaves its partial behind, so clean up here.
  rm -rf "$DEST/$name.partial"
  case "$rc" in
    0) echo "pull: name=$name verified"; new=$((new + 1)) ;;
    3) echo "pull: server unreachable during get" >&2; exit 3 ;;
    *) echo "pull: name=$name rejected | $cause"; rejected=$((rejected + 1)) ;;
  esac
done < <(printf '%s\n' "$listing" | sort)

# Retention: the newest KEEP snapshot directories stay; other names in DEST are never touched.
pruned=0
held=0
heldnames="$(find "$DEST" -mindepth 1 -maxdepth 1 -type d -name 'ai-digest-????????T??????Z' -exec basename {} \; | sort | while IFS= read -r d; do
  if [[ "$d" =~ $NAME_RE ]]; then echo "$d"; fi
done)"
total=0
if [[ -n "$heldnames" ]]; then total="$(printf '%s\n' "$heldnames" | wc -l | tr -d ' ')"; fi
excess=$((total - KEEP))
i=0
while IFS= read -r d; do
  [[ -n "$d" ]] || continue
  i=$((i + 1))
  if ((i <= excess)); then
    rm -rf "${DEST:?}/$d"
    pruned=$((pruned + 1))
  else
    held=$((held + 1))
  fi
  newest="$d"
done <<<"$heldnames"

# The ack names the server's newest snapshot, and only once it is held here: an older copy acked in its place would
# keep the server's pull_ok fresh while every new snapshot is rejected (no alarm reaches this device).
target="${latest:-${newest:-}}"
acked=none
if ((held > 0)) && [[ -n "$target" && -d "$DEST/$target" ]]; then
  # Only snapshots that passed verification are ever renamed into DEST, so a held one is a verified copy.
  if remote ack "$target" >/dev/null; then
    acked="$target"
  else
    echo "pull: ack failed" >&2
    echo "pull: held=$held new=$new pruned=$pruned acked=none"
    exit 3
  fi
fi
echo "pull: held=$held new=$new pruned=$pruned acked=$acked"
((rejected == 0)) || exit 1
exit 0
