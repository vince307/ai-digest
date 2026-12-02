#!/usr/bin/env bash
# Installs the agent's narrow server access (deploy/README.md § 3): user `ad-ops` (no docker group, no password), the forced
# command /usr/local/sbin/ad-ops, the root script /usr/local/sbin/ad-ops-root with its one sudo rule, and an sshd
# `Match User ad-ops` drop-in. The same set again for the deploy job's account `ad-deploy` (forced command ad-deploy, root
# script ad-deploy-root, sudoers ai-digest-deploy, drop-in 62-ai-digest-deploy.conf; deploy/README.md § 13).
# Shares the VPS with CoiledSpring's `ops` account: nothing of it is touched, and the effective sshd config of `ops`,
# `root` and `ad-ops` is compared before and after each drop-in (previous state restored on any difference).
# Run as root by the maintainer from a copy of deploy/ on the server; every step is skipped when already satisfied.
# Never touches authorized_keys contents, and never creates deploy.env, secrets.env or root/ (the runbook does).
# Third account `ad-backup` (F-02; deploy/README.md § 17): the home device's pull access to the database snapshots. No sudo
# rule: the forced command /usr/local/sbin/ad-backup reads /opt/ai-digest/backups (root:ad-backup 750) through the group and
# writes only its pull stamp in /var/lib/ad-backup; sshd drop-in 63-ai-digest-backup.conf.
# Also installs the schedule (S-07; deploy/README.md § 15): the root wrapper deploy/systemd/ai-digest-run.sh as
# /usr/local/sbin/ai-digest-run and the fifteen units (the portal, backup, manual and newsletter units included, never enabled) in /etc/systemd/system, then `daemon-reload` when a unit changed. It never
# enables or starts a timer: that is the maintainer's explicit command.
# Test: deploy/ops/install-ops.test.sh (Ubuntu 24.04 container, systemd tools installed but not PID 1; no Docker). Bash 3.2 compatible.
set -euo pipefail

OPS_USER="ad-ops"
APP_DIR="/opt/ai-digest"
SBIN="/usr/local/sbin"
SUDOERS_FILE="/etc/sudoers.d/ai-digest-ops"
SSHD_FILE="/etc/ssh/sshd_config.d/61-ai-digest-ops.conf"
DEPLOY_USER="ad-deploy"
DEPLOY_SUDOERS_FILE="/etc/sudoers.d/ai-digest-deploy"
DEPLOY_SSHD_FILE="/etc/ssh/sshd_config.d/62-ai-digest-deploy.conf"
BACKUP_USER="ad-backup"
BACKUP_SSHD_FILE="/etc/ssh/sshd_config.d/63-ai-digest-backup.conf"
BACKUP_STORE="$APP_DIR/backups"
BACKUP_STATE="/var/lib/ad-backup"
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
for f in ad-ops ad-ops-root ad-deploy ad-deploy-root ad-backup; do
  [[ -f "$src_dir/$f" ]] || die "$src_dir/$f missing (run from a copy of deploy/)"
done
UNITS=(ai-digest-daily.service ai-digest-daily.timer ai-digest-friday.service ai-digest-friday.timer
  ai-digest-check.service ai-digest-check.timer ai-digest-alert@.service ai-digest-portal.service
  ai-digest-backup.service ai-digest-backup.timer
  ai-digest-manual.service ai-digest-manual.path ai-digest-newsletter.service
  ai-digest-tuesday.service ai-digest-tuesday.timer)
UNIT_DIR="/etc/systemd/system"
for f in ai-digest-run.sh "${UNITS[@]}"; do
  [[ -f "$src_dir/../systemd/$f" ]] || die "$src_dir/../systemd/$f missing (run from a copy of deploy/)"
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
  # owner is a name pair or a numeric uid:gid (the portal's uid 1000 may have any name, or none, on the server)
  if [[ -d "$dir" && ("$(stat -c '%a %U:%G' "$dir")" == "$mode $owner" || "$(stat -c '%a %u:%g' "$dir")" == "$mode $owner") ]]; then
    ok "$dir"
    return
  fi
  install -d -o "${owner%%:*}" -g "${owner##*:}" -m "$mode" "$dir"
  changed "$dir ($mode $owner)"
}

# --- App dir (the runbook fills it) ----------------------------------------------------------------------------------

ensure_dir "$APP_DIR" 755 root:root

# --- Manual-run spool (S-08; deploy/README.md § 18): the portal (uid 1000) may create request files only in requests/; the
# wrapper (root) owns manual/ and state/. Owners are what the wrapper's intake checks.
ensure_dir "$APP_DIR/manual" 755 root:root
ensure_dir "$APP_DIR/manual/requests" 700 1000:1000
ensure_dir "$APP_DIR/manual/state" 755 root:root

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

# --- Account ad-deploy: same shape for the deploy job (pull + verify + tag one image, token on stdin) ------------------

if id -u "$DEPLOY_USER" >/dev/null 2>&1; then
  ok "user $DEPLOY_USER exists"
else
  useradd --create-home --shell /bin/bash "$DEPLOY_USER"
  changed "created user $DEPLOY_USER"
fi
if [[ " $(id -nG "$DEPLOY_USER") " == *" docker "* ]]; then
  gpasswd -d "$DEPLOY_USER" docker >/dev/null
  changed "removed $DEPLOY_USER from group docker"
else
  ok "$DEPLOY_USER not in group docker"
fi
deploy_home="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
ensure_dir "$deploy_home/.ssh" 700 "$DEPLOY_USER:$DEPLOY_USER"
if [[ -f "$deploy_home/.ssh/authorized_keys" ]]; then
  ok "$deploy_home/.ssh/authorized_keys exists"
else
  install -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 600 /dev/null "$deploy_home/.ssh/authorized_keys"
  changed "created empty $deploy_home/.ssh/authorized_keys"
fi

for f in ad-deploy ad-deploy-root; do
  if install_file "$src_dir/$f" "$SBIN/$f" 755 root:root; then
    changed "$SBIN/$f"
  else
    ok "$SBIN/$f"
  fi
done

printf '%s\n' "# Installed by deploy/ops/install-ops.sh: ad-deploy runs only the ad-deploy root script." \
  "$DEPLOY_USER ALL=(root) NOPASSWD: $SBIN/ad-deploy-root" >"$tmp_dir/sudoers.deploy"
visudo -cqf "$tmp_dir/sudoers.deploy" || die "generated deploy sudoers rule does not parse"
if install_file "$tmp_dir/sudoers.deploy" "$DEPLOY_SUDOERS_FILE" 440 root:root; then
  changed "$DEPLOY_SUDOERS_FILE"
else
  ok "$DEPLOY_SUDOERS_FILE"
fi
visudo -cq || die "sudoers configuration does not parse after installing $DEPLOY_SUDOERS_FILE"

cat >"$tmp_dir/sshd.deploy.conf" <<EOT
# Installed by deploy/ops/install-ops.sh (deploy/README.md § 13).
Match User $DEPLOY_USER
    ForceCommand $SBIN/ad-deploy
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
# Same comparison as above, now also over ad-ops (its effective config must not change by the second drop-in).
snapshot_deploy() {
  local tag="$1" u
  for u in ops root "$OPS_USER"; do
    sshd -T -C "user=$u,$MATCH" >"$tmp_dir/sshd.d.$tag.$u" 2>&1 || true
  done
}
had_deploy_sshd_file=false
if [[ -f "$DEPLOY_SSHD_FILE" ]]; then
  had_deploy_sshd_file=true
  cp -p "$DEPLOY_SSHD_FILE" "$tmp_dir/sshd.deploy.prev"
fi
restore_deploy_sshd() {
  if [[ "$had_deploy_sshd_file" == true ]]; then
    cp -p "$tmp_dir/sshd.deploy.prev" "$DEPLOY_SSHD_FILE"
  else
    rm -f "$DEPLOY_SSHD_FILE"
  fi
}
snapshot_deploy before
if install_file "$tmp_dir/sshd.deploy.conf" "$DEPLOY_SSHD_FILE" 644 root:root; then
  if ! sshd -t; then
    restore_deploy_sshd
    die "sshd -t rejected $DEPLOY_SSHD_FILE; previous state restored"
  fi
  snapshot_deploy after
  for u in ops root "$OPS_USER"; do
    if ! cmp -s "$tmp_dir/sshd.d.before.$u" "$tmp_dir/sshd.d.after.$u"; then
      restore_deploy_sshd
      die "effective sshd config of ops/root/$OPS_USER changed; previous state restored"
    fi
  done
  deploy_effective="$(sshd -T -C "user=$DEPLOY_USER,$MATCH")"
  if ! grep -qx "forcecommand $SBIN/ad-deploy" <<<"$deploy_effective"; then
    restore_deploy_sshd
    die "sshd does not force $SBIN/ad-deploy for $DEPLOY_USER; previous state restored"
  fi
  changed "$DEPLOY_SSHD_FILE"
  if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet ssh.service; then
    systemctl reload ssh.service || die "systemctl reload ssh.service failed (the config passed sshd -t)"
    changed "reloaded ssh.service"
  else
    log "note: sshd is not running as ssh.service; the new config applies on its next start"
  fi
else
  ok "$DEPLOY_SSHD_FILE"
fi

# --- Account ad-backup: the home device pulls snapshots (list, get, ack); no sudo rule, no docker, no secret ---------------

if getent group "$BACKUP_USER" >/dev/null 2>&1; then
  ok "group $BACKUP_USER exists"
else
  groupadd "$BACKUP_USER"
  changed "created group $BACKUP_USER"
fi
if id -u "$BACKUP_USER" >/dev/null 2>&1; then
  ok "user $BACKUP_USER exists"
else
  useradd --create-home --shell /bin/bash --gid "$BACKUP_USER" "$BACKUP_USER"
  changed "created user $BACKUP_USER"
fi
if [[ " $(id -nG "$BACKUP_USER") " == *" docker "* ]]; then
  gpasswd -d "$BACKUP_USER" docker >/dev/null
  changed "removed $BACKUP_USER from group docker"
else
  ok "$BACKUP_USER not in group docker"
fi
backup_home="$(getent passwd "$BACKUP_USER" | cut -d: -f6)"
ensure_dir "$backup_home/.ssh" 700 "$BACKUP_USER:$BACKUP_USER"
if [[ -f "$backup_home/.ssh/authorized_keys" ]]; then
  ok "$backup_home/.ssh/authorized_keys exists"
else
  install -o "$BACKUP_USER" -g "$BACKUP_USER" -m 600 /dev/null "$backup_home/.ssh/authorized_keys"
  changed "created empty $backup_home/.ssh/authorized_keys"
fi
# The snapshot store (the wrapper's backup mode publishes into it as root) and the pull stamp's directory.
ensure_dir "$BACKUP_STORE" 750 "root:$BACKUP_USER"
ensure_dir "$BACKUP_STATE" 755 "$BACKUP_USER:$BACKUP_USER"

if install_file "$src_dir/ad-backup" "$SBIN/ad-backup" 755 root:root; then
  changed "$SBIN/ad-backup"
else
  ok "$SBIN/ad-backup"
fi

cat >"$tmp_dir/sshd.backup.conf" <<EOT
# Installed by deploy/ops/install-ops.sh (deploy/README.md § 17).
Match User $BACKUP_USER
    ForceCommand $SBIN/ad-backup
    DisableForwarding yes
    AllowTcpForwarding no
    AllowStreamLocalForwarding no
    AllowAgentForwarding no
    X11Forwarding no
    PermitTunnel no
    PermitTTY no
    PermitUserRC no
    PasswordAuthentication no
    KbdInteractiveAuthentication no
EOT
# Same comparison again, now over ops, root, ad-ops and ad-deploy: none of them may change by the third drop-in.
snapshot_backup() {
  local tag="$1" u
  for u in ops root "$OPS_USER" "$DEPLOY_USER"; do
    sshd -T -C "user=$u,$MATCH" >"$tmp_dir/sshd.b.$tag.$u" 2>&1 || true
  done
}
had_backup_sshd_file=false
if [[ -f "$BACKUP_SSHD_FILE" ]]; then
  had_backup_sshd_file=true
  cp -p "$BACKUP_SSHD_FILE" "$tmp_dir/sshd.backup.prev"
fi
restore_backup_sshd() {
  if [[ "$had_backup_sshd_file" == true ]]; then
    cp -p "$tmp_dir/sshd.backup.prev" "$BACKUP_SSHD_FILE"
  else
    rm -f "$BACKUP_SSHD_FILE"
  fi
}
snapshot_backup before
if install_file "$tmp_dir/sshd.backup.conf" "$BACKUP_SSHD_FILE" 644 root:root; then
  if ! sshd -t; then
    restore_backup_sshd
    die "sshd -t rejected $BACKUP_SSHD_FILE; previous state restored"
  fi
  snapshot_backup after
  for u in ops root "$OPS_USER" "$DEPLOY_USER"; do
    if ! cmp -s "$tmp_dir/sshd.b.before.$u" "$tmp_dir/sshd.b.after.$u"; then
      restore_backup_sshd
      die "effective sshd config of ops/root/$OPS_USER/$DEPLOY_USER changed; previous state restored"
    fi
  done
  backup_effective="$(sshd -T -C "user=$BACKUP_USER,$MATCH")"
  if ! grep -qx "forcecommand $SBIN/ad-backup" <<<"$backup_effective"; then
    restore_backup_sshd
    die "sshd does not force $SBIN/ad-backup for $BACKUP_USER; previous state restored"
  fi
  changed "$BACKUP_SSHD_FILE"
  if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet ssh.service; then
    systemctl reload ssh.service || die "systemctl reload ssh.service failed (the config passed sshd -t)"
    changed "reloaded ssh.service"
  else
    log "note: sshd is not running as ssh.service; the new config applies on its next start"
  fi
else
  ok "$BACKUP_SSHD_FILE"
fi

# --- Schedule (S-07): wrapper and units; files and daemon-reload only, nothing is enabled or started -------------------

units_changed=0
if install_file "$src_dir/../systemd/ai-digest-run.sh" "$SBIN/ai-digest-run" 755 root:root; then
  changed "$SBIN/ai-digest-run"
else
  ok "$SBIN/ai-digest-run"
fi
for f in "${UNITS[@]}"; do
  if install_file "$src_dir/../systemd/$f" "$UNIT_DIR/$f" 644 root:root; then
    changed "$UNIT_DIR/$f"
    units_changed=1
  else
    ok "$UNIT_DIR/$f"
  fi
done
if ((units_changed == 1)); then
  if [[ -d /run/systemd/system ]]; then
    systemctl daemon-reload || die "systemctl daemon-reload failed"
    changed "systemctl daemon-reload"
  else
    log "note: systemd is not PID 1 here; run systemctl daemon-reload on the server"
  fi
fi
log "note: timers are not enabled; enable them with the commands in deploy/README.md § 15"

# --- Deploy history seed: only when the file is absent and deploy.env holds a valid tag ---------------------------------
# The Friday check compares production with the newest sha ever deployed. Seed PREV_TAG (the rollback target) first and
# APP_TAG (the head) second, so a later rollback cannot append PREV_TAG as "newest". Reinstall only after a verified
# forward deploy (deploy/README.md § 15). deploy.env is parsed, never sourced.
HISTORY_FILE="$APP_DIR/deploy-history"
if [[ ! -e "$HISTORY_FILE" && -f "$APP_DIR/deploy.env" ]]; then
  seed_app="$(sed -n 's/^[[:space:]]*APP_TAG=//p' "$APP_DIR/deploy.env" | tail -n 1)"
  seed_prev="$(sed -n 's/^[[:space:]]*PREV_TAG=//p' "$APP_DIR/deploy.env" | tail -n 1)"
  seed_now="$(date +%s)"
  : >"$tmp_dir/deploy-history"
  if [[ "$seed_prev" =~ ^[0-9a-f]{40}$ && "$seed_prev" != "$seed_app" ]]; then
    echo "$seed_now $seed_prev" >>"$tmp_dir/deploy-history"
  fi
  if [[ "$seed_app" =~ ^[0-9a-f]{40}$ ]]; then
    echo "$seed_now $seed_app" >>"$tmp_dir/deploy-history"
  fi
  if [[ -s "$tmp_dir/deploy-history" ]]; then
    install -o root -g root -m 644 "$tmp_dir/deploy-history" "$HISTORY_FILE" || die "install $HISTORY_FILE failed"
    changed "$HISTORY_FILE (seeded from deploy.env)"
  fi
fi

if [[ ! -s "$ops_home/.ssh/authorized_keys" ]]; then
  log "note: $ops_home/.ssh/authorized_keys is empty; add the agent key with restrict,command=\"$SBIN/ad-ops\" (deploy/README.md § 4)"
fi

if [[ ! -s "$deploy_home/.ssh/authorized_keys" ]]; then
  log "note: $deploy_home/.ssh/authorized_keys is empty; add the deploy key with restrict,command=\"$SBIN/ad-deploy\" (deploy/README.md § 13)"
fi

if [[ ! -s "$backup_home/.ssh/authorized_keys" ]]; then
  log "note: $backup_home/.ssh/authorized_keys is empty; add the home device's key with restrict,command=\"$SBIN/ad-backup\",from=\"<its tailnet address>\" (deploy/README.md § 17)"
fi

if ((changes == 0)); then
  log "done: no changes"
else
  log "done: $changes change(s)"
fi
