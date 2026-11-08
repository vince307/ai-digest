#!/usr/bin/env bash
# Installs the agent's narrow server access (deploy/README.md § 3): user `ad-ops` (no docker group, no password), the forced
# command /usr/local/sbin/ad-ops, the root script /usr/local/sbin/ad-ops-root with its one sudo rule, and an sshd
# `Match User ad-ops` drop-in. Shares the VPS with CoiledSpring's `ops` account: nothing of it is touched, and the
# effective sshd config of `ops` and `root` is compared before and after (previous state restored on any difference).
# Run as root by the maintainer from a copy of deploy/ on the server; every step is skipped when already satisfied.
# Never touches authorized_keys contents, and never creates deploy.env, secrets.env or root/ (the runbook does).
# Test: deploy/ops/install-ops.test.sh (Ubuntu 24.04 container, no Docker or systemd). Bash 3.2 compatible.
set -euo pipefail

OPS_USER="ad-ops"
APP_DIR="/opt/ai-digest"
SBIN="/usr/local/sbin"
SUDOERS_FILE="/etc/sudoers.d/ai-digest-ops"
SSHD_FILE="/etc/ssh/sshd_config.d/61-ai-digest-ops.conf"
# Fixed probe for `sshd -T -C`; the values only have to be well-formed.
MATCH="host=vps,addr=100.64.0.1"

log() {
  echo "install-ops: $*"
}

die() {
  echo "install-ops: error: $*" >&2
  exit 1
}

changes=0
changed() {
  changes=$((changes + 1))
  log "changed: $*"
}

ok() {
  log "ok: $*"
}

if [[ $EUID -ne 0 ]]; then
  die "must run as root"
fi
src_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for f in ad-ops ad-ops-root; do
  [[ -f "$src_dir/$f" ]] || die "$src_dir/$f missing (run from a copy of deploy/)"
done

tmp_dir="$(mktemp -d)"
cleanup() {
  rm -rf "$tmp_dir"
}
trap cleanup EXIT

# install_file <src> <dst> <mode> <owner:group>: installs only when content, mode or owner differ; returns 1 if unchanged.
install_file() {
  local src="$1" dst="$2" mode="$3" owner="$4"
  if [[ -f "$dst" ]] && cmp -s "$src" "$dst" && [[ "$(stat -c '%a %U:%G' "$dst")" == "$mode $owner" ]]; then
    return 1
  fi
  install -o "${owner%%:*}" -g "${owner##*:}" -m "$mode" "$src" "$dst" || die "install $dst failed"
}

# ensure_dir <dir> <mode> <owner:group>
ensure_dir() {
  local dir="$1" mode="$2" owner="$3"
  if [[ -d "$dir" && "$(stat -c '%a %U:%G' "$dir")" == "$mode $owner" ]]; then
    ok "$dir"
    return
  fi
  install -d -o "${owner%%:*}" -g "${owner##*:}" -m "$mode" "$dir"
  changed "$dir ($mode $owner)"
}

# --- App dir (the runbook fills it) ----------------------------------------------------------------------------------

ensure_dir "$APP_DIR" 755 root:root

# --- User ad-ops: no password, not in docker (docker = root); its shell only ever runs the forced command -------------

if id -u "$OPS_USER" >/dev/null 2>&1; then
  ok "user $OPS_USER exists"
else
  useradd --create-home --shell /bin/bash "$OPS_USER"
  changed "created user $OPS_USER"
fi
if [[ " $(id -nG "$OPS_USER") " == *" docker "* ]]; then
  gpasswd -d "$OPS_USER" docker >/dev/null
  changed "removed $OPS_USER from group docker"
else
  ok "$OPS_USER not in group docker"
fi
ops_home="$(getent passwd "$OPS_USER" | cut -d: -f6)"
ensure_dir "$ops_home/.ssh" 700 "$OPS_USER:$OPS_USER"
if [[ -f "$ops_home/.ssh/authorized_keys" ]]; then
  ok "$ops_home/.ssh/authorized_keys exists"
else
  install -o "$OPS_USER" -g "$OPS_USER" -m 600 /dev/null "$ops_home/.ssh/authorized_keys"
  changed "created empty $ops_home/.ssh/authorized_keys"
fi

# --- Forced command and root script ----------------------------------------------------------------------------------

for f in ad-ops ad-ops-root; do
  if install_file "$src_dir/$f" "$SBIN/$f" 755 root:root; then
    changed "$SBIN/$f"
  else
    ok "$SBIN/$f"
  fi
done

# --- The one sudo rule (checked by visudo before it is installed) ----------------------------------------------------

printf '%s\n' "# Installed by deploy/ops/install-ops.sh: ad-ops runs only the ad-ops root script." \
  "$OPS_USER ALL=(root) NOPASSWD: $SBIN/ad-ops-root" >"$tmp_dir/sudoers"
visudo -cqf "$tmp_dir/sudoers" || die "generated sudoers rule does not parse"
if install_file "$tmp_dir/sudoers" "$SUDOERS_FILE" 440 root:root; then
  changed "$SUDOERS_FILE"
else
  ok "$SUDOERS_FILE"
fi
visudo -cq || die "sudoers configuration does not parse after installing $SUDOERS_FILE"

# --- sshd: forced command and no forwarding for ad-ops only ----------------------------------------------------------

cat >"$tmp_dir/sshd" <<EOT
# Installed by deploy/ops/install-ops.sh (deploy/README.md § 3).
Match User $OPS_USER
    ForceCommand $SBIN/ad-ops
    DisableForwarding yes
    AllowTcpForwarding no
    AllowStreamLocalForwarding no
    AllowAgentForwarding no
    X11Forwarding no
    PermitTunnel no
    PermitTTY no
    PasswordAuthentication no
    KbdInteractiveAuthentication no
EOT
# The effective config of the other accounts on the box: CoiledSpring's `ops` and root.
snapshot() {
  local tag="$1" u
  for u in ops root; do
    sshd -T -C "user=$u,$MATCH" >"$tmp_dir/sshd.$tag.$u" 2>&1 || true
  done
}
had_sshd_file=false
if [[ -f "$SSHD_FILE" ]]; then
  had_sshd_file=true
  cp -p "$SSHD_FILE" "$tmp_dir/sshd.prev"
fi
restore_sshd() {
  if [[ "$had_sshd_file" == true ]]; then
    cp -p "$tmp_dir/sshd.prev" "$SSHD_FILE"
  else
    rm -f "$SSHD_FILE"
  fi
}
snapshot before
if install_file "$tmp_dir/sshd" "$SSHD_FILE" 644 root:root; then
  if ! sshd -t; then
    restore_sshd
    die "sshd -t rejected $SSHD_FILE; previous state restored"
  fi
  snapshot after
  for u in ops root; do
    if ! cmp -s "$tmp_dir/sshd.before.$u" "$tmp_dir/sshd.after.$u"; then
      restore_sshd
      die "effective sshd config of ops/root changed; previous state restored"
    fi
  done
  # Captured first: `grep -q` closing the pipe early would fail sshd under pipefail.
  ad_effective="$(sshd -T -C "user=$OPS_USER,$MATCH")"
  if ! grep -qx "forcecommand $SBIN/ad-ops" <<<"$ad_effective"; then
    restore_sshd
    die "sshd does not force $SBIN/ad-ops for $OPS_USER; previous state restored"
  fi
  changed "$SSHD_FILE"
  # Ubuntu 24.04 starts ssh through ssh.socket: reload a running sshd; a stopped one reads the file on its next start.
  if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet ssh.service; then
    systemctl reload ssh.service || die "systemctl reload ssh.service failed (the config passed sshd -t)"
    changed "reloaded ssh.service"
  else
    log "note: sshd is not running as ssh.service; the new config applies on its next start"
  fi
else
  ok "$SSHD_FILE"
fi

if [[ ! -s "$ops_home/.ssh/authorized_keys" ]]; then
  log "note: $ops_home/.ssh/authorized_keys is empty; add the agent key with restrict,command=\"$SBIN/ad-ops\" (deploy/README.md § 4)"
fi

if ((changes == 0)); then
  log "done: no changes"
else
  log "done: $changes change(s)"
fi
